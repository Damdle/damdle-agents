-- Partnership proposals (master doc section 31 phase 3): a build owner proposes a partnership to an
-- organisation; the organisation's admins accept or decline. Informational only, no promises.

create table public.partnership_proposals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  proposed_by uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('programme', 'pilot', 'sponsorship', 'introduction', 'other')),
  message text not null check (char_length(btrim(message)) between 10 and 600),
  status text not null default 'sent' check (status in ('sent', 'accepted', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create index partnership_proposals_project_idx on public.partnership_proposals (project_id, created_at desc);
create index partnership_proposals_org_idx on public.partnership_proposals (organisation_id, status, created_at desc);
create index partnership_proposals_proposer_idx on public.partnership_proposals (proposed_by);
-- One live proposal per build and organisation.
create unique index partnership_proposals_open_uidx on public.partnership_proposals (project_id, organisation_id) where status = 'sent';
alter table public.partnership_proposals enable row level security;

create policy "proposals visible to the build owner and the organisation" on public.partnership_proposals
  for select to authenticated using (public.is_project_owner(project_id) or public.is_organisation_admin(organisation_id));
create policy "owners propose" on public.partnership_proposals
  for insert to authenticated with check (
    public.is_project_owner(project_id)
    and public.project_is_public(project_id)
    and proposed_by = auth.uid()
    and status = 'sent'
    and not public.is_suspended(auth.uid())
    and not public.is_organisation_admin(organisation_id)
    and exists (select 1 from public.organisations o where o.id = organisation_id and o.hidden_at is null)
  );
create policy "respond or withdraw" on public.partnership_proposals
  for update to authenticated
  using (public.is_organisation_admin(organisation_id) or public.is_project_owner(project_id))
  with check (public.is_organisation_admin(organisation_id) or public.is_project_owner(project_id));

-- Admins can accept or decline; the owner can only withdraw. Nothing else about a proposal changes.
create or replace function public.partnership_proposals_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.project_id is distinct from old.project_id or new.organisation_id is distinct from old.organisation_id
       or new.proposed_by is distinct from old.proposed_by or new.kind is distinct from old.kind
       or new.message is distinct from old.message or new.created_at is distinct from old.created_at then
      raise exception 'Only the status of a proposal can change';
    end if;
    if old.status <> 'sent' then
      raise exception 'This proposal has already been answered';
    end if;
    if new.status in ('accepted', 'declined') and not public.is_organisation_admin(old.organisation_id) then
      raise exception 'Only the organisation can accept or decline';
    end if;
    if new.status = 'withdrawn' and not public.is_project_owner(old.project_id) then
      raise exception 'Only the build''s owner can withdraw';
    end if;
    new.responded_at := now();
  end if;
  return new;
end;
$$;
create trigger partnership_proposals_guard before update on public.partnership_proposals
  for each row execute function public.partnership_proposals_guard();

create or replace function public.partnership_proposals_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.partnership_proposals
      where project_id = new.project_id and created_at > now() - interval '1 day') >= 5 then
    raise exception 'You''ve sent a lot of proposals today. Please wait a while.' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger partnership_proposals_limit before insert on public.partnership_proposals
  for each row execute function public.partnership_proposals_limit();

-- In-app notifications: the organisation's admins hear about a proposal, the proposer about the answer.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'connection_request', 'guidance_request', 'pitch_received', 'connection_accepted',
  'team_invite', 'team_joined', 'post_reply', 'listing_published', 'listing_rejected', 'role_interest',
  'partnership_proposal', 'partnership_response'
));

create or replace function public.notify_partnerships()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  admin_id uuid;
begin
  if tg_op = 'INSERT' then
    for admin_id in select user_id from public.organisation_admins where organisation_id = new.organisation_id loop
      perform public.notify(admin_id, 'partnership_proposal', new.proposed_by, 'organisation', new.organisation_id);
    end loop;
  elsif old.status = 'sent' and new.status in ('accepted', 'declined') then
    perform public.notify(new.proposed_by, 'partnership_response', null, 'organisation', new.organisation_id);
  end if;
  return null;
end;
$$;
create trigger notify_partnerships after insert or update of status on public.partnership_proposals
  for each row execute function public.notify_partnerships();
