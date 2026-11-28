create function public.activation_funnel(days integer default 28) returns jsonb
language sql stable security invoker set search_path = public as $$ select private.activation_funnel(days); $$;
revoke execute on function public.activation_funnel(integer) from public, anon;
grant execute on function public.activation_funnel(integer) to authenticated;
