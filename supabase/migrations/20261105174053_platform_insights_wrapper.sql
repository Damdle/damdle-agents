alter function public.platform_insights(integer) set schema private;
create function public.platform_insights(days integer default 28) returns jsonb
language sql stable security invoker set search_path = public as $$ select private.platform_insights(days); $$;
grant execute on function private.platform_insights(integer) to authenticated;
revoke execute on function public.platform_insights(integer) from public, anon;
grant execute on function public.platform_insights(integer) to authenticated;
