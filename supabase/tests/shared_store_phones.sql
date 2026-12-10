begin;
insert into prep.members (id,display_name,role,stores) values
  ('00000000-0000-0000-0000-000000000071','Fixture manager','manager',array['norcross','duluth']);
insert into prep.store_accounts (id,store_id) values
  ('00000000-0000-0000-0000-000000000072','norcross'),
  ('00000000-0000-0000-0000-000000000073','duluth');

do $$
declare
  manager uuid := '00000000-0000-0000-0000-000000000071';
  norcross uuid := '00000000-0000-0000-0000-000000000072';
  duluth uuid := '00000000-0000-0000-0000-000000000073';
  staff uuid;
  operation uuid := gen_random_uuid();
  receipt uuid := gen_random_uuid();
  original_pin text := repeat('a',64);
  reset_pin text := repeat('b',64);
  bad_pin text := repeat('c',64);
  result jsonb;
  batch jsonb;
  inbound_bin uuid;
  other_bin uuid;
  first_jar_ref text;
  second_jar_ref text;
  trip uuid;
  line uuid;
  other_line uuid;
  report uuid;
  account uuid;
  branch text;
begin
  assert not has_function_privilege('authenticated','public.preptrack_session_command(uuid,uuid,text,jsonb,text)','execute');
  assert not has_table_privilege('authenticated','prep.staff_pins','select');

  begin
    perform public.preptrack_session_command(norcross,null,'read_staff','{}');
    raise exception 'A store phone received the management roster';
  exception when insufficient_privilege then null;
  end;
  result := public.preptrack_session_command(manager,operation,'create_staff','{"name":"Quỳnh Anh"}',original_pin);
  staff := (result#>>'{value,id}')::uuid;
  assert public.preptrack_session_command(manager,operation,'create_staff','{"name":"Quỳnh Anh"}',original_pin)=result;
  assert not exists(select 1 from prep.commands where id=operation and payload::text like '%'||original_pin||'%');
  begin
    perform public.preptrack_session_command(manager,gen_random_uuid(),'create_staff','{"name":"Other staff"}',original_pin);
    raise exception 'Duplicate PIN was assigned';
  exception when sqlstate 'PTP01' then null;
  end;
  assert (select count(*) from prep.staff_pins)=1;
  begin
    perform public.preptrack_session_command(staff,null,'read_context','{}');
    raise exception 'An employee identity signed into the store gateway';
  exception when insufficient_privilege then null;
  end;
  assert public.preptrack_session_command(duluth,null,'read_context','{}')#>>'{value,actor,stationStoreId}'='duluth';
  begin
    perform public.preptrack_session_command(norcross,gen_random_uuid(),'submit_count','{"storeId":"duluth"}',original_pin);
    raise exception 'Count crossed the store phone boundary';
  exception when insufficient_privilege then null;
  end;

  batch := jsonb_build_object('itemId','classic-milk-tea','areaId','duluth-back','preparedOn',prep.business_date('duluth'),
    'jars','[{"quantity":{"value":"3","unitId":"L"}},{"quantity":{"value":"2","unitId":"L"}}]'::jsonb);
  begin
    perform public.preptrack_session_command(norcross,gen_random_uuid(),'finish_prep',batch,original_pin);
    raise exception 'Prep crossed the store phone boundary';
  exception when insufficient_privilege then null;
  end;
  assert public.preptrack_session_command(duluth,receipt,'finish_prep',batch)->>'status'='pin_required';
  assert public.preptrack_session_command(duluth,receipt,'finish_prep',batch,bad_pin)->>'status'='pin_invalid';
  result := public.preptrack_session_command(duluth,receipt,'finish_prep',batch,original_pin);
  assert result->>'actorName'='Quỳnh Anh';
  assert result#>>'{value,jars,0,makerName}'='Quỳnh Anh';
  assert (result#>>'{value,jars,0,useBy}')::date=prep.business_date('duluth')+7;
  assert public.preptrack_session_command(duluth,receipt,'finish_prep',batch,original_pin)=result;
  assert (select count(*) from prep.movements where operation_id=receipt and actor_id=staff)=2;
  assert (select store_account_id=duluth from prep.commands where id=receipt);

  result := public.preptrack_session_command(norcross,gen_random_uuid(),'submit_count',jsonb_build_object(
    'storeId','norcross','businessDate',prep.business_date('norcross'),'lines',jsonb_build_array(jsonb_build_object(
      'areaId','norcross-front','itemId','whole-milk','state','counted','quantity','{"value":"0","unitId":"each"}'::jsonb))),
    original_pin);
  report := (result#>>'{value,id}')::uuid;
  assert (select actor_id=staff from prep.counts where id=report);
  begin
    perform public.preptrack_session_command(duluth,null,'read_count',jsonb_build_object('countId',report));
    raise exception 'The other store phone opened an individual count';
  exception when insufficient_privilege then null;
  end;

  result := public.preptrack_session_command(norcross,gen_random_uuid(),'finish_prep',
    batch || jsonb_build_object('areaId','norcross-back','jars',jsonb_build_array(batch#>'{jars,0}',batch#>'{jars,0}')),original_pin);
  select id into strict inbound_bin from prep.stock where jar_id=(result#>>'{value,jars,1,id}')::uuid and store_id='norcross';
  select id into strict other_bin from prep.stock where jar_id=(result#>>'{value,jars,0,id}')::uuid and store_id='norcross';
  first_jar_ref := result#>>'{value,jars,1,jarRef}';
  second_jar_ref := result#>>'{value,jars,0,jarRef}';

  insert into prep.thresholds(item_id,scope,amount) values
    ('classic-milk-tea','norcross',20),('classic-milk-tea','duluth',20),('classic-milk-tea','combined',20);
  perform prep.evaluate_alerts(now());
  for account, branch in select id,store_id from prep.store_accounts loop
    result := public.preptrack_session_command(account,null,'read_inventory',
      jsonb_build_object('storeId',case branch when 'norcross' then 'duluth' else 'norcross' end));
    assert result->>'status'='committed';
    result := result->'value';
    assert jsonb_array_length(result->'stores')=1 and result#>>'{stores,0,id}'=branch;
    assert jsonb_array_length(result->'areas')>0 and not exists (
      select 1 from jsonb_array_elements(result->'areas') area where area->>'storeId' is distinct from branch);
    assert jsonb_array_length(result->'stock')>0 and not exists (
      select 1 from jsonb_array_elements(result->'stock') stock where stock->>'storeId' is distinct from branch);
    assert (select count(*)=2 from jsonb_array_elements(result->'stock') stock
      where stock#>>'{label,itemId}'='classic-milk-tea');
    assert result->'lowFlags'=jsonb_build_array(jsonb_build_object('itemId','classic-milk-tea','scope',branch));
  end loop;
  result := public.preptrack_session_command(manager,null,'read_inventory','{}')->'value';
  assert jsonb_array_length(result->'stores')=2;
  assert (select count(distinct area->>'storeId')=2 from jsonb_array_elements(result->'areas') area);
  assert (select count(distinct stock->>'storeId')=2 from jsonb_array_elements(result->'stock') stock);
  assert jsonb_array_length(result->'lowFlags')=3 and result->'lowFlags' @> '[{"scope":"combined"}]';

  result := public.preptrack_session_command(manager,gen_random_uuid(),'create_trip',jsonb_build_object('courierId',staff,
    'lines',jsonb_build_array(
      jsonb_build_object('stockId',inbound_bin,'destinationAreaId','duluth-back','quantity','{"value":"3","unitId":"L"}'::jsonb),
      jsonb_build_object('stockId',other_bin,'destinationAreaId','duluth-back','quantity','{"value":"3","unitId":"L"}'::jsonb))));
  trip := (result#>>'{value,id}')::uuid;
  select id into strict line from prep.trip_lines where trip_id=trip and stock_id=inbound_bin;
  select id into strict other_line from prep.trip_lines where trip_id=trip and stock_id=other_bin;
  for account in select unnest(array[norcross,duluth,manager]) loop
    result := public.preptrack_session_command(account,null,'read_trips','{}')->'value';
    assert result#>>'{0,lines,0,id}'=line::text and result#>>'{0,lines,0,sourceJarRef}'=first_jar_ref;
    assert result#>>'{0,lines,1,id}'=other_line::text and result#>>'{0,lines,1,sourceJarRef}'=second_jar_ref;
  end loop;
  result := public.preptrack_session_command(duluth,null,'read_trips','{}')->'value';
  assert jsonb_array_length(result)=1;
  assert result#>>'{0,lines,0,plannedQuantity}'='3';
  assert result#>>'{0,lines,0,sourceQuantity}' is null and result#>>'{0,lines,0,sourceRevision}' is null;
  assert result#>'{0,lines,0,label}' ?& array['id','useBy'];
  assert not (result#>'{0,lines,0,label}' ?| array['quantity','makerName','jarRef']);
  result := public.preptrack_session_command(manager,null,'read_trips','{}')->'value';
  assert result#>>'{0,lines,0,sourceQuantity}'='3' and result#>>'{0,lines,0,sourceRevision}' is not null;
  assert result#>>'{0,lines,0,label,makerName}'='Quỳnh Anh';
  result := public.preptrack_session_command(duluth,gen_random_uuid(),'record_delivery',jsonb_build_object('tripId',trip,
    'actualLines',jsonb_build_array(
      jsonb_build_object('lineId',other_line,'quantity','{"value":"0","unitId":"L"}'::jsonb),
      jsonb_build_object('lineId',line,'quantity','{"value":"3","unitId":"L"}'::jsonb))),original_pin);
  assert result#>>'{value,state}'='delivered';
  assert (select quantity=0 from prep.stock where id=inbound_bin);
  assert (select quantity=3 from prep.stock where id=other_bin);
  assert (select sum(quantity)=8 from prep.stock where store_id='duluth' and item_id='classic-milk-tea');

  update prep.trip_lines set line_number=null where trip_id=trip;
  result := public.preptrack_session_command(duluth,null,'read_trips','{}')->'value';
  assert result#>'{0,lines}' @> jsonb_build_array(
    jsonb_build_object('sourceJarRef',first_jar_ref,'actualQuantity','3'),
    jsonb_build_object('sourceJarRef',second_jar_ref,'actualQuantity','0'));

  perform public.preptrack_session_command(manager,gen_random_uuid(),'reset_staff_pin',jsonb_build_object('staffId',staff),reset_pin);
  assert public.preptrack_session_command(duluth,receipt,'finish_prep',batch,original_pin)->>'status'='pin_invalid';
  assert public.preptrack_session_command(duluth,receipt,'finish_prep',batch,reset_pin)->>'actorName'='Quỳnh Anh';
  perform public.preptrack_session_command(manager,gen_random_uuid(),'revoke_staff_pin',jsonb_build_object('staffId',staff));
  for attempt in 1..3 loop
    assert public.preptrack_session_command(duluth,gen_random_uuid(),'finish_prep',batch,reset_pin)->>'status'='pin_invalid';
  end loop;
  assert public.preptrack_session_command(duluth,gen_random_uuid(),'finish_prep',batch,reset_pin)->>'status'='pin_locked';
end;
$$;
rollback;
