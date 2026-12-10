-- Keep the old catalog and locations for the movement ledger and submitted reports.
alter table prep.areas add column active boolean not null default true;
update prep.areas set active=false where id in ('norcross-main','duluth-main');

alter table prep.items add column product_id text references prep.items(id);

-- Package variants have independent balances. A case has no known bag multiplier.
with packages as (
  select i.id,i.name,i.category,i.sort_order,p.unit
  from prep.items i cross join (values ('bag'),('case')) p(unit)
  where i.id in ('frozen-mango','frozen-strawberries','frozen-dragon-fruit','frozen-pineapple','frozen-grapes','frozen-bananas')
  union all
  select i.id,i.name,i.category,i.sort_order,p.unit
  from prep.items i join (values ('frozen-passion-fruit','bottle'),('frozen-kumquat','bottle'),('frozen-durian','box'))
    p(item_id,unit) on i.id=p.item_id
)
insert into prep.items(id,name,category,unit,is_prep,sort_order,product_id)
select id || '-' || unit,name,category,unit,false,sort_order,id from packages;

insert into prep.units(item_id,unit,multiplier)
select id,unit,1 from prep.items where product_id is not null;

update prep.items i set active=false
where exists(select 1 from prep.items p where p.product_id=i.id);

create or replace function prep.inventory_view(target_store text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'stores',(select jsonb_agg(jsonb_build_object('id',id,'name',name,'timezone',timezone,'today',prep.business_date(id)) order by id desc) from prep.stores
      where target_store is null or id=target_store),
    'areas',(select jsonb_agg(jsonb_build_object('id',id,'storeId',store_id,'name',name) order by sort_order,id) from prep.areas
      where active and (target_store is null or store_id=target_store)),
    'items',(select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'category',i.category,'unit',i.unit,
      'prep',i.is_prep,'productId',i.product_id,'units',(select jsonb_agg(u.unit order by u.unit) from prep.units u where u.item_id=i.id)) order by i.sort_order,i.unit) from prep.items i where i.active),
    'stock',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'storeId',s.store_id,'areaId',s.area_id,
      'itemId',s.item_id,'jarId',s.jar_id,'quantity',trim_scale(s.quantity)::text,'revision',s.revision,
      'usable',trim_scale(prep.usable(s))::text,'reserved',trim_scale(prep.reserved(s.id))::text,
      'countedAt',s.counted_at,'label',prep.jar_detail(s.jar_id)) order by s.store_id,s.item_id,s.id)
      from prep.stock s join prep.areas a on a.id=s.area_id and a.active
      join prep.items i on i.id=s.item_id and i.active
      where target_store is null or s.store_id=target_store), '[]'::jsonb)
  )
$$;

-- Retain prior alert episodes while excluding observations from retired locations and items.
create view prep.current_open_alerts with (security_invoker=true) as
select alert.*
from prep.alerts alert join prep.items i on i.id=alert.item_id and i.active
where alert.closed_at is null and (
  select count(distinct s.store_id)
  from prep.stock s join prep.areas a on a.id=s.area_id and a.active
  where s.item_id=alert.item_id and (alert.scope='combined' or s.store_id=alert.scope)
    and (s.revision>0 or s.quantity>0)
) = case when alert.scope='combined' then 2 else 1 end;

create or replace function prep.low_flags_view(target_store text) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('itemId',item_id,'scope',scope)),'[]'::jsonb)
  from prep.current_open_alerts where target_store is null or scope=target_store
$$;

