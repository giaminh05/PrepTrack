begin;
insert into prep.members values
  ('00000000-0000-0000-0000-000000000021','Pilot manager','manager',array['norcross','duluth'],true),
  ('00000000-0000-0000-0000-000000000022','Pilot staff','staff',array['norcross','duluth'],true);
do $$
declare
  manager uuid := '00000000-0000-0000-0000-000000000021';
  staff uuid := '00000000-0000-0000-0000-000000000022';
  old_duluth uuid := prep.bin_id('duluth','duluth-front','frozen-bananas-bag');
  source uuid := prep.bin_id('norcross','norcross-front','frozen-bananas-bag');
  day date := prep.business_date('duluth');
  job uuid;
  trip uuid;
  line uuid;
  old_revision bigint;
  output jsonb;
begin
  output := public.preptrack_command(staff,gen_random_uuid(),'submit_count',jsonb_build_object(
      'storeId','duluth','businessDate',day,'lines',jsonb_build_array(jsonb_build_object('stockId',old_duluth,
      'itemId','frozen-bananas-bag','areaId','duluth-front','state','counted','basisRevision',0,
      'quantity','{"value":"1","unitId":"bag"}'::jsonb))));
  assert output->>'status'='committed', 'Duluth baseline count commits';
  select revision into old_revision from prep.stock where id=old_duluth;
  update prep.stock set quantity=5 where id=source;
  perform public.preptrack_command(manager,gen_random_uuid(),'set_threshold',
    '{"itemId":"frozen-bananas-bag","scope":"duluth","quantity":{"value":"1","unitId":"bag"}}');
  assert (select count(*)=1 from prep.alerts where item_id='frozen-bananas-bag' and closed_at is null), 'manager gets low episode';
  output := public.preptrack_command(manager,gen_random_uuid(),'assign_prep',jsonb_build_object(
    'itemId','classic-milk-tea','assignedUserId',staff,'quantity','{"value":"3","unitId":"L"}'::jsonb));
  job := (output #>> '{value,id}')::uuid;
  output := public.preptrack_command(staff,gen_random_uuid(),'finish_prep',jsonb_build_object(
    'jobId',job,'preparedOn',day,'areaId','norcross-back',
    'jars','[{"quantity":{"value":"3","unitId":"L"}}]'::jsonb));
  assert output #>> '{value,jars,0,makerName}'='Pilot staff', 'assigned operator appears on saved label';
  begin
    perform public.preptrack_command(staff,gen_random_uuid(),'finish_prep',jsonb_build_object('jobId',job));
    raise exception 'duplicate completion should conflict';
  exception when unique_violation then null;
  end;
  output := public.preptrack_command(manager,gen_random_uuid(),'create_trip',jsonb_build_object('courierId',staff,
    'lines',jsonb_build_array(jsonb_build_object('stockId',source,'destinationAreaId','duluth-front',
      'quantity','{"value":"4","unitId":"bag"}'::jsonb))));
  trip := (output #>> '{value,id}')::uuid;
  select id into line from prep.trip_lines where trip_id=trip;
  perform public.preptrack_command(staff,gen_random_uuid(),'record_delivery',jsonb_build_object(
    'tripId',trip,'actualLines',jsonb_build_array(jsonb_build_object('lineId',line,'quantity','{"value":"3","unitId":"bag"}'::jsonb))));
  assert (select quantity=4 from prep.stock where id=old_duluth), '1 bag plus 3 bags delivered is 4 bags';
  assert (select quantity=2 from prep.stock where id=source), 'unused reservation does not leave origin';
  assert (select count(*)=0 from prep.alerts where item_id='frozen-bananas-bag' and closed_at is null), 'delivery closes low episode';
  output := public.preptrack_command(staff,gen_random_uuid(),'submit_count',jsonb_build_object(
      'storeId','duluth','businessDate',day,'lines',jsonb_build_array(jsonb_build_object('stockId',old_duluth,
      'itemId','frozen-bananas-bag','areaId','duluth-front','state','counted','basisRevision',old_revision,
      'quantity','{"value":"1","unitId":"bag"}'::jsonb))));
  assert output->>'status'='needs_review', 'count observed before trip remains for review';
  assert (select quantity=4 from prep.stock where id=old_duluth), 'stale count cannot erase 3 bags received';
end;
$$;
set local role service_role;
select public.preptrack_command('00000000-0000-0000-0000-000000000022',null,'read_context','{}') #>> '{value,actor,role}' as verified_service_role;
rollback;
