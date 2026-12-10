begin;
insert into prep.members values ('00000000-0000-0000-0000-000000000011','Fixture','manager',array['duluth'],true);
do $$
declare
  actor uuid := '00000000-0000-0000-0000-000000000011';
  milk uuid := prep.bin_id('duluth','duluth-front','whole-milk');
  other uuid := prep.bin_id('duluth','duluth-front','eggs');
  result jsonb;
begin
  update prep.stock set quantity=4,revision=2 where id=milk;
  update prep.stock set quantity=9 where id=other;
  assert prep.amount('classic-milk-tea','{"value":"8","unitId":"qt"}') + 10 = 17.570823568, 'exact conversion';
  result := public.preptrack_command(actor,gen_random_uuid(),'submit_count', jsonb_build_object(
    'storeId','duluth','businessDate',prep.business_date('duluth'),'lines',jsonb_build_array(
      jsonb_build_object('stockId',milk,'areaId','duluth-front','itemId','whole-milk','state','counted','basisRevision',0,'observedAt',now(),'quantity','{"value":"1","unitId":"each"}'::jsonb),
      jsonb_build_object('stockId',other,'areaId','duluth-front','itemId','eggs','state','uncounted','basisRevision',0,'observedAt',now()))));
  assert result->>'status' = 'needs_review', 'stale count goes to review';
  assert (select quantity=4 from prep.stock where id=milk), 'stale observation cannot replace newer stock';
  assert (select quantity=9 from prep.stock where id=other), 'blank does not clear stock';
  result := public.preptrack_command(actor,gen_random_uuid(),'submit_count', jsonb_build_object(
    'storeId','duluth','businessDate',prep.business_date('duluth'),'lines',jsonb_build_array(
      jsonb_build_object('stockId',other,'areaId','duluth-front','itemId','eggs','state','counted','basisRevision',0,'observedAt',now(),'quantity','{"value":"0","unitId":"each"}'::jsonb))));
  assert result->>'status' = 'committed', 'explicit zero commits';
  assert (select quantity=0 and counted_at is not null from prep.stock where id=other), 'counted zero persisted';
end;
$$;
rollback;
