-- Messaging: one conversation per accepted connection.
-- Either participant can block an accepted connection, which ends messaging.

-- ---------- blocking accepted connections ----------
alter table public.connections add column if not exists blocked_by uuid references public.profiles (id) on delete set null;

create policy "connections block as requester" on public.connections
  for update to authenticated using (requester_id = auth.uid()) with check (requester_id = auth.uid());

-- Replaces the guard from the discovery migration with the full set of allowed transitions:
--   pending  -> accepted | declined | blocked   (recipient only)
--   accepted -> blocked                         (either participant)
create or replace function public.connections_guard()
returns trigger language plpgsql as $$
declare
  me uuid := auth.uid();
begin
  if new.requester_id is distinct from old.requester_id
     or new.recipient_id is distinct from old.recipient_id
     or new.message is distinct from old.message
     or new.created_at is distinct from old.created_at then
    raise exception 'Only the status of a connection can change';
  end if;

  if new.status is distinct from old.status then
    if old.status = 'pending' and new.status in ('accepted', 'declined', 'blocked') then
      if me is not null and me <> old.recipient_id then
        raise exception 'Only the recipient can answer a pending request';
      end if;
    elsif old.status = 'accepted' and new.status = 'blocked' then
      null; -- either participant (enforced by RLS)
    elsif old.status <> 'pending' then
      raise exception 'Only pending requests can be answered';
    else
      raise exception 'A request cannot return to pending';
    end if;
  end if;

  -- blocked_by is set by the database, never by the client.
  new.blocked_by := case
    when new.status = 'blocked' and old.status <> 'blocked' then me
    else old.blocked_by
  end;
  return new;
end;
$$;

-- ---------- messages ----------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.connections (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index messages_connection_idx on public.messages (connection_id, created_at desc);
create index messages_unread_idx on public.messages (connection_id) where read_at is null;

alter table public.messages enable row level security;

create or replace function public.is_connection_participant(cid uuid, require_accepted boolean)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.connections c
    where c.id = cid
      and (c.requester_id = auth.uid() or c.recipient_id = auth.uid())
      and (not require_accepted or c.status = 'accepted')
  );
$$;

create policy "messages readable by participants" on public.messages
  for select to authenticated using (public.is_connection_participant(connection_id, false));
create policy "messages sent by participants of accepted connections" on public.messages
  for insert to authenticated with check (
    sender_id = auth.uid() and public.is_connection_participant(connection_id, true)
  );
create policy "messages marked read by the other participant" on public.messages
  for update to authenticated using (
    sender_id <> auth.uid() and public.is_connection_participant(connection_id, false)
  ) with check (sender_id <> auth.uid());

-- Only read_at can change, and only from unread to read.
create or replace function public.messages_guard()
returns trigger language plpgsql as $$
begin
  if new.body is distinct from old.body
     or new.sender_id is distinct from old.sender_id
     or new.connection_id is distinct from old.connection_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Messages cannot be edited';
  end if;
  if old.read_at is not null and new.read_at is distinct from old.read_at then
    raise exception 'A read message stays read';
  end if;
  return new;
end;
$$;
create trigger messages_guard before update on public.messages
  for each row execute function public.messages_guard();

-- Anti-spam: at most 20 messages per sender per minute.
create or replace function public.messages_rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (
    select count(*) from public.messages
    where sender_id = new.sender_id and created_at > now() - interval '1 minute'
  ) >= 20 then
    raise exception 'You are sending messages too quickly. Please wait a moment.' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger messages_rate_limit before insert on public.messages
  for each row execute function public.messages_rate_limit();

-- ---------- conversation list ----------
-- Runs as the caller, so row level security still applies.
create or replace function public.conversation_summaries()
returns table (
  connection_id uuid,
  other_id uuid,
  status public.connection_status,
  last_body text,
  last_sender_id uuid,
  last_at timestamptz,
  unread bigint
)
language sql stable security invoker set search_path = public as $$
  select
    c.id,
    case when c.requester_id = auth.uid() then c.recipient_id else c.requester_id end,
    c.status,
    m.body,
    m.sender_id,
    coalesce(m.created_at, c.updated_at),
    (select count(*) from public.messages u
      where u.connection_id = c.id and u.sender_id <> auth.uid() and u.read_at is null)
  from public.connections c
  left join lateral (
    select body, sender_id, created_at from public.messages
    where connection_id = c.id order by created_at desc limit 1
  ) m on true
  where c.status = 'accepted' and (c.requester_id = auth.uid() or c.recipient_id = auth.uid())
  order by coalesce(m.created_at, c.updated_at) desc;
$$;

-- ---------- realtime ----------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;
