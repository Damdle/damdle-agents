-- Collaboration workflows and progress tools (master doc sections 14, 22, 25, 31 phase 3):
-- teams on a Build Space and a shared milestone board.

create type public.member_status as enum ('invited', 'active');
create type public.milestone_status as enum ('todo', 'doing', 'done');

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_title text check (role_title is null or char_length(role_title) <= 60),
  status public.member_status not null default 'invited',
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index project_members_user_idx on public.project_members (user_id, status);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  notes text check (notes is null or char_length(notes) <= 1000),
  status public.milestone_status not null default 'todo',
  due_date date,
  assignee_id uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index milestones_project_idx on public.milestones (project_id, status, created_at);
create trigger milestones_updated before update on public.milestones
  for each row execute function public.set_updated_at();

-- ---------- helpers ----------
create or replace function public.is_project_owner(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.projects where id = pid and owner_id = auth.uid());
$$;

create or replace function public.is_project_member(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_project_owner(pid) or exists (
    select 1 from public.project_members
    where project_id = pid and user_id = auth.uid() and status = 'active'
  );
$$;

create or replace function public.is_project_invitee(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.project_members where project_id = pid and user_id = auth.uid());
$$;

create or replace function public.project_is_public(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.projects p
    where p.id = pid and p.is_public
      and not exists (select 1 from public.profiles o where o.id = p.owner_id and o.suspended_at is not null)
  );
$$;

create or replace function public.are_connected(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.connections
    where status = 'accepted'
      and ((requester_id = a and recipient_id = b) or (requester_id = b and recipient_id = a))
  );
$$;

-- ---------- projects: members can see private builds; suspended owners' builds are hidden ----------
-- Same command as before (select); altered in place rather than dropped and recreated.
alter policy "projects readable when public or own" on public.projects rename to "projects readable when public, own or member";
alter policy "projects readable when public, own or member" on public.projects
  to authenticated using (
    (is_public and not public.is_suspended(owner_id))
    or owner_id = auth.uid()
    or public.is_project_member(id)
    or public.is_project_invitee(id)
  );

-- ---------- team ----------
alter table public.project_members enable row level security;

create policy "team visible on public builds, to members and to invitees" on public.project_members
  for select to authenticated using (
    public.is_project_member(project_id)
    or user_id = auth.uid()
    or (status = 'active' and public.project_is_public(project_id))
  );

-- Owners invite people they are connected with.
create policy "owners invite connections" on public.project_members
  for insert to authenticated with check (
    public.is_project_owner(project_id)
    and status = 'invited'
    and invited_by = auth.uid()
    and user_id <> auth.uid()
    and public.are_connected(auth.uid(), user_id)
    and not public.is_suspended(user_id)
  );

-- Owners can remove anyone; anyone can leave or decline.
create policy "owners remove, members leave" on public.project_members
  for delete to authenticated using (public.is_project_owner(project_id) or user_id = auth.uid());

-- Owners can retitle; invitees accept through the function below.
create policy "owners edit roles" on public.project_members
  for update to authenticated using (public.is_project_owner(project_id)) with check (public.is_project_owner(project_id));

create or replace function public.project_members_guard()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.project_id is distinct from old.project_id or new.user_id is distinct from old.user_id
       or new.status is distinct from old.status or new.invited_by is distinct from old.invited_by
       or new.created_at is distinct from old.created_at then
      raise exception 'Owners can only change a team member''s role title';
    end if;
  end if;
  return new;
end;
$$;
create trigger project_members_guard before update on public.project_members
  for each row execute function public.project_members_guard();

create or replace function public.accept_project_invite(pid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.project_members set status = 'active'
    where project_id = pid and user_id = auth.uid() and status = 'invited';
  if not found then
    raise exception 'No invitation to accept';
  end if;
end;
$$;
revoke execute on function public.accept_project_invite(uuid) from public, anon;
grant execute on function public.accept_project_invite(uuid) to authenticated;

-- ---------- milestones ----------
alter table public.milestones enable row level security;

create policy "milestones for the team" on public.milestones
  for select to authenticated using (public.is_project_member(project_id));
create policy "team adds milestones" on public.milestones
  for insert to authenticated with check (
    public.is_project_member(project_id) and created_by = auth.uid() and not public.is_suspended(auth.uid())
  );
create policy "team updates milestones" on public.milestones
  for update to authenticated using (public.is_project_member(project_id)) with check (public.is_project_member(project_id));
create policy "team removes milestones" on public.milestones
  for delete to authenticated using (public.is_project_member(project_id));

create or replace function public.milestones_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.project_id is distinct from old.project_id or new.created_by is distinct from old.created_by) then
    raise exception 'A milestone cannot move between builds';
  end if;
  if new.assignee_id is not null and not exists (
    select 1 from public.projects where id = new.project_id and owner_id = new.assignee_id
  ) and not exists (
    select 1 from public.project_members where project_id = new.project_id and user_id = new.assignee_id and status = 'active'
  ) then
    raise exception 'Milestones can only be assigned to the team';
  end if;
  new.done_at := case
    when new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then now()
    when new.status = 'done' then old.done_at
    else null
  end;
  return new;
end;
$$;
create trigger milestones_guard before insert or update on public.milestones
  for each row execute function public.milestones_guard();
