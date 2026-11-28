create function public.response_stats(uid uuid)
returns table (received integer, answered integer)
language sql stable security invoker set search_path = public as $$ select * from private.response_stats(uid); $$;
revoke execute on function public.response_stats(uuid) from public;
grant execute on function public.response_stats(uuid) to anon, authenticated;
