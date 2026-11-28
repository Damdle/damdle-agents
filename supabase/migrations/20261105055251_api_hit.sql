-- Partner integrations (master doc section 31 phase 4), part 5: count a call and say whether it is within the limit. Server-only.

create or replace function public.api_hit(p_key uuid, p_max integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  insert into public.api_hits (key_id, minute, hits)
  values (p_key, date_trunc('minute', now()), 1)
  on conflict (key_id, minute) do update set hits = public.api_hits.hits + 1
  returning hits into n;
  return n <= greatest(p_max, 1);
end;
$$;
revoke execute on function public.api_hit(uuid, integer) from public, anon, authenticated;
grant execute on function public.api_hit(uuid, integer) to service_role;