create or replace function prep.read_alerts(actor prep.members) returns jsonb language plpgsql stable set search_path = '' as $$
begin
  if actor.role<>'manager' then raise exception 'Manager access is required' using errcode='42501'; end if;
  return jsonb_build_object(
    'rules',coalesce((select jsonb_agg(jsonb_build_object('itemId',t.item_id,'itemName',i.name,'scope',t.scope,
      'amount',trim_scale(t.amount)::text,'unit',i.unit) order by i.sort_order,t.scope)
      from prep.thresholds t join prep.items i on i.id=t.item_id and i.active),'[]'),
    'alerts',coalesce((select jsonb_agg(history) from (
      select jsonb_build_object('id',a.id,'itemName',i.name,'scope',a.scope,'quantity',trim_scale(a.quantity)::text,
        'unit',i.unit,'openedAt',a.opened_at,'closedAt',a.closed_at) as history
      from prep.alerts a join prep.items i on i.id=a.item_id
      where a.closed_at is not null or exists(select 1 from prep.current_open_alerts current_alert where current_alert.id=a.id)
      order by a.opened_at desc limit 60
    ) events),'[]'),
    'issues',coalesce((select jsonb_agg(history) from (
      select jsonb_build_object('id',x.id,'storeId',x.store_id,'itemName',i.name,'kind',x.kind,'reason',x.reason,
        'actor',m.display_name,'createdAt',x.created_at,'quantity',trim_scale(x.quantity)::text,'unit',i.unit) as history
      from prep.issues x join prep.items i on i.id=x.item_id join prep.members m on m.id=x.actor_id
      order by x.created_at desc limit 60
    ) events),'[]'));
end;
$$;

create or replace function prep.evaluate_alerts(as_of timestamptz) returns void
language plpgsql set search_path = '' as $$
declare
  rule prep.thresholds;
  measured numeric;
  stores_seen int;
begin
  perform pg_advisory_xact_lock(4968273);
  for rule in select t.* from prep.thresholds t join prep.items i on i.id=t.item_id and i.active loop
    select coalesce(sum(prep.usable(s,as_of)),0),count(distinct s.store_id)
    into measured,stores_seen
    from prep.stock s join prep.areas a on a.id=s.area_id and a.active
    where s.item_id=rule.item_id and (rule.scope='combined' or s.store_id=rule.scope)
      and (s.revision>0 or s.quantity>0);
    if stores_seen < (case when rule.scope='combined' then 2 else 1 end) then continue; end if;
    if exists(select 1 from prep.count_lines l join prep.counts c on c.id=l.count_id
      join prep.areas a on a.id=l.area_id and a.active
      where l.item_id=rule.item_id and l.state='needs_review' and (rule.scope='combined' or c.store_id=rule.scope)) then
      continue;
    end if;
    if measured<=rule.amount then
      insert into prep.alerts(item_id,scope,quantity,threshold,opened_at)
      values(rule.item_id,rule.scope,measured,rule.amount,as_of)
      on conflict (item_id,scope) where closed_at is null do nothing;
    else
      update prep.alerts a set closed_at=as_of where a.item_id=rule.item_id and a.scope=rule.scope and a.closed_at is null;
    end if;
  end loop;
end;
$$;

create or replace function public.preptrack_claim_push(batch_limit integer) returns jsonb
language plpgsql set search_path = '' as $$
declare result jsonb;
begin
  perform prep.evaluate_alerts(now());
  insert into prep.push_deliveries(event_key,subscription_id,title,body,enrollment_at)
  select event.key,s.id,event.title,event.body,s.enrolled_at
  from prep.push_subscriptions s
  join prep.members m on m.id=s.manager_id and m.active and m.role='manager'
  cross join (
    select 'low:' || a.id::text as key,'Sắp hết' as title,i.name || case when i.product_id is not null then ' (' || i.unit || ')' else '' end || ' · ' ||
      case a.scope when 'norcross' then 'Norcross' when 'duluth' then 'Duluth' else 'Cả hai tiệm' end as body,
      a.opened_at as event_time
    from prep.current_open_alerts a join prep.items i on i.id=a.item_id
    union all
    select 'jar:' || x.id::text,case x.kind when 'expired_disposed' then 'Hũ đã bỏ' else 'Hũ cần kiểm tra' end,
      i.name || ' · ' || st.name, x.created_at
    from prep.issues x join prep.items i on i.id=x.item_id join prep.stores st on st.id=x.store_id
    where x.kind in ('expired_disposed','needs_review')
  ) event
  where s.enabled and event.event_time>=s.enrolled_at and event.event_time>now()-interval '1 day'
  on conflict(event_key,subscription_id,enrollment_at) do nothing;

  with ready as (
    select d.id from prep.push_deliveries d join prep.push_subscriptions s on s.id=d.subscription_id
    join prep.members m on m.id=s.manager_id
    where d.completed_at is null and d.tries<6 and d.next_attempt<=now() and s.enabled and m.active and m.role='manager'
      and (d.event_key not like 'low:%' or exists(select 1 from prep.current_open_alerts a where 'low:' || a.id::text=d.event_key))
      and d.enrollment_at=s.enrolled_at
    order by d.next_attempt limit least(25,greatest(1,coalesce(batch_limit,1))) for update of d skip locked
  ), claimed as (
    update prep.push_deliveries d set tries=d.tries+1,next_attempt=now()+interval '5 minutes',claim_token=gen_random_uuid()
    from ready where d.id=ready.id returning d.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'token',d.claim_token,'tag',d.event_key,
    'title',d.title,'body',d.body,'recipient',s.manager_id,'endpoint',s.endpoint,'p256dh',s.p256dh,'auth',s.auth_secret)),'[]'::jsonb) into result
  from claimed d join prep.push_subscriptions s on s.id=d.subscription_id;
  return result;
