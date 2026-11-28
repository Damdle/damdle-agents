-- How often someone answers requests sent to them. Counts only, over the last 90 days.
create function private.response_stats(uid uuid)
returns table (received integer, answered integer)
language sql stable security definer set search_path = public as $$
  select count(*)::integer,
         (count(*) filter (where status <> 'pending' and decline_reason is distinct from 'expired'))::integer
  from public.connections
  where recipient_id = uid
    and created_at > now() - interval '90 days'
    and created_at < now() - interval '2 days'
    and exists (select 1 from public.profiles p where p.id = uid and p.is_discoverable);
$$;
revoke execute on function private.response_stats(uuid) from public;
grant execute on function private.response_stats(uuid) to anon, authenticated;
