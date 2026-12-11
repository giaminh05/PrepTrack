begin;
insert into prep.members values ('00000000-0000-0000-0000-000000000013','Fixture','manager',array['norcross','duluth'],true);
do $$
declare
  actor uuid := '00000000-0000-0000-0000-000000000013';
  source_id uuid := prep.bin_id('norcross','norcross-front','frozen-bananas-bag');
  dest_id uuid := prep.bin_id('duluth','duluth-front','frozen-bananas-bag');
  trip uuid;
  line_id uuid;
  submit_id uuid := gen_random_uuid();
  body jsonb;
  result jsonb;
begin
  update prep.stock set quantity=7 where id=source_id;
  update prep.stock set quantity=1 where id=dest_id;
  result := public.preptrack_command(actor,gen_random_uuid(),'create_trip',jsonb_build_object(
    'courierId',actor,'lines',jsonb_build_array(jsonb_build_object('stockId',source_id,'destinationAreaId','duluth-front',
      'quantity','{"value":"3","unitId":"bag"}'::jsonb))));
  trip := (result #>> '{value,id}')::uuid;
  select id into line_id from prep.trip_lines where trip_id=trip;
  assert prep.reserved(source_id)=3, 'reservation';
  assert (select quantity=7 from prep.stock where id=source_id), 'stock stays at origin until posting';
  body := jsonb_build_object('tripId',trip,'actualLines',jsonb_build_array(jsonb_build_object('lineId',line_id,'quantity','{"value":"3","unitId":"bag"}'::jsonb)));
  result := public.preptrack_command(actor,submit_id,'record_delivery',body);
  assert result->>'status'='committed', 'delivery committed';
  assert public.preptrack_command(actor,submit_id,'record_delivery',body)=result, 'retry returns original result';
  assert (select quantity=4 from prep.stock where id=source_id), 'origin down 3';
  assert (select quantity=4 from prep.stock where id=dest_id), 'destination becomes 4';
  assert (select count(*)=2 and sum(amount)=0 from prep.movements where operation_id=submit_id), 'paired movements once';
  assert prep.reserved(source_id)=0, 'reservation released';
  begin
    perform public.preptrack_command(actor,submit_id,'record_delivery',body || '{"changed":true}');
    raise exception 'changed content unexpectedly accepted';
  exception when unique_violation then null;
  end;
end;
$$;
rollback;