end;
$$;

create or replace function prep.read_count(actor prep.members,p_count uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  perform prep.require_store(actor,(select c.store_id from prep.counts c where c.id=p_count));
  -- Read the observations as sent. A later recount may change quantity and stock_id.
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',l.id,'item',i.name,'area',a.name,'jarRef','H' || j.label_ref,
      'unit',case when i.product_id is not null then i.unit end,
      'quantity',case when l.state<>'uncounted' and l.input#>>'{quantity,value}' is not null
        then l.input->'quantity' end,
      'preparedOn',nullif(l.input->>'preparedOn',''),'useBy',nullif(l.input->>'useBy','')
    ) order by i.sort_order,a.sort_order,j.label_ref,l.observed_at,l.id),'[]'::jsonb)
    from prep.count_lines l join prep.items i on i.id=l.item_id join prep.areas a on a.id=l.area_id
    left join prep.stock s on s.id=l.stock_id
    left join prep.jars j on j.id=coalesce((l.input->>'jarId')::uuid,
      case when l.state<>'reconciled' then s.jar_id end)
    where l.count_id=p_count
  );
end;
$$;

create function prep.validate_active_catalog(action text, payload jsonb) returns void
language plpgsql stable set search_path = '' as $$
declare
  retired boolean := false;
begin
  case action
    when 'submit_count' then
      if jsonb_typeof(payload->'lines')='array' then
        retired := exists(select 1 from jsonb_array_elements(payload->'lines') line
          join prep.areas a on a.id=line->>'areaId' where not a.active);
      end if;
    when 'finish_prep' then
      retired := exists(select 1 from prep.areas a where a.id=payload->>'areaId' and not a.active);
    when 'create_trip' then
      if jsonb_typeof(payload->'lines')='array' then
        retired := exists(select 1 from jsonb_array_elements(payload->'lines') line
          left join prep.stock s on s.id=(line->>'stockId')::uuid
          left join prep.items i on i.id=s.item_id
          left join prep.areas src on src.id=s.area_id
          left join prep.areas dst on dst.id=line->>'destinationAreaId'
          where not (i.active and src.active and dst.active));
      end if;
    when 'set_threshold' then
      retired := exists(select 1 from prep.items i where i.id=payload->>'itemId' and not i.active);
    else null;
  end case;
  if retired then
    raise exception 'Choose a current inventory item and storage location' using errcode='22023';
  end if;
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
    else raise exception 'Unknown action' using errcode='22023';
  end case;
  if result->>'status' is null then result := jsonb_build_object('status','committed','value',result); end if;
  insert into prep.commands(id,actor_id,action,payload,response) values(request_id,actor.id,action,payload,result);
  return result;
end;
$$;

revoke all on prep.current_open_alerts from public, anon, authenticated;
grant select on prep.current_open_alerts to service_role;
revoke execute on function prep.validate_active_catalog(text,jsonb) from public, anon, authenticated;
grant execute on function prep.validate_active_catalog(text,jsonb) to service_role;
