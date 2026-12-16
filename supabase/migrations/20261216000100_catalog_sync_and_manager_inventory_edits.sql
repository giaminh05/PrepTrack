-- Sync active store catalog with the 12/15 stock count report and add manager inventory editing RPCs.

insert into prep.items(id,name,category,unit,is_prep,sort_order) values
  ('herbal', 'Herbal', 'Tea & Coffee', 'L', true, 407),
  ('matcha-base', 'Matcha Base', 'Tea & Coffee', 'L', true, 412),
  ('thach-trong', 'Thạch trong', 'Jelly & Toppings', 'container', true, 506),
  ('sauce-com', 'Sauce Cốm', 'Foam', 'L', true, 611),
  ('sauce-bap', 'Sauce Bắp', 'Foam', 'L', true, 612)
on conflict (id) do update set
  name=excluded.name,
  category=excluded.category,
  unit=excluded.unit,
  is_prep=excluded.is_prep,
  sort_order=excluded.sort_order,
  active=true;

insert into prep.units(item_id,unit,multiplier) values
  ('herbal','L',1),('herbal','qt',.946352946),('herbal','mL',.001),
  ('matcha-base','L',1),('matcha-base','qt',.946352946),('matcha-base','mL',.001),
  ('thach-trong','container',1),
  ('sauce-com','L',1),('sauce-com','qt',.946352946),('sauce-com','mL',.001),
  ('sauce-bap','L',1),('sauce-bap','qt',.946352946),('sauce-bap','mL',.001)
on conflict (item_id,unit) do update set multiplier=excluded.multiplier;

-- Merge Green Rice Foam and Kem Cốm under green-rice-foam while retaining historical records on kem-com.
update prep.items set active=false where id='kem-com';
update prep.alerts set closed_at=coalesce(closed_at,now()) where item_id='kem-com' and closed_at is null;

-- Add bag and case variants for Frozen Corn (leaving Frozen Bananas unchanged as bag/case).
with corn_packages as (
  select i.id,i.name,i.category,i.sort_order,p.unit
  from prep.items i cross join (values ('bag'),('case')) p(unit)
  where i.id='frozen-corn'
)
insert into prep.items(id,name,category,unit,is_prep,sort_order,product_id)
select id || '-' || unit,name,category,unit,false,sort_order,id from corn_packages
on conflict (id) do update set active=true,name=excluded.name,category=excluded.category,sort_order=excluded.sort_order,product_id=excluded.product_id;

insert into prep.units(item_id,unit,multiplier)
select id,unit,1 from prep.items where product_id='frozen-corn'
on conflict (item_id,unit) do update set multiplier=excluded.multiplier;

update prep.items set active=false where id='frozen-corn';
update prep.alerts set closed_at=coalesce(closed_at,now()) where item_id='frozen-corn' and closed_at is null;

-- Add bag variants alongside existing each items for Fresh Oranges, Avocados, and Apples.
update prep.items set product_id=id where id in ('fresh-oranges','fresh-avocados','fresh-apples') and product_id is null;

insert into prep.items(id,name,category,unit,is_prep,sort_order,product_id)
select id || '-bag',name,category,'bag',false,sort_order,id
from prep.items where id in ('fresh-oranges','fresh-avocados','fresh-apples')
on conflict (id) do update set active=true,name=excluded.name,category=excluded.category,sort_order=excluded.sort_order,product_id=excluded.product_id;

insert into prep.units(item_id,unit,multiplier)
select id || '-bag','bag',1 from prep.items where id in ('fresh-oranges','fresh-avocados','fresh-apples')
on conflict (item_id,unit) do update set multiplier=excluded.multiplier;

-- Add container variants alongside existing tray items for Grass Jelly and Pandan Jelly.
update prep.items set product_id=id where id in ('grass-jelly','pandan-jelly') and product_id is null;

insert into prep.items(id,name,category,unit,is_prep,sort_order,product_id)
select id || '-container',name,category,'container',true,sort_order,id
from prep.items where id in ('grass-jelly','pandan-jelly')
on conflict (id) do update set active=true,name=excluded.name,category=excluded.category,sort_order=excluded.sort_order,product_id=excluded.product_id;

insert into prep.units(item_id,unit,multiplier)
select id || '-container','container',1 from prep.items where id in ('grass-jelly','pandan-jelly')
on conflict (item_id,unit) do update set multiplier=excluded.multiplier;

