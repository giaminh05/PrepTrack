begin;
insert into prep.members values ('00000000-0000-0000-0000-000000000046','Fixture','manager',array['norcross','duluth'],true);
do $$
declare
  actor uuid := '00000000-0000-0000-0000-000000000046';
  pending_job uuid;
  pending_trip uuid;
  result jsonb;
begin
  insert into prep.jobs(item_id,assigned_to,assigned_by,planned_quantity,created_at)
    values('classic-milk-tea',actor,actor,3,now()-interval '30 days') returning id into pending_job;
  insert into prep.jobs(item_id,assigned_to,assigned_by,planned_quantity,completed_at)
    select 'classic-milk-tea',actor,actor,3,now() from generate_series(1,61);
  result := public.preptrack_command(actor,null,'read_prep','{}');
  assert result #>> '{value,0,id}'=pending_job::text, 'pending work remains visible before recent completions';
  insert into prep.trips(origin_id,destination_id,courier_id,created_by,created_at,state)
    values('norcross','duluth',actor,actor,now()-interval '30 days','needs_review') returning id into pending_trip;
  insert into prep.trips(origin_id,destination_id,courier_id,created_by,state)
    select 'norcross','duluth',actor,actor,'cancelled' from generate_series(1,61);
  result := public.preptrack_command(actor,null,'read_trips','{}');
  assert result #>> '{value,0,id}'=pending_trip::text, 'unresolved delivery remains visible before recent closures';
end;
$$;
rollback;
