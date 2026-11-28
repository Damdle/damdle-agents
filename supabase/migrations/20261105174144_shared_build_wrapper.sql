alter function public.shared_build(uuid) set schema private;
create function public.shared_build(pid uuid) returns jsonb
language sql stable security invoker set search_path = public as $$ select private.shared_build(pid); $$;
grant execute on function private.shared_build(uuid) to anon, authenticated;
revoke execute on function public.shared_build(uuid) from public;
grant execute on function public.shared_build(uuid) to anon, authenticated;
