create function prep.read_trips(actor prep.members) returns jsonb
language sql stable set search_path = '' as $$
  with visible as (
    select t.*,row_number() over(order by t.created_at desc,t.id) as position from prep.trips t
    where actor.role='manager' or t.courier_id=actor.id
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

create function prep.create_trip(actor prep.members,payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  trip uuid;
  courier uuid := (payload->>'courierId')::uuid;
  line jsonb;
  bin prep.stock;
  amount numeric;
  area text;
begin
  perform prep.require_store(actor,'norcross');
  perform prep.require_store(actor,'duluth');
  if not exists(select 1 from prep.members m where m.id=courier and m.active)
    or jsonb_typeof(payload->'lines') is distinct from 'array'
    or not jsonb_array_length(payload->'lines') between 1 and 80 then
    raise exception 'Courier and delivery lines are required' using errcode='22023';
  end if;
  insert into prep.trips(origin_id,destination_id,courier_id,created_by)
  values('norcross','duluth',courier,actor.id) returning id into trip;
  for line in select value from jsonb_array_elements(payload->'lines') loop
    select * into strict bin from prep.stock where id=(line->>'stockId')::uuid and store_id='norcross';
    area := line->>'destinationAreaId';
    amount := prep.amount(bin.item_id,line->'quantity');
    if amount>prep.usable(bin)-prep.reserved(bin.id)
      or not exists(select 1 from prep.areas a where a.id=area and a.store_id='duluth') then
      raise exception 'Insufficient usable stock or invalid destination' using errcode='22023';
    end if;
    insert into prep.trip_lines(trip_id,stock_id,destination_area_id,planned_quantity)
    values(trip,bin.id,area,amount);
  end loop;
  return jsonb_build_object('id',trip);
end;
$$;

create function prep.post_trip(actor prep.members,operation uuid,trip prep.trips,at_time timestamptz)
returns jsonb language plpgsql set search_path = '' as $$
declare
  line prep.trip_lines;
  bin prep.stock;
  source_jar prep.jars;
  destination_jar uuid;
  destination_id uuid;
  input jsonb;
begin
  for line in select * from prep.trip_lines l where l.trip_id=trip.id and l.actual_quantity>0 order by l.stock_id loop
    select * into strict bin from prep.stock where id=line.stock_id;
    destination_jar := bin.jar_id;
    input := jsonb_build_object('value',trim_scale(line.actual_quantity)::text,
      'unitId',(select unit from prep.items where id=bin.item_id));
    if bin.jar_id is not null and line.actual_quantity<bin.quantity then
      select * into strict source_jar from prep.jars where id=bin.jar_id;
      insert into prep.jars(batch_id,item_id,fill_quantity,fill_input,parent_id,needs_review)
      values(source_jar.batch_id,bin.item_id,line.actual_quantity,input,bin.jar_id,source_jar.needs_review)
      returning id into destination_jar;
    end if;
    destination_id := prep.bin_id(trip.destination_id,line.destination_area_id,bin.item_id,destination_jar);
    perform prep.change_stock(operation,actor.id,bin.id,-line.actual_quantity,input,'transfer to Duluth');
    perform prep.change_stock(operation,actor.id,destination_id,line.actual_quantity,input,'transfer from Norcross');
    update prep.trip_lines set destination_jar_id=destination_jar where id=line.id;
  end loop;
  update prep.trips set state='delivered',delivered_at=at_time where id=trip.id;
  return jsonb_build_object('id',trip.id,'state','delivered');
end;
$$;

create function prep.record_delivery(actor prep.members,operation uuid,payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  trip prep.trips;
  actual jsonb;
  line prep.trip_lines;
  bin prep.stock;
  amount numeric;
  total numeric := 0;
  seen uuid[] := array[]::uuid[];
  conflict boolean := false;
  arrived timestamptz := coalesce((payload->>'deliveredAt')::timestamptz,now());
begin
  select * into strict trip from prep.trips where id=(payload->>'tripId')::uuid and state='open';
  if trip.courier_id<>actor.id then raise exception 'Assigned courier required' using errcode='42501'; end if;
  if jsonb_typeof(payload->'actualLines') is distinct from 'array' or not jsonb_array_length(payload->'actualLines') between 1 and 80
      or arrived< trip.created_at or arrived>now()+interval '5 minutes' then
    raise exception 'Invalid delivery' using errcode='22023';
  end if;
  for actual in select value from jsonb_array_elements(payload->'actualLines') loop
    select * into strict line from prep.trip_lines where id=(actual->>'lineId')::uuid and trip_id=trip.id;
    if line.id=any(seen) then raise exception 'Duplicate delivery line' using errcode='22023'; end if;
    seen:=array_append(seen,line.id);
    select * into strict bin from prep.stock where id=line.stock_id;
    amount := prep.amount(bin.item_id,actual->'quantity',true);
    total := total+amount;
    if amount>line.planned_quantity or amount>prep.usable(bin,arrived)-prep.reserved(bin.id,trip.id) then
      conflict:=true;
    end if;
    update prep.trip_lines set actual_quantity=amount where id=line.id;
  end loop;
  if total=0 or exists(select 1 from prep.trip_lines l where l.trip_id=trip.id and l.actual_quantity is null) then
    raise exception 'Record the actual quantity on every line. Cancel a trip with no delivery.' using errcode='22023';
  end if;
  update prep.trips set delivery_payload=payload,delivered_at=arrived where id=trip.id;
  if conflict then
    update prep.trips set state='needs_review' where id=trip.id;
    return jsonb_build_object('status','needs_review','value',jsonb_build_object('id',trip.id,'state','needs_review'));
  end if;
  return prep.post_trip(actor,operation,trip,arrived);
end;
$$;

create function prep.resolve_delivery(actor prep.members,operation uuid,payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  trip prep.trips;
  line prep.trip_lines;
  bin prep.stock;
  available numeric;
  reason text := btrim(coalesce(payload->>'reason',''));
  evidence jsonb;
  observed numeric;
  observed_at timestamptz;
  basis bigint;
begin
  perform prep.require_store(actor,'norcross');
  perform prep.require_store(actor,'duluth');
  select * into strict trip from prep.trips where id=(payload->>'tripId')::uuid and state='needs_review';
  if length(reason) not between 1 and 300 then raise exception 'Reason required' using errcode='22023'; end if;
  for line in select * from prep.trip_lines l where l.trip_id=trip.id and l.actual_quantity>0 loop
    select * into strict bin from prep.stock where id=line.stock_id;
    evidence := payload->'observedSource'->bin.id::text;
    if evidence is not null then
      observed_at := (evidence->>'observedAt')::timestamptz;
      basis := (evidence->>'basisRevision')::bigint;
      if observed_at is null or basis is null or observed_at>now()+interval '5 minutes' then
        raise exception 'Source count evidence is required' using errcode='22023';
      end if;
      if observed_at<bin.changed_at or basis<>bin.revision then
        raise exception 'Source count conflicts with a later stock change' using errcode='40001';
      end if;
      observed := prep.amount(bin.item_id,evidence->'quantity',true);
      perform prep.change_stock(operation,actor.id,bin.id,observed-bin.quantity,evidence->'quantity',
        'delivery correction: ' || reason,observed_at);
      select * into strict bin from prep.stock where id=line.stock_id;
    end if;
    -- A verified physical delivery can contain held or expired stock. Its status travels with the jar.
    available := bin.quantity-prep.reserved(bin.id,trip.id);
    if line.actual_quantity>available then
      raise exception 'Verified source stock is needed before delivery can post' using errcode='22023';
    end if;
  end loop;
  update prep.trips set resolution=reason where id=trip.id;
  return prep.post_trip(actor,operation,trip,trip.delivered_at);
end;
$$;

create function prep.cancel_trip(actor prep.members,payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  trip uuid;
  reason text := btrim(coalesce(payload->>'reason',''));
begin
  perform prep.require_store(actor,'norcross');
  if length(reason) not between 1 and 300 then raise exception 'Reason required' using errcode='22023'; end if;
  update prep.trips set state='cancelled',resolution=reason where id=(payload->>'tripId')::uuid and state='open' returning id into trip;
  if not found then raise exception 'Trip not open' using errcode='P0002'; end if;
  return jsonb_build_object('id',trip);
end;
$$;

revoke all on all functions in schema prep from public, anon, authenticated;
grant execute on all functions in schema prep to service_role;
