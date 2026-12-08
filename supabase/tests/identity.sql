begin;
insert into prep.members(id, display_name, role, stores) values
  ('00000000-0000-0000-0000-000000000001', 'Fixture staff', 'staff', array['duluth','norcross']),
  ('00000000-0000-0000-0000-000000000002', 'Fixture manager', 'manager', array['duluth','norcross']);
do $test$
declare
  staff uuid := '00000000-0000-0000-0000-000000000001';
  response jsonb;
begin
  response := public.preptrack_command(staff, null, 'read_context', '{}');
  assert response #>> '{value,actor,role}' = 'staff', 'active staff context';
  response := public.preptrack_command(staff, null, 'read_inventory', '{}');
  assert jsonb_array_length(response #> '{value,stores}') = 2, 'staff sees both stores';
  assert not has_function_privilege('authenticated','public.preptrack_command(uuid,uuid,text,jsonb)','execute'), 'authenticated users cannot bypass the gateway';
  assert not has_schema_privilege('authenticated','prep','usage'), 'operational schema is private';
  begin
    perform public.preptrack_command(staff, gen_random_uuid(), 'set_threshold', '{}');
    raise exception 'staff unexpectedly set a threshold';
  exception when insufficient_privilege then null;
  end;
  update prep.members set active=false where id=staff;
  begin
    perform public.preptrack_command(staff, null, 'read_inventory', '{}');
    raise exception 'revoked membership unexpectedly read inventory';
  exception when insufficient_privilege then null;
  end;
end;
$test$;
rollback;
