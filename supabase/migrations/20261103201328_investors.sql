-- Investor discovery (master doc sections 7.5, 13, 31 phase 3). Information and discovery
-- only: Damdle does not verify investment claims or promise funding.

create type public.investor_type as enum ('angel', 'vc', 'accelerator', 'grant', 'corporate', 'other');

alter table public.profiles
  add column if not exists investor_type public.investor_type,
  add column if not exists accepting_pitches boolean not null default false,
  add column if not exists investment_stages public.build_stage[] not null default '{}',
  add column if not exists investment_sectors text[] not null default '{}',
  add column if not exists ticket_size text check (ticket_size is null or char_length(ticket_size) <= 60),
  add column if not exists investment_regions text check (investment_regions is null or char_length(investment_regions) <= 120);
create index profiles_investors_idx on public.profiles (accepting_pitches) where investor_type is not null;
create index profiles_investment_stages_idx on public.profiles using gin (investment_stages);
create index profiles_investment_sectors_idx on public.profiles using gin (investment_sectors);

-- A pitch carries the founder's build.
alter table public.connections add column if not exists project_id uuid references public.projects (id) on delete set null;

create or replace function public.accepts_pitches(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = uid and investor_type is not null and accepting_pitches and suspended_at is null
  );
$$;

-- Same command as before (insert); altered in place rather than dropped and recreated.
alter policy "connections request as self" on public.connections
  to authenticated with check (
    requester_id = auth.uid() and status = 'pending'
    and not public.is_suspended(auth.uid()) and not public.is_suspended(recipient_id)
    and (
      (purpose = 'connect' and project_id is null)
      or (purpose = 'guidance' and project_id is null and public.accepts_guidance(recipient_id))
      or (purpose = 'pitch' and project_id is not null and public.is_project_owner(project_id)
          and public.accepts_pitches(recipient_id))
    )
  );

-- Founders can have at most 5 pitches waiting at once.
create or replace function public.pitch_request_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.purpose = 'pitch' and (
    select count(*) from public.connections
    where requester_id = new.requester_id and purpose = 'pitch' and status = 'pending'
  ) >= 5 then
    raise exception 'You already have 5 pitches waiting. Give investors time to reply.' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger pitch_request_limit before insert on public.connections
  for each row execute function public.pitch_request_limit();

-- An investor can read a build that was pitched to them, even if it is private.
create or replace function public.project_pitched_to_me(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.connections
    where project_id = pid and recipient_id = auth.uid() and purpose = 'pitch' and status in ('pending', 'accepted')
  );
$$;

-- Same command as before (select); altered in place rather than dropped and recreated.
alter policy "projects readable when public, own or member" on public.projects rename to "projects readable when public, own, member or pitched";
alter policy "projects readable when public, own, member or pitched" on public.projects
  to authenticated using (
    (is_public and not public.is_suspended(owner_id))
    or owner_id = auth.uid()
    or public.is_project_member(id)
    or public.is_project_invitee(id)
    or public.project_pitched_to_me(id)
  );

-- The guard keeps the pitched build fixed too.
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
     or (new.project_id is distinct from old.project_id and new.project_id is not null)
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
