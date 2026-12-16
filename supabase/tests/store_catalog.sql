begin;
insert into prep.members(id,display_name,role,stores) values
  ('00000000-0000-0000-0000-000000000081','Catalog fixture','manager',array['norcross','duluth']);
insert into prep.store_accounts(id,store_id) values ('00000000-0000-0000-0000-000000000082','norcross');

do $$
declare
  manager uuid := '00000000-0000-0000-0000-000000000081';
  station uuid := '00000000-0000-0000-0000-000000000082';
  legacy_bin uuid := prep.bin_id('norcross','norcross-main','frozen-bananas');
  report uuid;
  result jsonb;
  original jsonb := '{"quantity":{"value":"7","unitId":"L"}}';
begin
  update prep.stock set quantity=7,revision=1 where id=legacy_bin;
  insert into prep.counts(store_id,business_date,actor_id) values('norcross',prep.business_date('norcross'),manager) returning id into report;
  insert into prep.count_lines(count_id,stock_id,item_id,area_id,observed_at,input,quantity,state)
  values(report,legacy_bin,'frozen-bananas','norcross-main',now(),original,7,'posted');
  insert into prep.thresholds values('frozen-bananas','norcross',8);
  insert into prep.alerts(item_id,scope,quantity,threshold,opened_at) values('frozen-bananas','norcross',7,8,now());

  result := public.preptrack_session_command(station,null,'read_inventory','{}')->'value';
  assert jsonb_array_length(result->'areas')=2;
  assert result->'areas' @> '[{"id":"norcross-front"},{"id":"norcross-back"}]';
  assert jsonb_array_length(result->'stock')=0 and jsonb_array_length(result->'lowFlags')=0;
  assert result->'items' @> '[{"id":"frozen-mango-bag","productId":"frozen-mango","units":["bag"]},
    {"id":"frozen-mango-case","unit":"case"},{"id":"frozen-bananas-bag","unit":"bag"},
    {"id":"frozen-bananas-case","unit":"case"},{"id":"frozen-passion-fruit-bottle","unit":"bottle"},
    {"id":"frozen-kumquat-bottle","unit":"bottle"},{"id":"frozen-durian-box","unit":"box"},
    {"id":"frozen-corn-bag","productId":"frozen-corn","unit":"bag"},
    {"id":"frozen-corn-case","productId":"frozen-corn","unit":"case"},
    {"id":"fresh-oranges","productId":"fresh-oranges","unit":"each"},
    {"id":"fresh-oranges-bag","productId":"fresh-oranges","unit":"bag"},
    {"id":"grass-jelly","productId":"grass-jelly","unit":"tray"},
    {"id":"grass-jelly-container","productId":"grass-jelly","unit":"container"},
    {"id":"herbal","unit":"L"},{"id":"matcha-base","unit":"L"},
    {"id":"thach-trong","unit":"container"},{"id":"sauce-com","unit":"L"},{"id":"sauce-bap","unit":"L"}]';
  assert not (result->'items' @> '[{"id":"kem-com"}]'), 'kem-com duplicate should be retired';
  result := public.preptrack_session_command(station,null,'read_count',jsonb_build_object('countId',report))->'value';
  assert result#>'{0,quantity}'=original->'quantity' and result#>>'{0,area}'='Khu chung';

  begin
    perform prep.amount('frozen-mango-bag','{"value":"1","unitId":"case"}');
    raise exception 'An unconfirmed case-to-bag conversion was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.preptrack_session_command(manager,gen_random_uuid(),'submit_count',jsonb_build_object(
      'storeId','norcross','businessDate',prep.business_date('norcross'),
      'lines','[{"areaId":"norcross-main","itemId":"whole-milk","state":"counted","quantity":{"value":"1","unitId":"each"}}]'::jsonb));
    raise exception 'A new count accepted a retired location';
  exception when invalid_parameter_value then null;
  end;

  result := public.preptrack_session_command(manager,gen_random_uuid(),'submit_count',jsonb_build_object(
    'storeId','norcross','businessDate',prep.business_date('norcross'),'lines','[
      {"areaId":"norcross-front","itemId":"frozen-mango-bag","state":"counted","quantity":{"value":"2","unitId":"bag"}},
      {"areaId":"norcross-back","itemId":"frozen-mango-bag","state":"counted","quantity":{"value":"3","unitId":"bag"}},
      {"areaId":"norcross-front","itemId":"frozen-mango-case","state":"counted","quantity":{"value":"1","unitId":"case"}},
      {"areaId":"norcross-back","itemId":"frozen-durian-box","state":"uncounted"}
    ]'::jsonb));
  assert result->>'status'='committed' and result#>>'{value,posted}'='3';
  report := (result#>>'{value,id}')::uuid;
  result := public.preptrack_session_command(station,null,'read_count',jsonb_build_object('countId',report))->'value';
  assert result @> '[{"item":"Mango","area":"Tủ trước","quantity":{"value":"2","unitId":"bag"}},
    {"item":"Mango","area":"Tủ sau","quantity":{"value":"3","unitId":"bag"}},
    {"item":"Mango","area":"Tủ trước","quantity":{"value":"1","unitId":"case"}},
    {"item":"Durian","unit":"box","quantity":null}]';
  result := public.preptrack_session_command(station,null,'read_inventory','{}')->'value';
  assert jsonb_array_length(result->'stock')=3;
  assert result->'stock' @> '[{"itemId":"frozen-mango-bag","areaId":"norcross-front","quantity":"2"},
    {"itemId":"frozen-mango-bag","areaId":"norcross-back","quantity":"3"},{"itemId":"frozen-mango-case","quantity":"1"}]';
  assert (select quantity=7 from prep.stock where id=legacy_bin), 'legacy balances remain available for audit';

  perform public.preptrack_session_command(manager,gen_random_uuid(),'set_threshold',
    '{"itemId":"frozen-mango-bag","scope":"norcross","quantity":{"value":"5","unitId":"bag"}}');
  result := public.preptrack_session_command(station,null,'read_inventory','{}')#>'{value,lowFlags}';
  assert result='[{"itemId":"frozen-mango-bag","scope":"norcross"}]';

  -- Station phones cannot invoke manager inventory edit actions.
  begin
    perform public.preptrack_session_command(station,gen_random_uuid(),'adjust_stock',
      '{"storeId":"norcross","itemId":"fresh-oranges-bag","areaId":"norcross-front","quantity":{"value":"4","unitId":"bag"}}');
    raise exception 'Station account should not adjust stock directly';
  exception when insufficient_privilege then null;
  end;

  -- Manager adjusts stock directly on an item bin, adds/removes units, creates and retires an item.
  perform public.preptrack_session_command(manager,gen_random_uuid(),'adjust_stock',
    '{"storeId":"norcross","itemId":"fresh-oranges-bag","areaId":"norcross-front","quantity":{"value":"4","unitId":"bag"},"reason":"Delivery arrival"}');
  assert exists(select 1 from prep.stock s where s.store_id='norcross' and s.item_id='fresh-oranges-bag' and s.quantity=4);

  begin
    perform public.preptrack_session_command(manager,gen_random_uuid(),'manage_item_units',
      '{"productId":"fresh-oranges","op":"remove_unit","itemId":"fresh-oranges-bag"}');
    raise exception 'Removing a unit with positive stock should fail';
  exception when sqlstate 'PTP02' then null;
  end;

  perform public.preptrack_session_command(manager,gen_random_uuid(),'adjust_stock',
    '{"storeId":"norcross","itemId":"fresh-oranges-bag","areaId":"norcross-front","quantity":{"value":"0","unitId":"bag"}}');
  perform public.preptrack_session_command(manager,gen_random_uuid(),'manage_item_units',
    '{"productId":"fresh-oranges","op":"remove_unit","itemId":"fresh-oranges-bag"}');
  assert not exists(select 1 from prep.items where id='fresh-oranges-bag' and active);

  result := public.preptrack_session_command(manager,gen_random_uuid(),'create_item',
    '{"name":"Winter Melon Tea","category":"Tea & Coffee","unit":"L","prep":true}');
  assert (result#>>'{value,productId}') is not null;
  perform public.preptrack_session_command(manager,gen_random_uuid(),'retire_item',
    jsonb_build_object('productId', result#>>'{value,productId}'));
  assert not exists(select 1 from prep.items where id=(result#>>'{value,productId}') and active);
end;
$$;
rollback;
