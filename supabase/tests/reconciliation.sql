begin;
insert into prep.members values ('00000000-0000-0000-0000-000000000041','Fixture','manager',array['norcross','duluth'],true);
do $$
declare
  actor uuid := '00000000-0000-0000-0000-000000000041';
  raw uuid := prep.bin_id('duluth','duluth-front','whole-milk');
  draft uuid := prep.bin_id('duluth','duluth-back','classic-milk-tea');
  report_id uuid;
  line_id uuid;
  final jsonb := '{"value":"3","unitId":"L"}'::jsonb;
  local_day date := prep.business_date('duluth');
  old_bin uuid;
begin
  insert into prep.counts(store_id,business_date,actor_id) values('duluth',local_day,actor) returning id into report_id;
  insert into prep.count_lines(count_id,stock_id,item_id,area_id,observed_at,input,state)
  values(report_id,draft,'classic-milk-tea','duluth-back',now(),'{}','needs_review') returning id into line_id;
  begin
    perform public.preptrack_command(actor,gen_random_uuid(),'reconcile_count',jsonb_build_object(
      'lineId',line_id,'observedAt',now(),'basisRevision',0,'reason','fixture','finalQuantity',final));
    raise exception 'jarless prep credited without dates';
  exception when invalid_parameter_value then null; end;
  assert (select quantity=0 from prep.stock where id=draft), 'invalid prep was not credited';
  perform public.preptrack_command(actor,gen_random_uuid(),'reconcile_count',jsonb_build_object(
    'lineId',line_id,'observedAt',now(),'basisRevision',0,'reason','verified jar','finalQuantity',final,
    'preparedOn',local_day,'useBy',local_day+7));
  assert (select sum(prep.usable(s))=3 from prep.stock s where item_id='classic-milk-tea'), 'verified jar credited';
  update prep.stock set quantity=9 where id=draft;
  assert (select prep.usable(s)=0 from prep.stock s where id=draft), 'jarless prep never usable';

  insert into prep.count_lines(count_id,stock_id,item_id,area_id,observed_at,input,state)
  values(report_id,raw,'whole-milk','duluth-front',now(),'{}','needs_review') returning id into line_id;
  update prep.stock set quantity=8,revision=2 where id=raw;
  begin
    perform public.preptrack_command(actor,gen_random_uuid(),'reconcile_count',jsonb_build_object(
      'lineId',line_id,'observedAt',now(),'basisRevision',1,'reason','stale recount',
      'finalQuantity','{"value":"5","unitId":"each"}'::jsonb));
    raise exception 'stale corrected count overwrote stock';
  exception when serialization_failure then null; end;
  assert (select quantity=8 from prep.stock where id=raw), 'newer confirmed amount preserved';

  perform public.preptrack_command(actor,gen_random_uuid(),'submit_count',jsonb_build_object(
    'storeId','duluth','businessDate',local_day,'lines',jsonb_build_array(jsonb_build_object(
      'itemId','classic-milk-tea','areaId','duluth-back','state','counted','quantity',final,
      'preparedOn',local_day+5,'useBy',local_day-1))));
  select s.id into strict old_bin from prep.stock s join prep.jars j on j.id=s.jar_id where j.needs_review;
  assert (select prep.usable(s)=0 from prep.stock s where id=old_bin), 'invalid old dates are held';
  perform public.preptrack_command(actor,gen_random_uuid(),'resolve_jar',jsonb_build_object(
    'stockId',old_bin,'resolution','confirm_dates','reason','original label checked',
    'preparedOn',local_day-1,'useBy',local_day+6));
  assert (select prep.usable(s)=3 from prep.stock s where id=old_bin), 'verified original dates replace unverified input';
end;
$$;
rollback;
