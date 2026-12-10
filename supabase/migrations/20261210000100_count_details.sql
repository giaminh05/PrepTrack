create or replace function prep.read_counts(actor prep.members) returns jsonb
language sql stable set search_path = '' as $$
  with history as (
    select c.*,row_number() over(partition by c.store_id order by c.submitted_at desc,c.id) as position
    from prep.counts c where c.store_id=any(actor.stores)
  )
  select coalesce(jsonb_agg(to_jsonb(report) order by (report.review<>'[]'::jsonb) desc,report."submittedAt" desc),
    '[]'::jsonb) from (
    select c.id,c.store_id as "storeId",c.business_date as "businessDate",c.submitted_at as "submittedAt",
      m.display_name as "actorName",
      tally.posted,tally.counted,tally.total-tally.counted as uncounted,
      coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'item',i.name,'unit',i.unit,'stockId',l.stock_id,
        'quantity',trim_scale(l.quantity)::text,'reason',l.reason,'stockRevision',s.revision,
        'requiresDates',i.is_prep and s.jar_id is null))
        from prep.count_lines l join prep.items i on i.id=l.item_id left join prep.stock s on s.id=l.stock_id
        where l.count_id=c.id and l.state='needs_review'),'[]') as review
    from history c join prep.members m on m.id=c.actor_id
    cross join lateral (
      select count(*) as total,count(*) filter (where l.state='posted') as posted,
        count(*) filter (where l.state<>'uncounted' and l.input#>>'{quantity,value}' is not null) as counted
      from prep.count_lines l where l.count_id=c.id
    ) tally
    where c.position<=21 or exists(select 1 from prep.count_lines l where l.count_id=c.id and l.state='needs_review')
  ) report
$$;

create function prep.read_count(actor prep.members,p_count uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  perform prep.require_store(actor,(select c.store_id from prep.counts c where c.id=p_count));
  -- Read the observations as sent. A later recount may change quantity and stock_id.
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',l.id,'item',i.name,'area',a.name,'jarRef','H' || j.label_ref,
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

revoke execute on function prep.read_count(prep.members,uuid) from public, anon, authenticated;
grant execute on function prep.read_count(prep.members,uuid) to service_role;

create or replace function prep.submit_count(actor prep.members, operation uuid, payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
<<counting>>
declare
  store_id text := payload->>'storeId';
  day date := (payload->>'businessDate')::date;
  count_id uuid;
  line jsonb;
  item prep.items;
  bin prep.stock;
  candidate uuid;
  jar_id uuid;
  batch_id uuid;
  area text;
  observed timestamptz;
  amount numeric;
  status text;
  reason text;
  seen text[] := array[]::text[];
  axis text;
  conflicts integer := 0;
  posted integer := 0;
  blanks integer := 0;
  original_prepared date;
  original_expiry date;
  unknown_dates boolean;
begin
  perform prep.require_store(actor,store_id);
  if day is null or day>prep.business_date(store_id) or jsonb_typeof(payload->'lines') is distinct from 'array'
      or not jsonb_array_length(payload->'lines') between 1 and 500 then
    raise exception 'Invalid inventory count' using errcode='22023';
  end if;
  insert into prep.counts(store_id,business_date,actor_id) values(store_id,day,actor.id) returning id into count_id;
  for line in select value from jsonb_array_elements(payload->'lines') loop
    select * into strict item from prep.items where id=line->>'itemId' and active;
    area := line->>'areaId';
    if not exists(select 1 from prep.areas a where a.id=area and a.store_id=counting.store_id) then
      raise exception 'Area must be in the selected store' using errcode='22023';
    end if;
    observed := coalesce((line->>'observedAt')::timestamptz,now());
    if observed>now()+interval '5 minutes' then raise exception 'Count time is in the future' using errcode='22023'; end if;
    jar_id := (line->>'jarId')::uuid;
    status := line->>'state';
    reason := null;
    amount := null;
    bin := null;
    if status is null or status not in ('counted','uncounted','needs_review') then
      raise exception 'Invalid count status' using errcode='22023';
    end if;
    if line->'quantity' is not null and status<>'uncounted' then amount := prep.amount(item.id,line->'quantity',true); end if;
    if status='counted' and amount is null then raise exception 'Counted line requires quantity' using errcode='22023'; end if;

    if line->>'stockId' is not null then
      select * into strict bin from prep.stock where id=(line->>'stockId')::uuid;
      if bin.store_id<>store_id or bin.area_id<>area or bin.item_id<>item.id or bin.jar_id is distinct from jar_id then
        raise exception 'Count line no longer matches the stock location' using errcode='22023';
      end if;
    elsif jar_id is not null then
      raise exception 'An existing jar requires its stock record' using errcode='22023';
    end if;

    if status<>'uncounted' and item.is_prep and jar_id is null and amount>0 then
      original_prepared := nullif(line->>'preparedOn','')::date;
      original_expiry := nullif(line->>'useBy','')::date;
      unknown_dates := status='needs_review' or original_prepared is null or original_expiry is null
        or not isfinite(original_prepared) or not isfinite(original_expiry) or original_prepared>day or original_expiry<original_prepared;
      insert into prep.batches(item_id,maker,maker_name,prepared_on,use_by)
      values(item.id,actor.id,coalesce(nullif(left(line->>'makerName',80),''),'Tem cũ'),
        case when not unknown_dates then original_prepared end,case when not unknown_dates then original_expiry end)
        returning id into batch_id;
      insert into prep.jars(batch_id,item_id,fill_quantity,fill_input,needs_review)
      values(batch_id,item.id,amount,line->'quantity',unknown_dates) returning id into jar_id;
      if unknown_dates then
        insert into prep.issues(store_id,item_id,jar_id,actor_id,kind,quantity,reason)
        values(store_id,item.id,jar_id,actor.id,'needs_review',amount,'Cần đối chiếu ngày trên tem');
        reason := 'Cần đối chiếu tem cũ';
        status := 'needs_review';
      end if;
    end if;
    if status='uncounted' then blanks:=blanks+1;
    else
      -- Blank jar rows describe omissions and do not write to stock.
      axis := area || ':' || item.id || ':' || coalesce(jar_id::text,'');
      if axis=any(seen) then raise exception 'Duplicate count line' using errcode='22023'; end if;
      seen := array_append(seen,axis);
      if bin.id is null or jar_id is distinct from bin.jar_id then
        candidate := prep.bin_id(store_id,area,item.id,jar_id);
        select * into strict bin from prep.stock where id=candidate;
      end if;
      if bin.revision<>coalesce((line->>'basisRevision')::bigint,0) or prep.count_conflict(bin) then
        status := 'needs_review';
        reason := 'Tồn thay đổi trong lúc kiểm kê hoặc đang có chuyến giao';
      elsif status='counted' or (item.is_prep and line->>'stockId' is null and jar_id is not null and amount is not null) then
        perform prep.change_stock(operation,actor.id,bin.id,amount-bin.quantity,line->'quantity','count',observed);
        if status='counted' then status:='posted'; posted:=posted+1; end if;
      end if;
      if status='needs_review' then conflicts:=conflicts+1; end if;
    end if;
    insert into prep.count_lines(count_id,stock_id,item_id,area_id,observed_at,input,quantity,state,reason)
    values(count_id,bin.id,item.id,area,observed,line,amount,status,coalesce(reason,case when status='needs_review' then 'Cần kiểm tra số lượng' end));
  end loop;
  return jsonb_build_object('status',case when conflicts>0 then 'needs_review' else 'committed' end,
    'value',jsonb_build_object('id',count_id,'posted',posted,'uncounted',blanks,'review',conflicts));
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
