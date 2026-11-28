alter function public.my_build_stats(integer) set schema private;
create function public.my_build_stats(days integer default 28) returns jsonb
language sql stable security invoker set search_path = public as $$ select private.my_build_stats(days); $$;
grant execute on function private.my_build_stats(integer) to authenticated;
revoke execute on function public.my_build_stats(integer) from public, anon;
grant execute on function public.my_build_stats(integer) to authenticated;
