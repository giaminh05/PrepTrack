begin;
insert into prep.members values ('00000000-0000-0000-0000-000000000012','Hà mẫu','manager',array['norcross'],true);
do $$
declare
  actor uuid := '00000000-0000-0000-0000-000000000012';
  operation uuid := gen_random_uuid();
  body jsonb := '{"itemId":"classic-milk-tea","areaId":"norcross-back","preparedOn":"2026-11-25","jars":[{"quantity":{"value":"3","unitId":"L"}},{"quantity":{"value":"2","unitId":"L"}}]}';
  result jsonb;
  jar uuid;
  stock_row prep.stock;
begin
  assert prep.business_date('norcross','2026-07-09T03:59:59Z')='2026-07-08'::date, 'Norcross before midnight in EDT';
  assert prep.business_date('duluth','2026-07-09T04:00:00Z')='2026-07-09'::date, 'Duluth at midnight in EDT';
  assert prep.business_date('norcross','2026-12-09T04:59:59Z')='2026-12-08'::date, 'Norcross before midnight in EST';
  assert prep.business_date('duluth','2026-12-09T05:00:00Z')='2026-12-09'::date, 'Duluth at midnight in EST';
  result := public.preptrack_command(actor,operation,'finish_prep',body);
  assert result #>> '{value,jars,0,useBy}' = '2026-12-02', 'date plus seven';
  assert result #>> '{value,jars,1,useBy}' = '2026-12-02', 'same batch date';
  assert public.preptrack_command(actor,operation,'finish_prep',body)=result, 'repeat completion returns original result';
  jar := (result #>> '{value,jars,1,id}')::uuid;
  select * into stock_row from prep.stock where jar_id=jar;
  assert prep.usable(stock_row,'2026-12-03T04:59:59Z')=2, 'usable to end of Georgia expiry date';
  assert prep.usable(stock_row,'2026-12-03T05:00:00Z')=0, 'expires at midnight local';
  operation := gen_random_uuid();
  body := jsonb_build_object('stockId',stock_row.id,'disposition','expired_disposed','reason','Hết hạn','quantity','{"value":"2","unitId":"L"}'::jsonb);
  result := public.preptrack_command(actor,operation,'report_jar',body);
  assert public.preptrack_command(actor,operation,'report_jar',body)=result, 'retry safe disposal';
  assert (select count(*)=1 from prep.movements where operation_id=operation), 'one disposal movement';
  assert (select quantity=0 from prep.stock where id=stock_row.id), 'removed physical amount';
end;
$$;
rollback;
