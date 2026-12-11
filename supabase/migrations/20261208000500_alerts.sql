create table prep.thresholds (
  item_id text not null references prep.items,
  scope text not null check (scope in ('norcross','duluth','combined')),
  amount numeric(24,9) not null check (amount>=0),
  primary key(item_id,scope)
);

create table prep.alerts (
  id uuid primary key default gen_random_uuid(),
  item_id text not null,
  scope text not null,
  quantity numeric(24,9) not null,
  threshold numeric(24,9) not null,
  opened_at timestamptz not null,
  closed_at timestamptz,
  foreign key(item_id,scope) references prep.thresholds(item_id,scope)
);

create unique index one_open_alert_per_threshold on prep.alerts(item_id,scope) where closed_at is null;

create table prep.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  manager_id uuid not null references prep.members,
  endpoint text not null unique,
  p256dh text not null,
  auth_secret text not null,
  enabled boolean not null default true,
  enrolled_at timestamptz not null default now()
);

create table prep.push_deliveries (
  id uuid primary key default gen_random_uuid(),
  event_key text not null,
  subscription_id uuid not null references prep.push_subscriptions,
  title text not null,
  body text not null,
  enrollment_at timestamptz not null,
  tries int not null default 0,
  next_attempt timestamptz not null default now(),
  completed_at timestamptz,
  claim_token uuid,
  http_status int,
  unique(event_key,subscription_id,enrollment_at)
);

create function prep.revoke_member_push() returns trigger
language plpgsql set search_path = '' as $$
begin
  update prep.push_subscriptions set enabled=false where manager_id=new.id and enabled;
  return new;
end;
$$;

create trigger preptrack_revoke_member_push after update of role,active on prep.members
for each row when (old.active and old.role='manager' and (not new.active or new.role<>'manager'))
execute function prep.revoke_member_push();

create function prep.read_alerts(actor prep.members) returns jsonb language plpgsql stable set search_path = '' as $$
begin
  if actor.role<>'manager' then raise exception 'Manager access is required' using errcode='42501'; end if;
  return jsonb_build_object(
    'rules',coalesce((select jsonb_agg(jsonb_build_object('itemId',t.item_id,'itemName',i.name,'scope',t.scope,
      'amount',trim_scale(t.amount)::text,'unit',i.unit) order by i.sort_order,t.scope)
      from prep.thresholds t join prep.items i on i.id=t.item_id),'[]'),
    'alerts',coalesce((select jsonb_agg(history) from (
      select jsonb_build_object('id',a.id,'itemName',i.name,'scope',a.scope,'quantity',trim_scale(a.quantity)::text,
        'unit',i.unit,'openedAt',a.opened_at,'closedAt',a.closed_at) as history
      from prep.alerts a join prep.items i on i.id=a.item_id order by a.opened_at desc limit 60
    ) events),'[]'),
    'issues',coalesce((select jsonb_agg(history) from (
      select jsonb_build_object('id',x.id,'storeId',x.store_id,'itemName',i.name,'kind',x.kind,'reason',x.reason,
        'actor',m.display_name,'createdAt',x.created_at,'quantity',trim_scale(x.quantity)::text,'unit',i.unit) as history
      from prep.issues x join prep.items i on i.id=x.item_id join prep.members m on m.id=x.actor_id
      order by x.created_at desc limit 60
    ) events),'[]'));
end;
$$;

create function prep.visible_low_flags() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('itemId',item_id,'scope',scope)),'[]'::jsonb)
  from prep.alerts where closed_at is null
$$;

