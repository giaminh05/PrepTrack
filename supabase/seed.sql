-- Synthetic local accounts for the Supabase dev stack.
create extension if not exists pgcrypto with schema extensions;

insert into auth.users (
  instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,
  confirmation_token,email_change,recovery_token,email_change_token_new
)
select
  '00000000-0000-0000-0000-000000000000',account.id::uuid,
  'authenticated','authenticated',account.email,
  extensions.crypt('preptrack-local-fixture',extensions.gen_salt('bf')),now(),
  '{"provider":"email","providers":["email"]}','{}',now(),now(),'','','',''
from (values
  ('00000000-0000-0000-0000-000000000010','manager@preptrack.test'),
  ('00000000-0000-0000-0000-000000000013','norcross@preptrack.test'),
  ('00000000-0000-0000-0000-000000000014','duluth@preptrack.test')
) account(id,email)
on conflict (id) do nothing;

insert into auth.identities (provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
select id::text,id,jsonb_build_object('sub',id,'email',email,'email_verified',true), 'email',now(),now(),now()
from auth.users where id in ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000013',
  '00000000-0000-0000-0000-000000000014')
on conflict (provider_id,provider) do nothing;

insert into prep.members (id,display_name,role,stores)
values('00000000-0000-0000-0000-000000000010','Quản lý mẫu','manager',array['norcross','duluth'])
on conflict (id) do nothing;

insert into prep.store_accounts (id,store_id) values
  ('00000000-0000-0000-0000-000000000013','norcross'),
  ('00000000-0000-0000-0000-000000000014','duluth')
on conflict (id) do nothing;
