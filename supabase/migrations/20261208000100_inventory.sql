create schema prep;
revoke all on schema prep from public, anon, authenticated;
grant usage on schema prep to service_role;

create table prep.stores (
  id text primary key,
  name text not null,
  timezone text not null
);

create table prep.areas (
  id text primary key,
  store_id text not null references prep.stores,
  name text not null,
  sort_order integer not null,
  unique (store_id, id)
);

create table prep.items (
  id text primary key,
  name text not null,
  category text not null,
  unit text not null,
  is_prep boolean not null,
  sort_order integer not null,
  active boolean not null default true
);

create table prep.units (
  item_id text not null references prep.items,
  unit text not null,
  multiplier numeric(24,9) not null check (multiplier > 0),
  primary key (item_id, unit)
);

create table prep.members (
  id uuid primary key,
  display_name text not null check (length(display_name) between 1 and 80),
  role text not null check (role in ('staff','manager')),
  stores text[] not null,
  active boolean not null default true
);

create table prep.jobs (
  id uuid primary key default gen_random_uuid(),
  item_id text not null references prep.items,
  assigned_to uuid not null references prep.members,
  assigned_by uuid not null references prep.members,
  planned_quantity numeric(24,9) not null check (planned_quantity > 0),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table prep.batches (
  id uuid primary key default gen_random_uuid(),
  item_id text not null references prep.items,
  maker uuid not null references prep.members,
  maker_name text not null,
  prepared_on date,
  use_by date,
  job_id uuid unique references prep.jobs,
  check (prepared_on is null or use_by is null or use_by >= prepared_on)
);

create table prep.jars (
  id uuid primary key default gen_random_uuid(),
  label_ref bigint generated always as identity unique,
  batch_id uuid not null references prep.batches,
  item_id text not null references prep.items,
  fill_quantity numeric(24,9) not null check (fill_quantity > 0),
  fill_input jsonb not null,
  parent_id uuid references prep.jars,
  needs_review boolean not null default false,
  unique (id, item_id)
);

create table prep.stock (
  id uuid primary key default gen_random_uuid(),
  store_id text not null references prep.stores,
  area_id text not null,
  item_id text not null references prep.items,
  jar_id uuid,
  quantity numeric(24,9) not null default 0 check (quantity >= 0),
  revision bigint not null default 0,
  counted_at timestamptz,
  changed_at timestamptz not null default now(),
  foreign key (store_id, area_id) references prep.areas(store_id, id),
  foreign key (jar_id, item_id) references prep.jars(id, item_id),
  unique nulls not distinct (store_id, area_id, item_id, jar_id)
);

create table prep.commands (
  id uuid primary key,
  actor_id uuid not null references prep.members,
  action text not null,
  payload jsonb not null,
  response jsonb not null,
  saved_at timestamptz not null default now()
);

create table prep.movements (
  id bigint generated always as identity primary key,
  operation_id uuid not null references prep.commands deferrable initially deferred,
  actor_id uuid not null references prep.members,
  stock_id uuid not null references prep.stock,
  amount numeric(24,9) not null,
  original_quantity jsonb,
  reason text not null,
  recorded_at timestamptz not null default now()
);

create table prep.trips (
  id uuid primary key default gen_random_uuid(),
  origin_id text not null references prep.stores,
  destination_id text not null references prep.stores,
  courier_id uuid not null references prep.members,
  created_by uuid not null references prep.members,
  state text not null default 'open' check (state in ('open','delivered','needs_review','cancelled')),
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  delivery_payload jsonb,
  resolution text,
  check (origin_id <> destination_id)
);

create table prep.trip_lines (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references prep.trips,
  stock_id uuid not null references prep.stock,
  destination_area_id text not null references prep.areas,
  planned_quantity numeric(24,9) not null check (planned_quantity > 0),
  actual_quantity numeric(24,9) check (actual_quantity >= 0),
  destination_jar_id uuid references prep.jars,
  unique (trip_id, stock_id)
);

create table prep.issues (
  id uuid primary key default gen_random_uuid(),
  store_id text not null references prep.stores,
  item_id text not null references prep.items,
  jar_id uuid references prep.jars,
  actor_id uuid not null references prep.members,
  kind text not null check (kind in ('needs_review','expired_disposed','resolved')),
  quantity numeric(24,9),
  reason text not null,
  created_at timestamptz not null default now()
);

insert into prep.stores values ('norcross','Norcross','America/New_York'),('duluth','Duluth','America/New_York');
insert into prep.areas
select id || '-' || area.code, id, area.name, area.position
from prep.stores
cross join (values ('main','Khu chung',1),('front','Tủ trước',2),('back','Tủ sau',3)) as area(code,name,position);

insert into prep.items (id,name,category,unit,is_prep,sort_order) values
  ('a2-organic-milk', 'A2 Organic Milk', 'Milk & Dairy', 'each', false, 0),
  ('whole-milk', 'Whole Milk', 'Milk & Dairy', 'each', false, 1),
  ('lactaid-milk', 'Lactaid Milk', 'Milk & Dairy', 'each', false, 2),
  ('half-half', 'Half & Half', 'Milk & Dairy', 'each', false, 3),
  ('heavy-whipping-cream', 'Heavy Whipping Cream', 'Milk & Dairy', 'each', false, 4),
  ('whipped-cream', 'Whipped Cream', 'Milk & Dairy', 'each', false, 5),
  ('almond-milk', 'Almond Milk', 'Milk & Dairy', 'each', false, 6),
  ('cream-cheese', 'Cream Cheese', 'Milk & Dairy', 'each', false, 7),
  ('mozzarella-cheese', 'Mozzarella Cheese', 'Milk & Dairy', 'each', false, 8),
  ('cheddar-cheese', 'Cheddar Cheese', 'Milk & Dairy', 'each', false, 9),
  ('sausages', 'Sausages', 'Milk & Dairy', 'each', false, 10),
  ('eggs', 'Eggs', 'Milk & Dairy', 'each', false, 11),
  ('coconut-juice', 'Coconut Juice', 'Milk & Dairy', 'each', false, 12),
  ('frozen-mango', 'Mango', 'Frozen', 'each', false, 100),
  ('frozen-strawberries', 'Strawberries', 'Frozen', 'each', false, 101),
  ('frozen-dragon-fruit', 'Dragon Fruit', 'Frozen', 'each', false, 102),
  ('frozen-pineapple', 'Pineapple', 'Frozen', 'each', false, 103),
  ('frozen-corn', 'Corn', 'Frozen', 'each', false, 104),
  ('frozen-grapes', 'Grapes', 'Frozen', 'each', false, 105),
  ('frozen-kumquat', 'Kumquat', 'Frozen', 'each', false, 106),
  ('frozen-bananas', 'Bananas', 'Frozen', 'L', false, 107),
  ('frozen-passion-fruit', 'Passion Fruit', 'Frozen', 'each', false, 108),
  ('frozen-durian', 'Durian', 'Frozen', 'each', false, 109),
  ('fresh-mango', 'Mango', 'Fresh Fruits', 'each', false, 200),
  ('fresh-grapefruit', 'Grapefruit', 'Fresh Fruits', 'each', false, 201),
  ('fresh-grapes', 'Grapes', 'Fresh Fruits', 'each', false, 202),
  ('fresh-oranges', 'Oranges', 'Fresh Fruits', 'each', false, 203),
  ('fresh-avocados', 'Avocados', 'Fresh Fruits', 'each', false, 204),
  ('fresh-strawberries', 'Strawberries', 'Fresh Fruits', 'each', false, 205),
  ('fresh-lemon', 'Lemon', 'Fresh Fruits', 'bag', false, 206),
  ('fresh-bananas', 'Bananas', 'Fresh Fruits', 'each', false, 207),
  ('fresh-artichoke', 'Artichoke', 'Fresh Fruits', 'each', false, 208),
  ('fresh-apples', 'Apples', 'Fresh Fruits', 'each', false, 209),
  ('macaron', 'Macaron', 'Bakery & Desserts', 'box', false, 300),
  ('tiramisu', 'Tiramisu', 'Bakery & Desserts', 'cup', false, 301),
  ('classic-milk-tea', 'Classic Milk Tea', 'Tea & Coffee', 'L', true, 400),
  ('vn-coffee', 'VN Coffee', 'Tea & Coffee', 'L', true, 401),
  ('jasmine-milk-tea', 'Jasmine Milk Tea', 'Tea & Coffee', 'L', true, 402),
  ('artichoke-tea', 'Artichoke Tea', 'Tea & Coffee', 'L', true, 403),
  ('red-thai-tea', 'Red Thai Tea', 'Tea & Coffee', 'L', true, 404),
  ('green-thai-tea', 'Green Thai Tea', 'Tea & Coffee', 'L', true, 405),
  ('hibiscus', 'Hibiscus', 'Tea & Coffee', 'L', true, 406),
  ('magical', 'Magical', 'Tea & Coffee', 'L', true, 407),
  ('lotus-tea', 'Lotus Tea', 'Tea & Coffee', 'L', true, 408),
  ('gardenia-tea', 'Gardenia Tea', 'Tea & Coffee', 'L', true, 409),
  ('green-rice-milk-tea', 'Green Rice Milk Tea', 'Tea & Coffee', 'L', true, 410),
  ('corn-milk-tea', 'Corn Milk Tea', 'Tea & Coffee', 'L', true, 411),
  ('tamarind-jelly', 'Tamarind Jelly', 'Jelly & Toppings', 'tray', true, 500),
  ('kiwi-jelly', 'Kiwi Jelly', 'Jelly & Toppings', 'tray', true, 501),
  ('grass-jelly', 'Grass Jelly', 'Jelly & Toppings', 'tray', true, 502),
  ('egg-pudding', 'Egg Pudding', 'Jelly & Toppings', 'container', true, 503),
  ('coconut-pudding', 'Coconut Pudding', 'Jelly & Toppings', 'container', true, 504),
  ('pandan-jelly', 'Pandan Jelly', 'Jelly & Toppings', 'tray', true, 505),
  ('matcha-foam', 'Matcha Foam', 'Foam', 'L', true, 600),
  ('cheese-foam', 'Cheese Foam', 'Foam', 'L', true, 601),
  ('taro-foam', 'Taro Foam', 'Foam', 'L', true, 602),
  ('creme-brulee-foam', 'Crème Brûlée Foam', 'Foam', 'L', true, 603),
  ('pistachio-foam', 'Pistachio Foam', 'Foam', 'L', true, 604),
  ('coconut-foam', 'Coconut Foam', 'Foam', 'L', true, 605),
  ('corn-foam', 'Corn Foam', 'Foam', 'L', true, 606),
  ('green-rice-foam', 'Green Rice Foam', 'Foam', 'L', true, 607),
  ('kem-com', 'Kem Cốm', 'Foam', 'L', true, 608),
  ('lychee-foam', 'Lychee Foam', 'Foam', 'L', true, 609),
  ('gardenia-foam', 'Gardenia Foam', 'Foam', 'L', true, 610),
  ('waffle-mix', 'Waffle Mix', 'Other Prep', 'L', true, 700),
  ('soursop', 'Soursop', 'Other Prep', 'L', true, 701),
  ('avocado-pudding', 'Avocado Pudding', 'Other Prep', 'container', true, 702),
  ('coconut-milk', 'Coconut Milk', 'Other Prep', 'L', true, 703);

insert into prep.units select id, unit, 1 from prep.items;
insert into prep.units select id, 'qt', .946352946 from prep.items where unit='L';
insert into prep.units select id, 'mL', .001 from prep.items where unit='L';

create function prep.require_store(actor prep.members, selected text) returns void
language plpgsql set search_path = '' as $$
begin
  if selected is null or not selected = any(actor.stores) then
    raise exception 'Store access is required' using errcode='42501';
  end if;
end;
$$;

create function prep.amount(p_item text, input jsonb, allow_zero boolean default false) returns numeric
language plpgsql stable set search_path = '' as $$
declare
  multiplier numeric;
  result numeric;
begin
  if jsonb_typeof(input) is distinct from 'object'
    or coalesce(input->>'value','') !~ '^[0-9]{1,12}([.][0-9]{1,9})?$' then
    raise exception 'Invalid quantity' using errcode='22023';
  end if;
  select u.multiplier into multiplier from prep.units u where u.item_id=p_item and u.unit=input->>'unitId';
  if not found then raise exception 'Unit is not configured' using errcode='22023'; end if;
  result := round((input->>'value')::numeric * multiplier, 9);
  if result < 0 or not allow_zero and result = 0 then
    raise exception 'Quantity must be positive' using errcode='22023';
  end if;
  return result;
end;
$$;

create function prep.business_date(p_store text, p_time timestamptz default now()) returns date
language sql stable set search_path = '' as $$
  select (p_time at time zone timezone)::date from prep.stores where id=p_store
$$;

create function prep.usable(s prep.stock, p_time timestamptz default now()) returns numeric
language sql stable set search_path = '' as $$
  select case when s.jar_id is null
      then case when exists(select 1 from prep.items i where i.id=s.item_id and i.is_prep) then 0 else s.quantity end
    when exists (select 1 from prep.jars j join prep.batches b on b.id=j.batch_id
      where j.id=s.jar_id and not j.needs_review and b.use_by >= prep.business_date(s.store_id,p_time))
    then s.quantity else 0 end
$$;

create function prep.reserved(p_stock uuid, p_exclude uuid default null) returns numeric
language sql stable set search_path = '' as $$
  select coalesce(sum(l.planned_quantity),0) from prep.trip_lines l
  join prep.trips t on t.id=l.trip_id
  where l.stock_id=p_stock and t.state in ('open','needs_review') and t.id is distinct from p_exclude
$$;

create function prep.bin_id(p_store text, p_area text, p_item text, p_jar uuid default null) returns uuid
language plpgsql set search_path = '' as $$
declare result uuid;
begin
  insert into prep.stock (store_id,area_id,item_id,jar_id)
  values (p_store,p_area,p_item,p_jar)
  on conflict (store_id,area_id,item_id,jar_id) do nothing returning id into result;
  if result is null then
    select id into result from prep.stock
    where store_id=p_store and area_id=p_area and item_id=p_item and jar_id is not distinct from p_jar;
  end if;
  return result;
end;
$$;

create function prep.change_stock(p_operation uuid,p_actor uuid,p_stock uuid,p_delta numeric,p_input jsonb,p_reason text,p_counted_at timestamptz default null) returns void
language plpgsql set search_path = '' as $$
begin
  update prep.stock set quantity=quantity+p_delta,revision=revision+1,
    changed_at=now(), counted_at=coalesce(p_counted_at,counted_at) where id=p_stock;
  if not found then raise exception 'Stock row not found' using errcode='22023'; end if;
  insert into prep.movements(operation_id,actor_id,stock_id,amount,original_quantity,reason)
  values(p_operation,p_actor,p_stock,p_delta,p_input,p_reason);
end;
$$;

create function prep.jar_detail(p_jar uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id',j.id,'itemId',i.id,'itemName',i.name,'makerName',b.maker_name,
    'quantity',j.fill_input,'preparedOn',b.prepared_on,'useBy',b.use_by,'jarRef','H' || j.label_ref,
    'needsReview',j.needs_review)
  from prep.jars j join prep.batches b on b.id=j.batch_id join prep.items i on i.id=j.item_id where j.id=p_jar
$$;

create function prep.read_inventory() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'stores',(select jsonb_agg(jsonb_build_object('id',id,'name',name,'timezone',timezone,'today',prep.business_date(id)) order by id desc) from prep.stores),
    'areas',(select jsonb_agg(jsonb_build_object('id',id,'storeId',store_id,'name',name) order by sort_order,id) from prep.areas),
    'items',(select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'category',i.category,'unit',i.unit,
      'prep',i.is_prep,'units',(select jsonb_agg(u.unit order by u.unit) from prep.units u where u.item_id=i.id)) order by i.sort_order) from prep.items i where i.active),
    'stock',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'storeId',s.store_id,'areaId',s.area_id,
      'itemId',s.item_id,'jarId',s.jar_id,'quantity',trim_scale(s.quantity)::text,'revision',s.revision,
      'usable',trim_scale(prep.usable(s))::text,'reserved',trim_scale(prep.reserved(s.id))::text,
      'countedAt',s.counted_at,'label',prep.jar_detail(s.jar_id)) order by s.store_id,s.item_id,s.id)
      from prep.stock s), '[]'::jsonb)
  )
$$;

create function public.preptrack_command(actor_id uuid, request_id uuid, action text, payload jsonb) returns jsonb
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
    when 'read_prep' then
      return jsonb_build_object('status','committed','value',prep.read_prep(actor));
    when 'read_trips' then
      return jsonb_build_object('status','committed','value',prep.read_trips(actor));
    when 'read_alerts' then
      return jsonb_build_object('status','committed','value',prep.read_alerts(actor));
    else null;
  end case;
  if action in ('assign_prep','create_trip','cancel_trip','resolve_delivery','reconcile_count','resolve_jar','set_threshold','register_push','disable_push')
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
    else raise exception 'Unknown action' using errcode='22023';
  end case;
  if result->>'status' is null then result := jsonb_build_object('status','committed','value',result); end if;
  insert into prep.commands(id,actor_id,action,payload,response) values(request_id,actor.id,action,payload,result);
  return result;
end;
$$;

revoke execute on function public.preptrack_command(uuid,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.preptrack_command(uuid,uuid,text,jsonb) to service_role;
revoke all on all tables in schema prep from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema prep to service_role;
grant usage, select on all sequences in schema prep to service_role;
revoke all on all functions in schema prep from public, anon, authenticated;
grant execute on all functions in schema prep to service_role;
