create function prep.read_prep(actor prep.members) returns jsonb
language sql stable set search_path = '' as $$
  with visible as (
    select j.*,row_number() over(order by j.created_at desc,j.id) as position from prep.jobs j
    where actor.role='manager' or j.assigned_to=actor.id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'itemId',i.id,'itemName',i.name,'unit',i.unit,
    'assignedTo',m.display_name,'plannedQuantity',trim_scale(j.planned_quantity)::text,
    'createdAt',j.created_at,'completedAt',j.completed_at)
    order by (j.completed_at is null) desc,j.created_at desc,j.id),'[]'::jsonb)
  from visible j join prep.items i on i.id=j.item_id join prep.members m on m.id=j.assigned_to
  where j.position<=60 or j.completed_at is null
$$;

create function prep.assign_prep(actor prep.members,payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  chosen prep.items;
  assigned prep.members;
  job uuid;
begin
  perform prep.require_store(actor,'norcross');
  select * into strict chosen from prep.items where id=payload->>'itemId' and active and is_prep;
  select * into strict assigned from prep.members where id=(payload->>'assignedUserId')::uuid and active;
  perform prep.require_store(assigned,'norcross');
  insert into prep.jobs(item_id,assigned_to,assigned_by,planned_quantity)
  values(chosen.id,assigned.id,actor.id,prep.amount(chosen.id,payload->'quantity')) returning id into job;
  return jsonb_build_object('id',job);
end;
$$;

create function prep.finish_prep(actor prep.members,operation uuid,payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  job prep.jobs;
  chosen prep.items;
  item_id text;
  area text := payload->>'areaId';
  made date := (payload->>'preparedOn')::date;
  batch uuid;
  jar uuid;
  bin uuid;
  amount numeric;
  jar_input jsonb;
  output jsonb := '[]'::jsonb;
begin
  perform prep.require_store(actor,'norcross');
  if payload->>'jobId' is not null then
    select * into strict job from prep.jobs where id=(payload->>'jobId')::uuid;
    if job.completed_at is not null then raise exception 'Prep job already completed' using errcode='23505'; end if;
    if actor.role<>'manager' and job.assigned_to<>actor.id then
      raise exception 'Assigned preparer required' using errcode='42501';
    end if;
  elsif actor.role<>'manager' then
    raise exception 'Prep assignment required' using errcode='42501';
  end if;
  item_id := coalesce(job.item_id,payload->>'itemId');
  select * into strict chosen from prep.items where id=item_id and active and is_prep;
  if made is null or made>prep.business_date('norcross') or jsonb_typeof(payload->'jars') is distinct from 'array'
      or not jsonb_array_length(payload->'jars') between 1 and 60
      or not exists(select 1 from prep.areas where id=area and store_id='norcross') then
    raise exception 'Invalid prep date, location or jars' using errcode='22023';
  end if;
  insert into prep.batches(item_id,maker,maker_name,prepared_on,use_by,job_id)
  values(chosen.id,actor.id,actor.display_name,made,made+7,job.id) returning id into batch;
  for jar_input in select value from jsonb_array_elements(payload->'jars') loop
    amount := prep.amount(chosen.id,jar_input->'quantity');
    insert into prep.jars(batch_id,item_id,fill_quantity,fill_input)
    values(batch,chosen.id,amount,jar_input->'quantity') returning id into jar;
    bin := prep.bin_id('norcross',area,chosen.id,jar);
    perform prep.change_stock(operation,actor.id,bin,amount,jar_input->'quantity','prep output');
    output := output || jsonb_build_array(prep.jar_detail(jar));
  end loop;
  update prep.jobs set completed_at=now() where id=job.id;
  return jsonb_build_object('batchId',batch,'jars',output);
end;
$$;

create function prep.report_jar(actor prep.members,operation uuid,payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  bin prep.stock;
  jar prep.jars;
  batch prep.batches;
  amount numeric;
  disposition text := payload->>'disposition';
  reason text := btrim(coalesce(payload->>'reason',''));
  issue uuid;
begin
  select * into strict bin from prep.stock where id=(payload->>'stockId')::uuid and jar_id is not null and quantity>0;
  perform prep.require_store(actor,bin.store_id);
  select * into strict jar from prep.jars where id=bin.jar_id;
  select * into strict batch from prep.batches where id=jar.batch_id;
  if length(reason) not between 1 and 300 then raise exception 'Reason is required' using errcode='22023'; end if;
  if disposition='expired_disposed' then
    if jar.needs_review or batch.use_by is null or batch.use_by>=prep.business_date(bin.store_id) then
      raise exception 'Jar expiration needs manager review' using errcode='22023';
    end if;
    amount := prep.amount(bin.item_id,payload->'quantity');
    if amount>bin.quantity or prep.reserved(bin.id)>0 then
      raise exception 'Disposal amount or open trip conflicts with stock' using errcode='22023';
    end if;
    perform prep.change_stock(operation,actor.id,bin.id,-amount,payload->'quantity','expired: ' || reason);
  elsif disposition='needs_review' then
    update prep.jars set needs_review=true where id=jar.id;
    update prep.stock set revision=revision+1,changed_at=now() where id=bin.id;
    amount := bin.quantity;
  else
    raise exception 'Invalid disposition' using errcode='22023';
  end if;
  insert into prep.issues(store_id,item_id,jar_id,actor_id,kind,quantity,reason)
  values(bin.store_id,bin.item_id,jar.id,actor.id,disposition,amount,reason) returning id into issue;
  return jsonb_build_object('id',issue);
end;
$$;

create function prep.resolve_jar(actor prep.members,operation uuid,payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  bin prep.stock;
  jar prep.jars;
  batch prep.batches;
  made date;
  expires date;
  amount numeric;
  reason text := btrim(coalesce(payload->>'reason',''));
begin
  select * into strict bin from prep.stock where id=(payload->>'stockId')::uuid and jar_id is not null and quantity>0;
  perform prep.require_store(actor,bin.store_id);
  select * into strict jar from prep.jars where id=bin.jar_id and needs_review;
  select * into strict batch from prep.batches where id=jar.batch_id;
  if length(reason) not between 1 and 300 or prep.reserved(bin.id)>0 then
    raise exception 'Reason and clear stock are required' using errcode='22023';
  end if;
  if payload->>'resolution'='confirm_dates' then
    made := (payload->>'preparedOn')::date;
    expires := (payload->>'useBy')::date;
    if made is null or expires is null or not isfinite(made) or not isfinite(expires)
      or expires<made or made>prep.business_date(bin.store_id)
      or batch.prepared_on is not null and batch.prepared_on<>made
      or batch.use_by is not null and batch.use_by<>expires then
      raise exception 'Verified original dates are required' using errcode='22023';
    end if;
    update prep.batches set prepared_on=made,use_by=expires where id=batch.id;
    update prep.jars set needs_review=false where id=jar.id;
    update prep.stock set revision=revision+1,changed_at=now() where id=bin.id;
  elsif payload->>'resolution'='dispose' then
    amount := prep.amount(bin.item_id,payload->'quantity');
    if amount>bin.quantity then raise exception 'Disposal exceeds stock' using errcode='22023'; end if;
    perform prep.change_stock(operation,actor.id,bin.id,-amount,payload->'quantity','review disposal: ' || reason);
  else raise exception 'Invalid resolution' using errcode='22023';
  end if;
  insert into prep.issues(store_id,item_id,jar_id,actor_id,kind,quantity,reason)
  values(bin.store_id,bin.item_id,jar.id,actor.id,'resolved',amount,reason);
  return jsonb_build_object('id',jar.id);
end;
$$;

revoke all on all functions in schema prep from public, anon, authenticated;
grant execute on all functions in schema prep to service_role;
