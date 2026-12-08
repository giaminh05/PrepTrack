-- Synthetic local accounts for the Supabase dev stack.
create extension if not exists pgcrypto with schema extensions;

insert into auth.users (
  instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,
  confirmation_token,email_change,recovery_token,email_change_token_new
)
values (
  '00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000010',
  'authenticated','authenticated','manager@preptrack.test',
  extensions.crypt('preptrack-local-fixture',extensions.gen_salt('bf')),now(),
  '{"provider":"email","providers":["email"]}','{}',now(),now(),'','','',''
) on conflict (id) do nothing;

insert into auth.identities (provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
values ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000010',
  '{"sub":"00000000-0000-0000-0000-000000000010","email":"manager@preptrack.test","email_verified":true}',
  'email',now(),now(),now())
on conflict (provider_id,provider) do nothing;

insert into prep.members (id,display_name,role,stores)
values('00000000-0000-0000-0000-000000000010','Quản lý mẫu','manager',array['norcross','duluth'])
on conflict (id) do nothing;
