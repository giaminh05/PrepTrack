begin;
insert into prep.members values ('00000000-0000-0000-0000-000000000043','Fixture','manager',array['norcross','duluth'],true);
do $$
declare
  actor uuid := '00000000-0000-0000-0000-000000000043';
  result jsonb;
  bin prep.stock;
  trip uuid;
  line uuid;
  delivered_body jsonb;
  day date := prep.business_date('norcross');
begin
  result:=public.preptrack_command(actor,gen_random_uuid(),'finish_prep',jsonb_build_object(
    'itemId','classic-milk-tea','areaId','norcross-back','preparedOn',day,
    'jars','[{"quantity":{"value":"3","unitId":"L"}}]'::jsonb));
  select * into strict bin from prep.stock where jar_id=(result #>> '{value,jars,0,id}')::uuid;
  result:=public.preptrack_command(actor,gen_random_uuid(),'create_trip',jsonb_build_object('courierId',actor,
    'lines',jsonb_build_array(jsonb_build_object('stockId',bin.id,'destinationAreaId','duluth-back','quantity','{"value":"3","unitId":"L"}'::jsonb))));
  trip:=(result #>> '{value,id}')::uuid;
  select id into line from prep.trip_lines where trip_id=trip;
  update prep.batches b set prepared_on=day-8,use_by=day-1 from prep.jars j where j.id=bin.jar_id and b.id=j.batch_id;
  delivered_body:=jsonb_build_object('tripId',trip,'actualLines',jsonb_build_array(jsonb_build_object(
    'lineId',line,'quantity','{"value":"3","unitId":"L"}'::jsonb)));
  result:=public.preptrack_command(actor,gen_random_uuid(),'record_delivery',delivered_body);
  assert result->>'status'='needs_review', 'expired on arrival requires a manager';
  result:=public.preptrack_command(actor,gen_random_uuid(),'resolve_delivery',jsonb_build_object('tripId',trip,'reason','physically verified at Duluth'));
  assert result #>> '{value,state}'='delivered', 'verified receipt recorded even if expired';
  assert prep.reserved(bin.id)=0, 'reservation released';
  assert (select sum(quantity)=3 and sum(prep.usable(s))=0 from prep.stock s where store_id='duluth' and jar_id=bin.jar_id),
    'expired goods recorded at actual location and unavailable';
  perform public.preptrack_command(actor,gen_random_uuid(),'report_jar',jsonb_build_object(
    'stockId',(select id from prep.stock where store_id='duluth' and jar_id=bin.jar_id),
    'quantity','{"value":"3","unitId":"L"}'::jsonb,'disposition','expired_disposed','reason','fixture'));
  assert (select sum(quantity)=0 from prep.stock where jar_id=bin.jar_id), 'can dispose at destination';
end;
$$;
rollback;
