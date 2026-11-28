-- True when this attempt is within the limit for the window (and counts it); false once the limit is used up.
create function public.claim_auth_attempt(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  current_attempts integer;
begin
  insert into public.auth_attempts as a (key, window_start, attempts)
  values (p_key, now(), 1)
  on conflict (key) do update
    set attempts = case when a.window_start < now() - make_interval(secs => greatest(p_window_seconds, 1)) then 1 else a.attempts + 1 end,
        window_start = case when a.window_start < now() - make_interval(secs => greatest(p_window_seconds, 1)) then now() else a.window_start end
  returning attempts into current_attempts;
  return current_attempts <= greatest(p_limit, 1);
end;
$$;
revoke execute on function public.claim_auth_attempt(text, integer, integer) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.claim_auth_attempt(text, integer, integer) to service_role;
  end if;
end;
$$;
