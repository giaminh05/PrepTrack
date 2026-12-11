create table prep.store_accounts (
  id uuid primary key,
  store_id text not null unique references prep.stores,
  active boolean not null default true
);

create table prep.staff_pins (
  member_id uuid primary key references prep.members,
  verifier text not null unique check (verifier ~ '^[a-f0-9]{64}$')
);

create table prep.pin_attempts (
  account_id uuid primary key references prep.store_accounts,
  window_started_at timestamptz not null,
  failures integer not null check (failures between 1 and 5)
);

alter table prep.commands add column store_account_id uuid references prep.store_accounts;

create or replace function prep.finish_prep(actor prep.members,operation uuid,payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  job prep.jobs;
  chosen prep.items;
  item_id text;
  area text := payload->>'areaId';
  store_id text;
  made date := (payload->>'preparedOn')::date;
  batch uuid;
  jar uuid;
  bin uuid;
  amount numeric;
  jar_input jsonb;
  output jsonb := '[]'::jsonb;
begin
  if payload->>'jobId' is not null then
    select * into strict job from prep.jobs where id=(payload->>'jobId')::uuid;
    if job.completed_at is not null then raise exception 'Prep job already completed' using errcode='23505'; end if;
    if actor.role<>'manager' and job.assigned_to<>actor.id then
      raise exception 'Assigned preparer required' using errcode='42501';
    end if;
  end if;
  select a.store_id into store_id from prep.areas a where a.id=area;
  perform prep.require_store(actor,store_id);
  if job.id is not null and store_id<>'norcross' then
    raise exception 'Legacy jobs belong to Norcross' using errcode='22023';
  end if;
  item_id := coalesce(job.item_id,payload->>'itemId');
  select * into strict chosen from prep.items where id=item_id and active and is_prep;
  if made is null or made>prep.business_date(store_id) or jsonb_typeof(payload->'jars') is distinct from 'array'
      or not jsonb_array_length(payload->'jars') between 1 and 60 then
    raise exception 'Invalid prep date, location or jars' using errcode='22023';
  end if;
  insert into prep.batches(item_id,maker,maker_name,prepared_on,use_by,job_id)
  values(chosen.id,actor.id,actor.display_name,made,made+7,job.id) returning id into batch;
  for jar_input in select value from jsonb_array_elements(payload->'jars') loop
    amount := prep.amount(chosen.id,jar_input->'quantity');
    insert into prep.jars(batch_id,item_id,fill_quantity,fill_input)
    values(batch,chosen.id,amount,jar_input->'quantity') returning id into jar;
    bin := prep.bin_id(store_id,area,chosen.id,jar);
    perform prep.change_stock(operation,actor.id,bin,amount,jar_input->'quantity','prep output');
    output := output || jsonb_build_array(prep.jar_detail(jar));
  end loop;
  update prep.jobs set completed_at=now() where id=job.id;
  return jsonb_build_object('batchId',batch,'jars',output);
end;
$$;

create function prep.trip_listing(actor prep.members, station text) returns jsonb
language sql stable set search_path = '' as $$
  with visible as (
    select t.*,row_number() over(order by t.created_at desc,t.id) as position from prep.trips t
    where case when station is not null then station in (t.origin_id,t.destination_id)
      else actor.role='manager' or t.courier_id=actor.id end
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'state',t.state,'courierId',t.courier_id,'courierName',m.display_name,
      'createdAt',t.created_at,'deliveredAt',t.delivered_at,'resolution',t.resolution,
      'lines',(select jsonb_agg(jsonb_build_object(
        'id',l.id,'stockId',l.stock_id,'itemName',i.name,'unit',i.unit,
        'plannedQuantity',trim_scale(l.planned_quantity)::text,'actualQuantity',trim_scale(l.actual_quantity)::text,
        'sourceQuantity',trim_scale(s.quantity)::text,'sourceRevision',s.revision,'label',prep.jar_detail(s.jar_id),
        'destinationLabel',prep.jar_detail(l.destination_jar_id),'destinationArea',a.name) order by i.name,l.id)
        from prep.trip_lines l join prep.stock s on s.id=l.stock_id join prep.items i on i.id=s.item_id
        join prep.areas a on a.id=l.destination_area_id where l.trip_id=t.id))
    order by (t.state in ('open','needs_review')) desc,t.created_at desc,t.id),'[]'::jsonb)
  from visible t join prep.members m on m.id=t.courier_id
  where t.position<=60 or t.state in ('open','needs_review')
