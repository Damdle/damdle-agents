-- Weekly email digest (sent through Zoho ZeptoMail by the /api/cron/digest route).
alter table public.profiles
  add column if not exists email_digest boolean not null default true,
  add column if not exists last_digest_at timestamptz;

-- Builders who have something new and haven't had a digest in the last 6 days.
-- Server-only: callable with the service role, never from the browser.
create or replace function public.digest_batch(after_id uuid default null, batch_size integer default 100)
returns table (
  user_id uuid,
  email text,
  full_name text,
  notifications jsonb,
  notification_count bigint,
  unread_messages bigint
)
language sql stable security definer set search_path = public, auth as $$
  select p.id, u.email::text, p.full_name, n.items, n.total, coalesce(m.unread, 0)
  from public.profiles p
  join auth.users u on u.id = p.id
  left join lateral (
    select
      coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc) filter (where x.rn <= 5), '[]'::jsonb) as items,
      count(*) as total
    from (
      select nt.id, nt.kind, nt.actor_id, nt.target_type, nt.target_id, nt.count, nt.read_at, nt.created_at,
             a.full_name as actor_name, row_number() over (order by nt.created_at desc) as rn
      from public.notifications nt
      left join public.profiles a on a.id = nt.actor_id
      where nt.user_id = p.id and nt.read_at is null and nt.created_at > now() - interval '7 days'
    ) x
  ) n on true
  left join lateral (
    select count(*) as unread
    from public.messages msg
    join public.connections c on c.id = msg.connection_id
    where c.status = 'accepted' and (c.requester_id = p.id or c.recipient_id = p.id)
      and msg.sender_id <> p.id and msg.read_at is null
  ) m on true
  where p.email_digest and p.suspended_at is null and u.email is not null
    and (p.last_digest_at is null or p.last_digest_at < now() - interval '6 days')
    and (after_id is null or p.id > after_id)
    and (n.total > 0 or coalesce(m.unread, 0) > 0)
  order by p.id
  limit greatest(1, least(batch_size, 500));
$$;
revoke execute on function public.digest_batch(uuid, integer) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.digest_batch(uuid, integer) to service_role;
  end if;
end;
$$;
