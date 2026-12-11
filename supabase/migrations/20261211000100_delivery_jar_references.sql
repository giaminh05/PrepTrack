-- Apply in one transaction. Take the gateway's write lock before changing trip lines.
select pg_advisory_xact_lock(4968273);

-- New trips retain manager entry order. Recover it for existing trips that still need action.
alter table prep.trip_lines
  add column line_number smallint check (line_number between 1 and 80),
  add unique (trip_id,line_number);

with planned_lines as (
  select t.id as trip_id,(line.value->>'stockId')::uuid as stock_id,line.ordinality::smallint as line_number
  from prep.trips t
  join prep.commands c on c.action='create_trip' and c.response#>>'{value,id}'=t.id::text
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(c.payload->'lines')='array' then c.payload->'lines' else '[]'::jsonb end
  ) with ordinality as line(value,ordinality)
  where t.state in ('open','needs_review')
)
update prep.trip_lines l set line_number=p.line_number
from planned_lines p where l.trip_id=p.trip_id and l.stock_id=p.stock_id;

create or replace function prep.create_trip(actor prep.members,payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  trip uuid;
  courier uuid := (payload->>'courierId')::uuid;
  line jsonb;
  line_position smallint;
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
  for line, line_position in
    select value, ordinality::smallint from jsonb_array_elements(payload->'lines') with ordinality
  loop
    select * into strict bin from prep.stock where id=(line->>'stockId')::uuid and store_id='norcross';
    area := line->>'destinationAreaId';
    amount := prep.amount(bin.item_id,line->'quantity');
    if amount>prep.usable(bin)-prep.reserved(bin.id)
      or not exists(select 1 from prep.areas a where a.id=area and a.store_id='duluth') then
      raise exception 'Insufficient usable stock or invalid destination' using errcode='22023';
    end if;
    insert into prep.trip_lines(trip_id,stock_id,destination_area_id,planned_quantity,line_number)
    values(trip,bin.id,area,amount,line_position);
  end loop;
  return jsonb_build_object('id',trip);
end;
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
        'sourceJarRef','H' || j.label_ref,
        'plannedQuantity',trim_scale(l.planned_quantity)::text,'actualQuantity',trim_scale(l.actual_quantity)::text,
        'sourceQuantity',case when station is null then trim_scale(s.quantity)::text end,
        'sourceRevision',case when station is null then s.revision end,
        'label',case when station is null or s.store_id=station then prep.jar_detail(s.jar_id)
          when j.id is not null then jsonb_build_object('id',j.id,'useBy',b.use_by) end,
        'destinationLabel',prep.jar_detail(l.destination_jar_id),'destinationArea',a.name) order by l.line_number nulls last,i.name,l.id)
        from prep.trip_lines l join prep.stock s on s.id=l.stock_id join prep.items i on i.id=s.item_id
        left join prep.jars j on j.id=s.jar_id left join prep.batches b on b.id=j.batch_id
        join prep.areas a on a.id=l.destination_area_id where l.trip_id=t.id))
    order by (t.state in ('open','needs_review')) desc,t.created_at desc,t.id),'[]'::jsonb)
  from visible t join prep.members m on m.id=t.courier_id
  where t.position<=60 or t.state in ('open','needs_review')
$$;
