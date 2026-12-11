begin;
insert into prep.members values ('00000000-0000-0000-0000-000000000042','Fixture','manager',array['duluth'],true);
do $$
declare
  actor uuid := '00000000-0000-0000-0000-000000000042';
  stock uuid := prep.bin_id('duluth','duluth-front','whole-milk');
  report_id uuid;
  result jsonb;
begin
  insert into prep.counts(store_id,business_date,actor_id,submitted_at)
  values('duluth',current_date-40,actor,now()-interval '40 days') returning id into report_id;
  insert into prep.count_lines(count_id,stock_id,item_id,area_id,observed_at,input,state)
  values(report_id,stock,'whole-milk','duluth-front',now()-interval '40 days','{}','needs_review');
  insert into prep.counts(store_id,business_date,actor_id,submitted_at)
    select 'duluth',current_date-i,actor,now()-make_interval(days=>i) from generate_series(1,22) i;
  result:=public.preptrack_command(actor,null,'read_counts','{}');
  assert exists(select 1 from jsonb_array_elements(result->'value') x where x->>'id'=report_id::text),
    'outstanding count review remains visible after 21 newer reports';
end;
$$;
rollback;
