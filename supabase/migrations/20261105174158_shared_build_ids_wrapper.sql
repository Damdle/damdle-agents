alter function public.shared_build_ids() set schema private;
create function public.shared_build_ids() returns table (id uuid, updated_at timestamptz)
language sql stable security invoker set search_path = public as $$ select * from private.shared_build_ids(); $$;
grant execute on function private.shared_build_ids() to anon, authenticated;
revoke execute on function public.shared_build_ids() from public;
grant execute on function public.shared_build_ids() to anon, authenticated;
