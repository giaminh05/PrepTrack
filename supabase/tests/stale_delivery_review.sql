begin;
insert into prep.members values ('00000000-0000-0000-0000-000000000044','Fixture','manager',array['norcross','duluth'],true);
do $$
declare
  actor uuid := '00000000-0000-0000-0000-000000000044';
  bin uuid := prep.bin_id('norcross','norcross-front','frozen-bananas-bag');
  trip uuid;
  line uuid;
  output jsonb;
begin
  update prep.stock set quantity=5,revision=1 where id=bin;
  output:=public.preptrack_command(actor,gen_random_uuid(),'create_trip',jsonb_build_object('courierId',actor,
    'lines',jsonb_build_array(jsonb_build_object('stockId',bin,'destinationAreaId','duluth-front','quantity','{"value":"2","unitId":"bag"}'::jsonb))));
  trip:=(output #>> '{value,id}')::uuid;
  select id into line from prep.trip_lines where trip_id=trip;
  output:=public.preptrack_command(actor,gen_random_uuid(),'record_delivery',jsonb_build_object(
    'tripId',trip,'actualLines',jsonb_build_array(jsonb_build_object('lineId',line,'quantity','{"value":"3","unitId":"bag"}'::jsonb))));
  assert output->>'status'='needs_review', 'larger delivery requires review';
  update prep.stock set quantity=7,revision=2 where id=bin;
  begin
    perform public.preptrack_command(actor,gen_random_uuid(),'resolve_delivery',jsonb_build_object(
      'tripId',trip,'reason','stale source count','observedSource',jsonb_build_object(bin::text,
        jsonb_build_object('quantity','{"value":"5","unitId":"bag"}'::jsonb,'basisRevision',1,'observedAt',now()))));
    raise exception 'stale source observation accepted';
  exception when serialization_failure then null; end;
  assert (select quantity=7 from prep.stock where id=bin), 'source count retains newer amount';
  output:=public.preptrack_command(actor,gen_random_uuid(),'resolve_delivery',jsonb_build_object(
    'tripId',trip,'reason','verified source count','observedSource',jsonb_build_object(bin::text,
      jsonb_build_object('quantity','{"value":"5","unitId":"bag"}'::jsonb,'basisRevision',2,'observedAt',now()))));
  assert output #>> '{value,state}'='delivered', 'fresh review posts delivery';
  assert (select quantity=2 from prep.stock where id=bin), 'source deducted once from verified amount';
end;
$$;
rollback;
