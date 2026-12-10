begin;
insert into prep.members values
  ('00000000-0000-0000-0000-000000000051','Norcross counter','staff',array['norcross'],true),
  ('00000000-0000-0000-0000-000000000052','Duluth counter','staff',array['duluth'],true);

do $$
declare
  actor uuid := '00000000-0000-0000-0000-000000000051';
  other_store uuid := '00000000-0000-0000-0000-000000000052';
  day date := prep.business_date('norcross');
  milk uuid := prep.bin_id('norcross','norcross-front','whole-milk');
  result jsonb;
  report uuid;
  details jsonb;
  summary jsonb;
begin
  result := public.preptrack_command(actor,gen_random_uuid(),'submit_count',jsonb_build_object(
    'storeId','norcross','businessDate',day,'lines',jsonb_build_array(
      jsonb_build_object('stockId',milk,'areaId','norcross-front','itemId','whole-milk','state','counted',
        'quantity','{"value":"0","unitId":"each"}'::jsonb),
      jsonb_build_object('areaId','norcross-back','itemId','classic-milk-tea','state','counted',
        'quantity','{"value":"8","unitId":"qt"}'::jsonb,'preparedOn',day-1,'useBy',day+6),
      jsonb_build_object('areaId','norcross-back','itemId','classic-milk-tea','state','uncounted'),
      jsonb_build_object('areaId','norcross-back','itemId','classic-milk-tea','state','uncounted'))));
  assert result->>'status'='committed', 'blank jars at the same location can be recorded';
  report := (result#>>'{value,id}')::uuid;
  assert (select count(*) from prep.movements where operation_id in
    (select id from prep.commands where response#>>'{value,id}'=report::text))=2, 'blanks do not move stock';

  perform public.preptrack_command(actor,gen_random_uuid(),'submit_count',jsonb_build_object(
    'storeId','norcross','businessDate',day,'lines',jsonb_build_array(
      jsonb_build_object('stockId',milk,'areaId','norcross-front','itemId','whole-milk','state','counted',
        'basisRevision',1,'quantity','{"value":"5","unitId":"each"}'::jsonb))));
  assert (select quantity from prep.stock where id=milk)=5, 'a later report changed stock';

  select entry into strict summary
  from jsonb_array_elements(public.preptrack_command(actor,null,'read_counts','{}')->'value') entry
  where entry->>'id'=report::text;
  assert (summary->>'counted')::int=2 and (summary->>'uncounted')::int=2, 'summary counts all observations';

  details := public.preptrack_command(actor,null,'read_count',jsonb_build_object('countId',report))->'value';
  assert jsonb_array_length(details)=4, 'the report includes counted and uncounted lines';
  assert exists(select 1 from jsonb_array_elements(details) entry where entry->>'item'='Whole Milk'
    and entry#>>'{quantity,value}'='0'), 'report preserves the original counted zero';
  assert exists(select 1 from jsonb_array_elements(details) entry where entry->>'item'='Classic Milk Tea'
    and entry->>'area'='Tủ sau' and entry->>'jarRef' like 'H%' and entry#>>'{quantity,value}'='8'
    and entry#>>'{quantity,unitId}'='qt' and entry->>'useBy'=(day+6)::text), 'report preserves jar and typed units';
  assert (select count(*) from jsonb_array_elements(details) entry where entry->>'quantity' is null)=2,
    'blank quantities stay distinct from explicit zero';
  begin
    perform public.preptrack_command(other_store,null,'read_count',jsonb_build_object('countId',report));
    raise exception 'A member from another store could read the report';
  exception when insufficient_privilege then null;
  end;
  assert not has_function_privilege('authenticated','prep.read_count(prep.members,uuid)','execute'),
    'the helper must be accessed through the service gateway';
end;
$$;
rollback;