$$;

create or replace function prep.read_trips(actor prep.members) returns jsonb
language sql stable set search_path = '' as $$
  select prep.trip_listing(actor,null)
$$;

create function prep.manage_staff(manager prep.members, operation uuid, action text, payload jsonb, verifier text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  staff_id uuid;
  name text;
  prior prep.commands;
  result jsonb;
begin
  perform prep.require_store(manager,'norcross');
  perform prep.require_store(manager,'duluth');
  if action='read_staff' then
    return jsonb_build_object('status','committed','value',coalesce((
      select jsonb_agg(jsonb_build_object('id',m.id,'name',m.display_name,
        'pinEnabled',p.member_id is not null) order by m.display_name,m.id)
      from prep.members m left join prep.staff_pins p on p.member_id=m.id
      where m.role='staff' and m.active),'[]'::jsonb));
  end if;

  if operation is null or (action<>'revoke_staff_pin' and coalesce(verifier,'') !~ '^[a-f0-9]{64}$') then
    raise exception 'Operation and PIN required' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(4968273);
  select * into prior from prep.commands where id=operation;
  if found then
    if prior.actor_id<>manager.id or prior.action<>action or prior.payload<>payload
      or prior.store_account_id is not null then
      raise exception 'Request ID already has a different operation' using errcode='23505';
    end if;
    if action<>'revoke_staff_pin' and not exists(
      select 1 from prep.staff_pins p where p.member_id=(prior.response#>>'{value,id}')::uuid
        and p.verifier=manage_staff.verifier) then
      raise exception 'The employee PIN has changed' using errcode='23505';
    end if;
    return prior.response;
  end if;

  if action='create_staff' then
    name := btrim(coalesce(payload->>'name',''));
    if length(name) not between 1 and 80 then raise exception 'Employee name is required' using errcode='22023'; end if;
    staff_id := gen_random_uuid();
    insert into prep.members(id,display_name,role,stores) values(staff_id,name,'staff',array['norcross','duluth']);
  else
    select id into strict staff_id from prep.members
    where id=(payload->>'staffId')::uuid and role='staff' and active for share;
  end if;
  if action='revoke_staff_pin' then
    delete from prep.staff_pins where member_id=staff_id;
  else
    begin
      insert into prep.staff_pins(member_id,verifier) values(staff_id,verifier)
      on conflict (member_id) do update set verifier=excluded.verifier;
    exception when unique_violation then
      raise exception 'PIN already assigned' using errcode='PTP01';
    end;
  end if;
  result := jsonb_build_object('status','committed','value',jsonb_build_object('id',staff_id));
  insert into prep.commands(id,actor_id,action,payload,response) values(operation,manager.id,action,payload,result);
  return result;
end;
$$;

create function public.preptrack_session_command(account_id uuid, request_id uuid, action text, payload jsonb,
  pin_verifier text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare
  station prep.store_accounts;
  operator prep.members;
  current_store text;
  result jsonb;
  attempts prep.pin_attempts;
begin
  if jsonb_typeof(payload) is distinct from 'object' or payload ?| array['pin','pin_verifier','pinVerifier'] then
    raise exception 'Invalid command payload' using errcode='22023';
  end if;
  select * into station from prep.store_accounts a where a.id=account_id for share;
  if not found then
    select * into operator from prep.members m where m.id=account_id and m.active and m.role='manager' for share;
    if not found then raise exception 'Manager or store account required' using errcode='42501'; end if;
    if action in ('read_staff','create_staff','reset_staff_pin','revoke_staff_pin') then
      return prep.manage_staff(operator,request_id,action,payload,pin_verifier);
    end if;
    if action in ('assign_prep','read_prep') or action='finish_prep' and payload ? 'jobId' then
      raise exception 'Prep assignments are closed' using errcode='42501';
    end if;
    if action='read_context' then
      result := public.preptrack_command(account_id,null,action,payload);
      return jsonb_set(result,'{value,staff}',(
        select coalesce(jsonb_agg(entry),'[]'::jsonb)
        from jsonb_array_elements(result#>'{value,staff}') entry
        where (entry->>'id')::uuid=account_id or exists(
          select 1 from prep.staff_pins p where p.member_id=(entry->>'id')::uuid)
      ));
    end if;
    if action='create_trip' and (payload->>'courierId')::uuid is distinct from account_id then
      perform pg_advisory_xact_lock(4968273);
      if not exists(select 1 from prep.staff_pins p where p.member_id=(payload->>'courierId')::uuid) then
        raise exception 'Courier PIN required' using errcode='22023';
      end if;
    end if;
    return public.preptrack_command(account_id,request_id,action,payload);
  end if;

  if not station.active then raise exception 'Store phone access disabled' using errcode='42501'; end if;
  current_store := station.store_id;
  operator.stores := array[current_store];
  case action
    when 'read_context' then
      return jsonb_build_object('status','committed','value',jsonb_build_object(
        'actor',jsonb_build_object('id',account_id,'name',(select s.name from prep.stores s where s.id=current_store),
          'role','staff','stores',operator.stores,'stationStoreId',current_store),'staff','[]'::jsonb));
    when 'read_inventory' then
      return jsonb_build_object('status','committed','value',prep.read_inventory() || jsonb_build_object('lowFlags',prep.visible_low_flags()));
    when 'read_counts' then
      return jsonb_build_object('status','committed','value',prep.read_counts(operator));
    when 'read_count' then
      return jsonb_build_object('status','committed','value',prep.read_count(operator,(payload->>'countId')::uuid));
    when 'read_trips' then
      return jsonb_build_object('status','committed','value',prep.trip_listing(operator,current_store));
    when 'submit_count' then
      if payload->>'storeId' is distinct from current_store then
        raise exception 'Count must use the store phone location' using errcode='42501';
      end if;
    when 'finish_prep' then
      if payload ? 'jobId' or not exists(select 1 from prep.areas a where a.id=payload->>'areaId' and a.store_id=current_store) then
        raise exception 'Batch must use the store phone location' using errcode='42501';
      end if;
    when 'report_jar' then
      if payload->>'disposition' is distinct from 'expired_disposed' or not exists(
        select 1 from prep.stock s where s.id=(payload->>'stockId')::uuid and s.store_id=current_store) then
        raise exception 'Disposal must use the store phone location' using errcode='42501';
      end if;
    when 'record_delivery' then
      if not exists(select 1 from prep.trips t where t.id=(payload->>'tripId')::uuid
        and current_store in (t.origin_id,t.destination_id)) then
        raise exception 'Delivery must involve the store phone location' using errcode='42501';
      end if;
    else raise exception 'Manager access required' using errcode='42501';
  end case;
  if request_id is null then raise exception 'Operation required' using errcode='22023'; end if;
  if pin_verifier is null then return jsonb_build_object('status','pin_required'); end if;

  -- Bounds concurrent PIN guesses and serializes credential changes with inventory writes.
  perform pg_advisory_xact_lock(4968273);
  select * into attempts from prep.pin_attempts p where p.account_id=station.id;
  if attempts.failures>=5 and attempts.window_started_at>now()-interval '5 minutes' then
    return jsonb_build_object('status','pin_locked');
  end if;
  select m.* into operator from prep.staff_pins p join prep.members m on m.id=p.member_id
  where p.verifier=pin_verifier and m.active and m.role='staff' and current_store=any(m.stores) for share of m;
  if not found then
    if attempts.account_id is null or attempts.window_started_at<=now()-interval '5 minutes' then
      insert into prep.pin_attempts(account_id,window_started_at,failures) values(station.id,now(),1)
      on conflict on constraint pin_attempts_pkey do update set window_started_at=excluded.window_started_at,failures=1;
    else
      update prep.pin_attempts p set failures=p.failures+1 where p.account_id=station.id;
    end if;
    return jsonb_build_object('status','pin_invalid');
  end if;
  if exists(select 1 from prep.commands c where c.id=request_id and c.store_account_id is distinct from station.id) then
    raise exception 'Request ID already belongs to another account' using errcode='23505';
  end if;
  result := public.preptrack_command(operator.id,request_id,action,payload);
  if result->>'actorName' is null then
    result := result || jsonb_build_object('actorName',operator.display_name);
    update prep.commands c set store_account_id=station.id,response=result where c.id=request_id;
  end if;
  return result;
end;
$$;

revoke execute on function public.preptrack_session_command(uuid,uuid,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.preptrack_session_command(uuid,uuid,text,jsonb,text) to service_role;
revoke all on all functions in schema prep from public, anon, authenticated;
grant execute on all functions in schema prep to service_role;
grant select,insert,update,delete on prep.store_accounts,prep.staff_pins,prep.pin_attempts to service_role;
