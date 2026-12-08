begin;
insert into prep.members values ('00000000-0000-0000-0000-000000000045','Fixture','manager',array['norcross','duluth'],true);
do $$
declare
  actor uuid := '00000000-0000-0000-0000-000000000045';
  device jsonb := jsonb_build_object('endpoint','https://fcm.googleapis.com/fcm/send/test-device',
    'p256dh',repeat('A',87),'auth',repeat('B',22));
  claimed uuid;
  token uuid := gen_random_uuid();
begin
  perform public.preptrack_command(actor,gen_random_uuid(),'register_push',device);
  update prep.push_subscriptions set enrolled_at=now()-interval '1 hour' where manager_id=actor;
  insert into prep.push_deliveries(event_key,subscription_id,title,body,enrollment_at,tries,claim_token)
  select 'fixture',id,'Fixture','Fixture',enrolled_at,1,token from prep.push_subscriptions where manager_id=actor
  returning id into claimed;
  update prep.members set active=false where id=actor;
  update prep.members set active=true where id=actor;
  assert (select not enabled from prep.push_subscriptions where manager_id=actor),
    'reenabling membership does not re-enroll the old phone';
  perform public.preptrack_command(actor,gen_random_uuid(),'register_push',device);
  perform public.preptrack_finish_push(claimed,token,410);
  assert (select enabled from prep.push_subscriptions where manager_id=actor),
    'a late result for an old enrollment cannot disable the new enrollment';
end;
$$;
rollback;
