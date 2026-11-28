-- Get Guidance (master doc sections 13, 23, 31 phase 2): builders can offer mentoring,
-- and others can send a guidance request. A guidance request is a connection request
-- with a purpose and topic, so accepting it opens messaging like any connection.

create type public.mentoring_status as enum ('open', 'limited', 'closed');
create type public.connection_purpose as enum ('connect', 'guidance');

alter table public.profiles
  add column if not exists mentoring_status public.mentoring_status,
  add column if not exists mentoring_topics text[] not null default '{}';
create index profiles_mentoring_idx on public.profiles (mentoring_status) where mentoring_status in ('open', 'limited');
create index profiles_mentoring_topics_idx on public.profiles using gin (mentoring_topics);

alter table public.connections
  add column if not exists purpose public.connection_purpose not null default 'connect',
  add column if not exists topic text check (topic is null or char_length(topic) <= 60);

create or replace function public.accepts_guidance(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = uid and mentoring_status in ('open', 'limited') and suspended_at is null
  );
$$;

-- Same command as before (insert); altered in place rather than dropped and recreated.
alter policy "connections request as self" on public.connections
  to authenticated with check (
    requester_id = auth.uid() and status = 'pending'
    and not public.is_suspended(auth.uid()) and not public.is_suspended(recipient_id)
    and (purpose = 'connect' or public.accepts_guidance(recipient_id))
  );

-- Respect mentors' time: at most 3 guidance requests waiting per builder.
create or replace function public.guidance_request_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.purpose = 'guidance' and (
    select count(*) from public.connections
    where requester_id = new.requester_id and purpose = 'guidance' and status = 'pending'
  ) >= 3 then
    raise exception 'You already have 3 guidance requests waiting. Give mentors a little time to reply.'
      using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger guidance_request_limit before insert on public.connections
  for each row execute function public.guidance_request_limit();

-- The guard now also keeps purpose and topic fixed after a request is sent.
create or replace function public.connections_guard()
returns trigger language plpgsql as $$
declare
  me uuid := auth.uid();
begin
  if new.requester_id is distinct from old.requester_id
     or new.recipient_id is distinct from old.recipient_id
     or new.message is distinct from old.message
     or new.purpose is distinct from old.purpose
     or new.topic is distinct from old.topic
     or new.created_at is distinct from old.created_at then
    raise exception 'Only the status of a connection can change';
  end if;

  if new.status is distinct from old.status then
    if old.status = 'pending' and new.status in ('accepted', 'declined', 'blocked') then
      if me is not null and me <> old.recipient_id then
        raise exception 'Only the recipient can answer a pending request';
      end if;
    elsif old.status = 'accepted' and new.status = 'blocked' then
      null;
    elsif old.status <> 'pending' then
      raise exception 'Only pending requests can be answered';
    else
      raise exception 'A request cannot return to pending';
    end if;
  end if;

  new.blocked_by := case
    when new.status = 'blocked' and old.status <> 'blocked' then me
    else old.blocked_by
  end;
  return new;
end;
$$;