create or replace function prep.adjust_stock(actor prep.members, operation uuid, payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  target_store text := payload->>'storeId';
  target_area text := payload->>'areaId';
  target_item text := payload->>'itemId';
  reason text := coalesce(nullif(left(trim(coalesce(payload->>'reason','')),300),''),'Manager adjustment');
  item prep.items;
  area prep.areas;
  bin prep.stock;
  amount numeric;
begin
  perform prep.require_store(actor, target_store);
  if payload->>'stockId' is not null then
    select * into strict bin from prep.stock s where s.id=(payload->>'stockId')::uuid for update;
    if bin.store_id<>target_store then raise exception 'Stock row does not belong to store' using errcode='22023'; end if;
    select * into strict item from prep.items i where i.id=bin.item_id and i.active;
    select * into strict area from prep.areas a where a.id=bin.area_id and a.active;
    if payload ? 'basisRevision' and bin.revision<>coalesce((payload->>'basisRevision')::bigint,-1) then
      raise exception 'Stock changed concurrently' using errcode='40001';
    end if;
  else
    select * into strict item from prep.items i where i.id=target_item and i.active and not i.is_prep;
    select * into strict area from prep.areas a where a.id=target_area and a.store_id=target_store and a.active;
    select * into bin from prep.stock s
    where s.store_id=target_store and s.area_id=target_area and s.item_id=item.id and s.jar_id is null
    for update;
    if found and payload ? 'basisRevision' and bin.revision<>coalesce((payload->>'basisRevision')::bigint,-1) then
      raise exception 'Stock changed concurrently' using errcode='40001';
    end if;
    if not found then
      insert into prep.stock(store_id,area_id,item_id,jar_id)
      values(target_store,area.id,item.id,null)
      on conflict (store_id,area_id,item_id,jar_id) do nothing;
      select * into strict bin from prep.stock s
      where s.store_id=target_store and s.area_id=target_area and s.item_id=item.id and s.jar_id is null
      for update;
    end if;
  end if;
  amount := prep.amount(item.id, payload->'quantity', true);
  if amount < prep.reserved(bin.id) then
    raise exception 'Quantity cannot be below reserved delivery amount' using errcode='40001';
  end if;
  perform prep.change_stock(operation, actor.id, bin.id, amount - bin.quantity, payload->'quantity', 'manager edit: ' || reason, now());
  return jsonb_build_object('stockId', bin.id, 'quantity', trim_scale(amount)::text);
end;
$$;

create or replace function prep.create_item(actor prep.members, payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  item_name text := left(trim(coalesce(payload->>'name','')),80);
  cat text := payload->>'category';
  primary_unit text := payload->>'unit';
  prep_flag boolean := coalesce((payload->>'prep')::boolean, cat in ('Tea & Coffee','Jelly & Toppings','Foam','Other Prep'));
  next_sort int;
  base_id text;
  extra_units text[];
  package_unit text;
  variant_id text;
begin
  if length(item_name) < 1
      or cat not in ('Milk & Dairy','Frozen','Fresh Fruits','Bakery & Desserts','Tea & Coffee','Jelly & Toppings','Foam','Other Prep')
      or primary_unit not in ('each','bag','case','bottle','box','cup','tray','container','L') then
    raise exception 'Invalid item details' using errcode='22023';
  end if;
  if exists(select 1 from prep.items i where i.active and i.category=cat and lower(trim(i.name))=lower(item_name)) then
    raise exception 'Item already exists in this category' using errcode='PTP03';
  end if;
  select coalesce(max(sort_order),0)+1 into next_sort from prep.items where category=cat;
  base_id := 'custom-' || replace(gen_random_uuid()::text,'-','');
  if jsonb_typeof(payload->'extraUnits')='array' then
    select array_agg(distinct u) into extra_units
    from jsonb_array_elements_text(payload->'extraUnits') u
    where u<>primary_unit and u in ('each','bag','case','bottle','box','cup','tray','container','L');
  end if;

  insert into prep.items(id,name,category,unit,is_prep,sort_order,product_id)
  values(base_id,item_name,cat,primary_unit,prep_flag,next_sort,case when coalesce(array_length(extra_units,1),0)>0 then base_id else null end);

  insert into prep.units(item_id,unit,multiplier) values(base_id,primary_unit,1);
  if primary_unit='L' then
    insert into prep.units(item_id,unit,multiplier) values(base_id,'qt',.946352946),(base_id,'mL',.001) on conflict do nothing;
  end if;

  if extra_units is not null then
    foreach package_unit in array extra_units loop
      variant_id := base_id || '-' || package_unit;
      insert into prep.items(id,name,category,unit,is_prep,sort_order,product_id)
      values(variant_id,item_name,cat,package_unit,prep_flag,next_sort,base_id);
      insert into prep.units(item_id,unit,multiplier) values(variant_id,package_unit,1);
      if package_unit='L' then
        insert into prep.units(item_id,unit,multiplier) values(variant_id,'qt',.946352946),(variant_id,'mL',.001) on conflict do nothing;
      end if;
    end loop;
  end if;

  return jsonb_build_object('productId', base_id);
end;
$$;

create or replace function prep.item_in_use(p_item_id text) returns boolean
language sql stable set search_path = '' as $$
  select exists(select 1 from prep.stock s where s.item_id=p_item_id and (s.quantity>0 or prep.reserved(s.id)>0))
    or exists(select 1 from prep.trip_lines l join prep.trips t on t.id=l.trip_id join prep.stock s on s.id=l.stock_id
      where s.item_id=p_item_id and t.state in ('open','needs_review'));
$$;

create or replace function prep.manage_item_units(actor prep.members, payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  product text := payload->>'productId';
  op text := payload->>'op';
  target_unit text := payload->>'unit';
  target_item text := payload->>'itemId';
  new_name text := left(trim(coalesce(payload->>'name','')),80);
  sample prep.items;
  chosen prep.items;
  variant_id text;
  remaining_count int;
  l_item prep.items;
  has_history boolean;
begin
  select * into sample from prep.items i
  where i.active and (i.id=product or i.product_id=product)
  order by (i.id=product) desc, i.sort_order, i.unit limit 1;
  if not found then raise exception 'Item not found' using errcode='22023'; end if;

  if op='rename' then
    if length(new_name)<1 then raise exception 'Invalid item name' using errcode='22023'; end if;
    if exists(select 1 from prep.items i where i.active and i.category=sample.category
        and lower(trim(i.name))=lower(new_name) and i.id<>product and coalesce(i.product_id,'')<>product) then
      raise exception 'Item already exists in this category' using errcode='PTP03';
    end if;
    update prep.items set name=new_name where id=product or product_id=product;
    return jsonb_build_object('productId', product, 'name', new_name);
  end if;

  if op='add_unit' then
    if target_unit not in ('each','bag','case','bottle','box','cup','tray','container','L','qt','mL') then
      raise exception 'Unsupported unit' using errcode='22023';
    end if;
    if target_unit in ('qt','mL') then
      select * into l_item from prep.items i
      where i.active and (i.id=product or i.product_id=product) and i.unit='L' limit 1;
      if found then
        if exists(select 1 from prep.units u where u.item_id=l_item.id and u.unit=target_unit) then
          raise exception 'Unit already exists' using errcode='23505';
        end if;
        insert into prep.units(item_id,unit,multiplier)
        values(l_item.id,target_unit,case when target_unit='qt' then .946352946 else .001 end);
        return jsonb_build_object('productId', product, 'itemId', l_item.id);
      end if;
      raise exception 'Volume units require L base unit' using errcode='22023';
    end if;

    if exists(select 1 from prep.items i where i.active and (i.id=product or i.product_id=product) and i.unit=target_unit) then
      raise exception 'Unit already exists on item' using errcode='23505';
    end if;

    update prep.items set product_id=product where id=product and product_id is null;
    select * into chosen from prep.items i where (i.id=product or i.product_id=product) and i.unit=target_unit limit 1;
    if found then
      update prep.items set active=true, name=sample.name, category=sample.category, sort_order=sample.sort_order,
        is_prep=sample.is_prep, product_id=product where id=chosen.id;
      variant_id := chosen.id;
    else
      variant_id := product || '-' || target_unit;
      if exists(select 1 from prep.items where id=variant_id) then
        variant_id := product || '-' || target_unit || '-' || left(replace(gen_random_uuid()::text,'-',''),8);
      end if;
      insert into prep.items(id,name,category,unit,is_prep,sort_order,product_id)
      values(variant_id,sample.name,sample.category,target_unit,sample.is_prep,sample.sort_order,product);
    end if;
    insert into prep.units(item_id,unit,multiplier) values(variant_id,target_unit,1) on conflict do nothing;
    if target_unit='L' then
      insert into prep.units(item_id,unit,multiplier) values(variant_id,'qt',.946352946),(variant_id,'mL',.001) on conflict do nothing;
    end if;
    return jsonb_build_object('productId', product, 'itemId', variant_id);
  end if;

  if op='replace_unit' then
    select * into strict chosen from prep.items i
    where i.id=target_item and i.active and (i.id=product or i.product_id=product);
    if target_unit not in ('each','bag','case','bottle','box','cup','tray','container','L') then
      raise exception 'Unsupported unit' using errcode='22023';
    end if;
    if exists(select 1 from prep.items i where i.active and (i.id=product or i.product_id=product) and i.unit=target_unit) then
      raise exception 'Unit already exists on item' using errcode='23505';
    end if;
    if prep.item_in_use(chosen.id) then
      raise exception 'Zero stock and finish active deliveries before changing this unit' using errcode='PTP02';
    end if;
    has_history := exists(select 1 from prep.stock where item_id=chosen.id)
      or exists(select 1 from prep.count_lines where item_id=chosen.id)
      or exists(select 1 from prep.batches where item_id=chosen.id)
      or exists(select 1 from prep.thresholds where item_id=chosen.id);
    if not has_history then
      delete from prep.units where item_id=chosen.id;
      update prep.items set unit=target_unit where id=chosen.id;
      insert into prep.units(item_id,unit,multiplier) values(chosen.id,target_unit,1);
      if target_unit='L' then
        insert into prep.units(item_id,unit,multiplier) values(chosen.id,'qt',.946352946),(chosen.id,'mL',.001);
      end if;
      return jsonb_build_object('productId', product, 'itemId', chosen.id);
    end if;

    update prep.items set product_id=product where id=product and product_id is null;
    update prep.items set active=false where id=chosen.id;
    update prep.alerts set closed_at=coalesce(closed_at,now()) where item_id=chosen.id and closed_at is null;
    select * into l_item from prep.items i where (i.id=product or i.product_id=product) and i.unit=target_unit limit 1;
    if found then
      update prep.items set active=true, name=sample.name, category=sample.category, sort_order=sample.sort_order,
        is_prep=sample.is_prep, product_id=product where id=l_item.id;
      variant_id := l_item.id;
    else
      variant_id := product || '-' || target_unit;
      if exists(select 1 from prep.items where id=variant_id) then
        variant_id := product || '-' || target_unit || '-' || left(replace(gen_random_uuid()::text,'-',''),8);
      end if;
      insert into prep.items(id,name,category,unit,is_prep,sort_order,product_id)
      values(variant_id,sample.name,sample.category,target_unit,sample.is_prep,sample.sort_order,product);
    end if;
    insert into prep.units(item_id,unit,multiplier) values(variant_id,target_unit,1) on conflict do nothing;
    if target_unit='L' then
      insert into prep.units(item_id,unit,multiplier) values(variant_id,'qt',.946352946),(variant_id,'mL',.001) on conflict do nothing;
    end if;
    return jsonb_build_object('productId', product, 'itemId', variant_id);
  end if;

  if op='remove_unit' then
    select * into strict chosen from prep.items i
    where i.id=target_item and i.active and (i.id=product or i.product_id=product);
    if target_unit in ('qt','mL') and chosen.unit='L' then
      delete from prep.units where item_id=chosen.id and unit=target_unit;
      return jsonb_build_object('productId', product, 'itemId', chosen.id);
    end if;
    select count(*) into remaining_count from prep.items i where i.active and (i.id=product or i.product_id=product);
    if remaining_count <= 1 then
      raise exception 'Cannot remove the last unit from an item' using errcode='22023';
    end if;
    if prep.item_in_use(chosen.id) then
      raise exception 'Zero stock and finish active deliveries before removing this unit' using errcode='PTP02';
    end if;
    update prep.items set active=false where id=chosen.id;
    update prep.alerts set closed_at=coalesce(closed_at,now()) where item_id=chosen.id and closed_at is null;
    return jsonb_build_object('productId', product, 'removedItemId', chosen.id);
  end if;

  raise exception 'Unknown unit operation' using errcode='22023';
end;
$$;

create or replace function prep.retire_item(actor prep.members, payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  product text := payload->>'productId';
  variant prep.items;
  found_any boolean := false;
begin
  for variant in select * from prep.items i where i.active and (i.id=product or i.product_id=product) loop
    found_any := true;
    if prep.item_in_use(variant.id) then
      raise exception 'Zero stock and finish active deliveries before removing this item' using errcode='PTP02';
    end if;
  end loop;
  if not found_any then raise exception 'Item not found' using errcode='22023'; end if;
  update prep.items set active=false where id=product or product_id=product;
  update prep.alerts a set closed_at=coalesce(a.closed_at,now())
  from prep.items i where a.item_id=i.id and (i.id=product or i.product_id=product) and a.closed_at is null;
  return jsonb_build_object('productId', product);
end;
$$;

create or replace function public.preptrack_command(actor_id uuid, request_id uuid, action text, payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  actor prep.members;
  prior prep.commands;
  result jsonb;
begin
  select * into actor from prep.members m where m.id=actor_id and m.active for share;
  if not found then raise exception 'Active membership required' using errcode='42501'; end if;
  case action
    when 'read_context' then
      return jsonb_build_object('status','committed','value',jsonb_build_object(
        'actor', jsonb_build_object('id',actor.id,'name',actor.display_name,'role',actor.role,'stores',actor.stores),
        'staff', (select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.display_name,'stores',m.stores) order by m.display_name),'[]')
          from prep.members m where m.active and actor.role='manager')));
    when 'read_inventory' then
      return jsonb_build_object('status','committed','value',prep.read_inventory() || jsonb_build_object('lowFlags',prep.visible_low_flags()));
    when 'read_counts' then
      return jsonb_build_object('status','committed','value',prep.read_counts(actor));
    when 'read_count' then
      return jsonb_build_object('status','committed','value',prep.read_count(actor,(payload->>'countId')::uuid));
    when 'read_prep' then
      return jsonb_build_object('status','committed','value',prep.read_prep(actor));
    when 'read_trips' then
      return jsonb_build_object('status','committed','value',prep.read_trips(actor));
    when 'read_alerts' then
      return jsonb_build_object('status','committed','value',prep.read_alerts(actor));
    else null;
  end case;
  if action in ('assign_prep','create_trip','cancel_trip','resolve_delivery','reconcile_count','resolve_jar',
      'set_threshold','register_push','disable_push','adjust_stock','create_item','manage_item_units','retire_item')
      and actor.role <> 'manager' then
    raise exception 'Manager access is required' using errcode='42501';
  end if;
  if request_id is null or jsonb_typeof(payload) is distinct from 'object' then
    raise exception 'A valid operation is required' using errcode='22023';
  end if;
  -- Serialize inventory decisions across both stores for the two-store workload.
  perform pg_advisory_xact_lock(4968273);
  select * into prior from prep.commands c where c.id=request_id;
  if found then
    if prior.actor_id <> actor.id or prior.action <> action or prior.payload <> payload then
      raise exception 'Request ID already has a different operation' using errcode='23505';
    end if;
    return prior.response;
  end if;
  perform prep.validate_active_catalog(action,payload);
  case action
    when 'submit_count' then result := prep.submit_count(actor,request_id,payload);
    when 'reconcile_count' then result := prep.reconcile_count(actor,request_id,payload);
    when 'assign_prep' then result := prep.assign_prep(actor,payload);
    when 'finish_prep' then result := prep.finish_prep(actor,request_id,payload);
    when 'report_jar' then result := prep.report_jar(actor,request_id,payload);
    when 'resolve_jar' then result := prep.resolve_jar(actor,request_id,payload);
    when 'create_trip' then result := prep.create_trip(actor,payload);
    when 'record_delivery' then result := prep.record_delivery(actor,request_id,payload);
    when 'cancel_trip' then result := prep.cancel_trip(actor,payload);
    when 'resolve_delivery' then result := prep.resolve_delivery(actor,request_id,payload);
    when 'set_threshold' then result := prep.set_threshold(payload);
    when 'register_push' then result := prep.register_push(actor,payload);
    when 'disable_push' then result := prep.disable_push(actor,payload);
    when 'adjust_stock' then result := prep.adjust_stock(actor,request_id,payload);
    when 'create_item' then result := prep.create_item(actor,payload);
    when 'manage_item_units' then result := prep.manage_item_units(actor,payload);
    when 'retire_item' then result := prep.retire_item(actor,payload);
    else raise exception 'Unknown action' using errcode='22023';
  end case;
  if result->>'status' is null then result := jsonb_build_object('status','committed','value',result); end if;
  insert into prep.commands(id,actor_id,action,payload,response) values(request_id,actor.id,action,payload,result);
  return result;
end;
$$;

revoke all on all functions in schema prep from public, anon, authenticated;
grant execute on all functions in schema prep to service_role;
revoke execute on function public.preptrack_command(uuid,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.preptrack_command(uuid,uuid,text,jsonb) to service_role;
