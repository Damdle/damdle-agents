alter function public.set_profile_suspension(uuid, boolean, text) set schema private;
create function public.set_profile_suspension(profile_id uuid, suspend boolean, note text default null) returns void
language sql volatile security invoker set search_path = public as $$ select private.set_profile_suspension(profile_id, suspend, note); $$;
grant execute on function private.set_profile_suspension(uuid, boolean, text) to authenticated;
revoke execute on function public.set_profile_suspension(uuid, boolean, text) from public, anon;
grant execute on function public.set_profile_suspension(uuid, boolean, text) to authenticated;
