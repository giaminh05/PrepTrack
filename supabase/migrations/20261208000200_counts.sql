create table prep.counts (
  id uuid primary key default gen_random_uuid(),
  store_id text not null references prep.stores,
  business_date date not null,
  actor_id uuid not null references prep.members,
  submitted_at timestamptz not null default now()
);

create table prep.count_lines (
  id uuid primary key default gen_random_uuid(),
  count_id uuid not null references prep.counts,
  stock_id uuid references prep.stock,
  item_id text not null references prep.items,
  area_id text not null references prep.areas,
  observed_at timestamptz not null,
  input jsonb not null,
  quantity numeric(24,9),
  state text not null check (state in ('posted','uncounted','needs_review','reconciled')),
  reason text,
  resolved_at timestamptz
);

create index count_lines_report_state on prep.count_lines(count_id,state);

create function prep.read_counts(actor prep.members) returns jsonb
language sql stable set search_path = '' as $$
  with history as (
    select c.*,row_number() over(partition by c.store_id order by c.submitted_at desc,c.id) as position
    from prep.counts c where c.store_id=any(actor.stores)
  )
  select coalesce(jsonb_agg(to_jsonb(report) order by (report.review<>'[]'::jsonb) desc,report."submittedAt" desc),
    '[]'::jsonb) from (
    select c.id,c.store_id as "storeId",c.business_date as "businessDate",c.submitted_at as "submittedAt",
      m.display_name as "actorName",
      (select count(*) from prep.count_lines l where l.count_id=c.id and l.state='posted') as posted,
      (select count(*) from prep.count_lines l where l.count_id=c.id and l.state='uncounted') as uncounted,
      coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'item',i.name,'unit',i.unit,'stockId',l.stock_id,
        'quantity',trim_scale(l.quantity)::text,'reason',l.reason,'stockRevision',s.revision,
        'requiresDates',i.is_prep and s.jar_id is null))
        from prep.count_lines l join prep.items i on i.id=l.item_id left join prep.stock s on s.id=l.stock_id
        where l.count_id=c.id and l.state='needs_review'),'[]') as review
    from history c join prep.members m on m.id=c.actor_id
    where c.position<=21 or exists(select 1 from prep.count_lines l where l.count_id=c.id and l.state='needs_review')
  ) report
$$;

create function prep.count_conflict(p_stock prep.stock) returns boolean
language sql stable set search_path = '' as $$
  select prep.reserved(p_stock.id)>0 or exists(
    select 1 from prep.trips t join prep.trip_lines l on l.trip_id=t.id join prep.stock s on s.id=l.stock_id
    where t.state in ('open','needs_review') and t.destination_id=p_stock.store_id and
      l.destination_area_id=p_stock.area_id and s.item_id=p_stock.item_id
  )
$$;

create function prep.submit_count(actor prep.members, operation uuid, payload jsonb) returns jsonb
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
    axis := area || ':' || item.id || ':' || coalesce(jar_id::text,'');
    if axis=any(seen) then raise exception 'Duplicate count line' using errcode='22023'; end if;
    seen := array_append(seen,axis);

    if status='uncounted' then blanks:=blanks+1;
    else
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

create function prep.reconcile_count(actor prep.members, operation uuid, payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  line prep.count_lines;
  bin prep.stock;
  report prep.counts;
  item prep.items;
  amount numeric;
  observed timestamptz := (payload->>'observedAt')::timestamptz;
  basis bigint := (payload->>'basisRevision')::bigint;
  reason text := btrim(coalesce(payload->>'reason',''));
  made date;
  expires date;
  batch uuid;
  jar uuid;
  corrected_bin uuid;
begin
  select * into strict line from prep.count_lines where id=(payload->>'lineId')::uuid and state='needs_review';
  select * into strict report from prep.counts where id=line.count_id;
  perform prep.require_store(actor,report.store_id);
  select * into strict bin from prep.stock where id=line.stock_id;
  if length(reason) not between 1 and 300 or observed is null or basis is null or observed>now()+interval '5 minutes' then
    raise exception 'Recount evidence is required' using errcode='22023';
  end if;
  if basis<>bin.revision or observed<line.observed_at or observed<bin.changed_at or prep.count_conflict(bin) then
    raise exception 'Recount conflicts with a later observation or open delivery' using errcode='40001';
  end if;
  amount := prep.amount(line.item_id,payload->'finalQuantity',true);
  select * into strict item from prep.items where id=line.item_id;
  if item.is_prep and bin.jar_id is null and amount>0 then
    made := (payload->>'preparedOn')::date;
    expires := (payload->>'useBy')::date;
    if made is null or expires is null or not isfinite(made) or not isfinite(expires)
      or expires<made or made>prep.business_date(report.store_id) then
      raise exception 'Verified dates are required to add a prep jar' using errcode='22023';
    end if;
    if bin.quantity>0 then
      perform prep.change_stock(operation,actor.id,bin.id,-bin.quantity,null,'replaced jarless entry: ' || reason,observed);
    end if;
    insert into prep.batches(item_id,maker,maker_name,prepared_on,use_by)
    values(item.id,actor.id,'Tem cũ',made,expires) returning id into batch;
    insert into prep.jars(batch_id,item_id,fill_quantity,fill_input)
    values(batch,item.id,amount,payload->'finalQuantity') returning id into jar;
    corrected_bin := prep.bin_id(report.store_id,line.area_id,item.id,jar);
    select * into strict bin from prep.stock where id=corrected_bin;
  end if;
  perform prep.change_stock(operation,actor.id,bin.id,amount-bin.quantity,payload->'finalQuantity','count correction: ' || reason,observed);
  update prep.count_lines set state='reconciled',resolved_at=now(),stock_id=bin.id,quantity=amount where id=line.id;
  return jsonb_build_object('id',line.id);
end;
$$;

grant select,insert,update,delete on prep.counts,prep.count_lines to service_role;
revoke all on all functions in schema prep from public, anon, authenticated;
grant execute on all functions in schema prep to service_role;