create function prep.set_threshold(payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  item text := payload->>'itemId';
  scope text := payload->>'scope';
  amount numeric := prep.amount(item,payload->'quantity',true);
begin
  insert into prep.thresholds values(item,scope,amount)
  on conflict on constraint thresholds_pkey do update set amount=excluded.amount;
  return jsonb_build_object('itemId',item,'scope',scope);
end;
$$;

create function prep.evaluate_alerts(as_of timestamptz) returns void
language plpgsql set search_path = '' as $$
declare
  rule prep.thresholds;
  measured numeric;
  stores_seen int;
begin
  perform pg_advisory_xact_lock(4968273);
  for rule in select * from prep.thresholds loop
    select coalesce(sum(prep.usable(s,as_of)),0),count(distinct s.store_id)
    into measured,stores_seen
    from prep.stock s
    where s.item_id=rule.item_id and (rule.scope='combined' or s.store_id=rule.scope)
      and (s.revision>0 or s.quantity>0);
    if stores_seen < (case when rule.scope='combined' then 2 else 1 end) then continue; end if;
    if exists(select 1 from prep.count_lines l join prep.counts c on c.id=l.count_id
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

create function prep.updated_alert_observations() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.action in ('submit_count','reconcile_count','finish_prep','report_jar','resolve_jar','record_delivery','resolve_delivery','set_threshold') then
    perform prep.evaluate_alerts(new.saved_at);
  end if;
  return new;
end;
$$;

create trigger preptrack_evaluate_after_command
after insert on prep.commands for each row execute function prep.updated_alert_observations();

create function prep.register_push(actor prep.members,payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  subscription uuid;
  address text := payload->>'endpoint';
begin
  if coalesce(address,'') !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|[a-z0-9-]+[.]push[.]apple[.]com)/'
    or length(address)>2048
    or coalesce(payload->>'p256dh','') !~ '^[a-zA-Z0-9_-]{80,100}$'
    or coalesce(payload->>'auth','') !~ '^[a-zA-Z0-9_-]{20,28}$' then
    raise exception 'Unsupported subscription' using errcode='22023';
  end if;
  insert into prep.push_subscriptions(manager_id,endpoint,p256dh,auth_secret)
  values(actor.id,address,payload->>'p256dh',payload->>'auth')
  on conflict(endpoint) do update set manager_id=excluded.manager_id,p256dh=excluded.p256dh,
    auth_secret=excluded.auth_secret,enabled=true,
    enrolled_at=case when prep.push_subscriptions.manager_id<>excluded.manager_id or not prep.push_subscriptions.enabled
      then now() else prep.push_subscriptions.enrolled_at end
  returning id into subscription;
  return jsonb_build_object('id',subscription);
end;
$$;

create function prep.disable_push(actor prep.members,payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
begin
  update prep.push_subscriptions set enabled=false where manager_id=actor.id and endpoint=payload->>'endpoint';
  return jsonb_build_object('disabled',true);
end;
$$;

create function public.preptrack_claim_push(batch_limit integer) returns jsonb
language plpgsql set search_path = '' as $$
declare result jsonb;
begin
  perform prep.evaluate_alerts(now());
  insert into prep.push_deliveries(event_key,subscription_id,title,body,enrollment_at)
  select event.key,s.id,event.title,event.body,s.enrolled_at
  from prep.push_subscriptions s
  join prep.members m on m.id=s.manager_id and m.active and m.role='manager'
  cross join (
    select 'low:' || a.id::text as key,'Sắp hết' as title,i.name || ' · ' ||
      case a.scope when 'norcross' then 'Norcross' when 'duluth' then 'Duluth' else 'Cả hai tiệm' end as body,
      a.opened_at as event_time
    from prep.alerts a join prep.items i on i.id=a.item_id where a.closed_at is null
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
      and (d.event_key not like 'low:%' or exists(select 1 from prep.alerts a where 'low:' || a.id::text=d.event_key and a.closed_at is null))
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

create function public.preptrack_finish_push(delivery_id uuid,delivery_token uuid,status_code integer) returns void
language plpgsql set search_path = '' as $$
declare
  subscription uuid;
  enrollment timestamptz;
begin
  update prep.push_deliveries set http_status=status_code,
    completed_at=case when status_code between 200 and 299 or status_code in (404,410) or tries>=6 then now() end,
    next_attempt=now()+make_interval(mins => least(60,5*tries)),
    claim_token=null
  where id=delivery_id and claim_token=delivery_token returning subscription_id,enrollment_at into subscription,enrollment;
  if status_code in (404,410) then
    update prep.push_subscriptions set enabled=false where id=subscription and enrolled_at=enrollment;
  end if;
end;
$$;

revoke execute on function public.preptrack_claim_push(integer),public.preptrack_finish_push(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.preptrack_claim_push(integer),public.preptrack_finish_push(uuid,uuid,integer) to service_role;
revoke all on all functions in schema prep from public, anon, authenticated;
grant execute on all functions in schema prep to service_role;
grant select,insert,update,delete on prep.thresholds,prep.alerts,prep.push_subscriptions,prep.push_deliveries to service_role;
