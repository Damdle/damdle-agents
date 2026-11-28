-- Supabase's own helper that switches row level security on for new tables. It runs as an event
-- trigger and shouldn't be callable through the API. Not present in local test databases.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;
