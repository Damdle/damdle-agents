alter function public.accept_project_invite(uuid) set schema private;
create function public.accept_project_invite(pid uuid) returns void
language sql volatile security invoker set search_path = public as $$ select private.accept_project_invite(pid); $$;
grant execute on function private.accept_project_invite(uuid) to authenticated;
revoke execute on function public.accept_project_invite(uuid) from public, anon;
grant execute on function public.accept_project_invite(uuid) to authenticated;
