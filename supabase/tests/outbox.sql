begin;
insert into prep.members values ('00000000-0000-0000-0000-000000000031','Fixture','manager',array['norcross','duluth'],true);
do $$
declare
  actor uuid := '00000000-0000-0000-0000-000000000031';
  bin uuid := prep.bin_id('duluth','duluth-front','frozen-bananas-bag');
  pending jsonb;
  delivery uuid;
  first_claim uuid;
begin
  perform public.preptrack_command(actor,gen_random_uuid(),'register_push',jsonb_build_object(
    'endpoint','https://fcm.googleapis.com/fcm/send/local-fixture','p256dh',repeat('A',87),'auth',repeat('B',22)));
  update prep.stock set quantity=1 where id=bin;
  perform public.preptrack_command(actor,gen_random_uuid(),'set_threshold',
    '{"itemId":"frozen-bananas-bag","scope":"duluth","quantity":{"value":"1","unitId":"bag"}}');
  pending := public.preptrack_claim_push(10);
  assert jsonb_array_length(pending)=1, 'target opted-in manager once';
  assert pending #>> '{0,recipient}'=actor::text, 'push carries its intended manager identity';
  delivery := (pending #>> '{0,id}')::uuid;
  first_claim := (pending #>> '{0,token}')::uuid;
  perform public.preptrack_finish_push(delivery,first_claim,503);
  assert (select completed_at is null and tries=1 from prep.push_deliveries where id=delivery), 'transient delivery failure remains eligible';
  update prep.push_deliveries set next_attempt=now() where id=delivery;
  pending := public.preptrack_claim_push(10);
  assert (pending #>> '{0,id}')::uuid=delivery, 'retry reuses delivery identity';
  assert (pending #>> '{0,token}')::uuid<>first_claim, 'a late prior response cannot close the new attempt';
  perform public.preptrack_finish_push(delivery,first_claim,200);
  assert (select completed_at is null from prep.push_deliveries where id=delivery), 'ignored late result';
  perform public.preptrack_finish_push(delivery,(pending #>> '{0,token}')::uuid,410);
  assert (select not enabled from prep.push_subscriptions where manager_id=actor), 'gone endpoint retired';
end;
$$;
rollback;
