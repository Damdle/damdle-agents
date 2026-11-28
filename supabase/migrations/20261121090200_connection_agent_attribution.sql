-- Agent-sent requests and answers are labelled as such, so the other person always knows an agent acted for its owner.
-- The label lives on the connection; it is set when the request is made or answered and cannot be edited afterwards.
alter table public.connections
  add column requested_via_agent uuid references public.agents (id) on delete set null,
  add column responded_via_agent uuid references public.agents (id) on delete set null;
create index connections_requested_via_idx on public.connections (requested_via_agent) where requested_via_agent is not null;
create index connections_responded_via_idx on public.connections (responded_via_agent) where responded_via_agent is not null;

create or replace function public.connections_guard()
returns trigger language plpgsql set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if new.requester_id is distinct from old.requester_id
     or new.recipient_id is distinct from old.recipient_id
     or new.message is distinct from old.message
     or new.purpose is distinct from old.purpose
     or new.topic is distinct from old.topic
     or (new.project_id is distinct from old.project_id and new.project_id is not null)
     or new.created_at is distinct from old.created_at then
    raise exception 'Only the status of a connection can change';
  end if;

  -- The label can only be cleared, and only because the agent itself no longer exists (the foreign key does this when
  -- an account and its personal agent are deleted).
  if new.requested_via_agent is distinct from old.requested_via_agent
     and not (new.requested_via_agent is null and not exists (select 1 from public.agents where id = old.requested_via_agent)) then
    raise exception 'Only the status of a connection can change';
  end if;

  -- Who answered can be recorded only on the update that answers a pending request, or cleared when the agent is gone.
  if new.responded_via_agent is distinct from old.responded_via_agent
     and not (
       (old.status = 'pending' and new.status in ('accepted', 'declined') and old.responded_via_agent is null)
       or (new.responded_via_agent is null and not exists (select 1 from public.agents where id = old.responded_via_agent))
     ) then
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

-- A label can only name an agent the person acting actually has: the requester for a request, the recipient for an answer.
-- Nobody can attribute their request to someone else's agent, or hide behind a stranger's.
create or replace function public.connections_agent_label()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.requested_via_agent is not null and not exists (
      select 1 from public.rentals r where r.user_id = new.requester_id and r.agent_id = new.requested_via_agent and r.status <> 'ended'
    ) then
      raise exception 'That agent does not work for you';
    end if;
    if new.responded_via_agent is not null and not exists (
      select 1 from public.rentals r where r.user_id = new.recipient_id and r.agent_id = new.responded_via_agent and r.status <> 'ended'
    ) then
      raise exception 'That agent does not work for you';
    end if;
  elsif new.responded_via_agent is not null and new.responded_via_agent is distinct from old.responded_via_agent then
    if not exists (
      select 1 from public.rentals r where r.user_id = new.recipient_id and r.agent_id = new.responded_via_agent and r.status <> 'ended'
    ) then
      raise exception 'That agent does not work for you';
    end if;
  end if;
  return new;
end;
$$;
create trigger connections_agent_label before insert or update on public.connections
  for each row execute function public.connections_agent_label();
