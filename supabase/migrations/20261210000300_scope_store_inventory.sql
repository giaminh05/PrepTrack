create function prep.inventory_view(target_store text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'stores',(select jsonb_agg(jsonb_build_object('id',id,'name',name,'timezone',timezone,'today',prep.business_date(id)) order by id desc) from prep.stores
      where target_store is null or id=target_store),
    'areas',(select jsonb_agg(jsonb_build_object('id',id,'storeId',store_id,'name',name) order by sort_order,id) from prep.areas
      where target_store is null or store_id=target_store),
    'items',(select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'category',i.category,'unit',i.unit,
      'prep',i.is_prep,'units',(select jsonb_agg(u.unit order by u.unit) from prep.units u where u.item_id=i.id)) order by i.sort_order) from prep.items i where i.active),
    'stock',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'storeId',s.store_id,'areaId',s.area_id,
      'itemId',s.item_id,'jarId',s.jar_id,'quantity',trim_scale(s.quantity)::text,'revision',s.revision,
      'usable',trim_scale(prep.usable(s))::text,'reserved',trim_scale(prep.reserved(s.id))::text,
      'countedAt',s.counted_at,'label',prep.jar_detail(s.jar_id)) order by s.store_id,s.item_id,s.id)
      from prep.stock s where target_store is null or s.store_id=target_store), '[]'::jsonb)
  )
$$;

create or replace function prep.read_inventory() returns jsonb
language sql stable set search_path = '' as $$
  select prep.inventory_view(null)
$$;

create function prep.low_flags_view(target_store text) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('itemId',item_id,'scope',scope)),'[]'::jsonb)
  from prep.alerts where closed_at is null and (target_store is null or scope=target_store)
$$;

create or replace function prep.visible_low_flags() returns jsonb
language sql stable set search_path = '' as $$
  select prep.low_flags_view(null)
$$;

create or replace function prep.trip_listing(actor prep.members, station text) returns jsonb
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
        'sourceQuantity',case when station is null then trim_scale(s.quantity)::text end,
        'sourceRevision',case when station is null then s.revision end,
        'label',case when station is null or s.store_id=station then prep.jar_detail(s.jar_id)
          when j.id is not null then jsonb_build_object('id',j.id,'useBy',b.use_by) end,
        'destinationLabel',prep.jar_detail(l.destination_jar_id),'destinationArea',a.name) order by i.name,l.id)
        from prep.trip_lines l join prep.stock s on s.id=l.stock_id join prep.items i on i.id=s.item_id
        left join prep.jars j on j.id=s.jar_id left join prep.batches b on b.id=j.batch_id
        join prep.areas a on a.id=l.destination_area_id where l.trip_id=t.id))
    order by (t.state in ('open','needs_review')) desc,t.created_at desc,t.id),'[]'::jsonb)
  from visible t join prep.members m on m.id=t.courier_id
  where t.position<=60 or t.state in ('open','needs_review')
$$;

create or replace function public.preptrack_session_command(account_id uuid, request_id uuid, action text, payload jsonb,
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
      return jsonb_build_object('status','committed','value',prep.inventory_view(current_store)
        || jsonb_build_object('lowFlags',prep.low_flags_view(current_store)));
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

revoke execute on function prep.inventory_view(text),prep.low_flags_view(text) from public, anon, authenticated;
grant execute on function prep.inventory_view(text),prep.low_flags_view(text) to service_role;
