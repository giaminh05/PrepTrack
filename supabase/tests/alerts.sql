begin;
insert into prep.members values ('00000000-0000-0000-0000-000000000014','Fixture','manager',array['norcross','duluth'],true);
do $$
declare
  actor uuid := '00000000-0000-0000-0000-000000000014';
  destination uuid := prep.bin_id('duluth','duluth-main','frozen-bananas');
  origin uuid := prep.bin_id('norcross','norcross-main','frozen-bananas');
begin
  update prep.stock set quantity=1 where id=destination;
  update prep.stock set quantity=6 where id=origin;
  perform public.preptrack_command(actor,gen_random_uuid(),'set_threshold',
    '{"itemId":"frozen-bananas","scope":"duluth","quantity":{"value":"1","unitId":"L"}}');
  perform prep.evaluate_alerts(now());
  perform prep.evaluate_alerts(now());
  assert (select count(*)=1 from prep.alerts where scope='duluth' and closed_at is null), 'one open episode';
  assert (select sum(prep.usable(s))=7 from prep.stock s where item_id='frozen-bananas'), 'combined stock stays 7';
  update prep.stock set quantity=2 where id=destination;
  perform prep.evaluate_alerts(now());
  assert (select count(*)=0 from prep.alerts where closed_at is null), 'recovery closes episode';
  update prep.stock set quantity=1 where id=destination;
  perform prep.evaluate_alerts(now());
  assert (select count(*)=2 from prep.alerts where scope='duluth'), 'new low episode after recovery';
end;
$$;
rollback;
