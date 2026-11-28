-- Talent (master doc section 13): work examples on profiles, open roles on builds, and a way to
-- say you're interested. Startup jobs stay in Opportunities.

-- ---------- portfolio ----------
create table public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  url text not null check (char_length(url) <= 300 and url ~* '^https?://'),
  summary text check (summary is null or char_length(summary) <= 300),
  created_at timestamptz not null default now()
);
create index portfolio_items_user_idx on public.portfolio_items (user_id, created_at);
alter table public.portfolio_items enable row level security;

create policy "portfolio visible with the profile" on public.portfolio_items
  for select to authenticated using (
    user_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = user_id and p.is_discoverable and p.suspended_at is null
    )
    or public.are_connected(auth.uid(), user_id)
  );
create policy "portfolio add own" on public.portfolio_items
  for insert to authenticated with check (user_id = auth.uid() and not public.is_suspended(auth.uid()));
create policy "portfolio edit own" on public.portfolio_items
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "portfolio delete own" on public.portfolio_items
  for delete to authenticated using (user_id = auth.uid());

create or replace function public.portfolio_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.portfolio_items where user_id = new.user_id) >= 8 then
    raise exception 'You can show up to 8 work examples' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger portfolio_limit before insert on public.portfolio_items
  for each row execute function public.portfolio_limit();

-- ---------- open roles ----------
create table public.open_roles (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  details text check (details is null or char_length(details) <= 600),
  commitment text not null check (commitment in ('paid', 'equity', 'paid_and_equity', 'volunteer')),
  status text not null default 'open' check (status in ('open', 'filled')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index open_roles_project_idx on public.open_roles (project_id, status);
create index open_roles_created_by_idx on public.open_roles (created_by);
create trigger open_roles_updated before update on public.open_roles
  for each row execute function public.set_updated_at();
alter table public.open_roles enable row level security;

create policy "roles visible with the build" on public.open_roles
  for select to authenticated using (public.project_is_public(project_id) or public.is_project_member(project_id));
create policy "owners add roles" on public.open_roles
  for insert to authenticated with check (
    public.is_project_owner(project_id) and created_by = auth.uid() and not public.is_suspended(auth.uid())
  );
create policy "owners edit roles" on public.open_roles
  for update to authenticated using (public.is_project_owner(project_id)) with check (public.is_project_owner(project_id));
create policy "owners remove roles" on public.open_roles
  for delete to authenticated using (public.is_project_owner(project_id));

create or replace function public.open_roles_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'open' and (select count(*) from public.open_roles where project_id = new.project_id and status = 'open') >= 6 then
    raise exception 'A build can have up to 6 open roles' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger open_roles_limit before insert on public.open_roles
  for each row execute function public.open_roles_limit();

-- ---------- interest in a role ----------
create or replace function public.is_role_owner(rid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.open_roles r join public.projects p on p.id = r.project_id
    where r.id = rid and p.owner_id = auth.uid()
  );
$$;

create table public.role_interests (
  role_id uuid not null references public.open_roles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  message text check (message is null or char_length(message) <= 300),
  created_at timestamptz not null default now(),
  primary key (role_id, user_id)
);
create index role_interests_user_idx on public.role_interests (user_id);
alter table public.role_interests enable row level security;

create policy "interest visible to you and the build owner" on public.role_interests
  for select to authenticated using (user_id = auth.uid() or public.is_role_owner(role_id));
create policy "say you are interested" on public.role_interests
  for insert to authenticated with check (
    user_id = auth.uid()
    and not public.is_suspended(auth.uid())
    and exists (
      select 1 from public.open_roles r
      where r.id = role_id and r.status = 'open'
        and public.project_is_public(r.project_id)
        and not public.is_project_member(r.project_id)
    )
  );
create policy "withdraw interest" on public.role_interests
  for delete to authenticated using (user_id = auth.uid() or public.is_role_owner(role_id));

-- Tell the build's owner (in the app; the server adds an email).
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'connection_request', 'guidance_request', 'pitch_received', 'connection_accepted',
  'team_invite', 'team_joined', 'post_reply', 'listing_published', 'listing_rejected', 'role_interest'
));

create or replace function public.notify_role_interest()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pid uuid;
  owner uuid;
begin
  select r.project_id, p.owner_id into pid, owner
    from public.open_roles r join public.projects p on p.id = r.project_id where r.id = new.role_id;
  perform public.notify(owner, 'role_interest', new.user_id, 'project', pid);
  return null;
end;
$$;
create trigger notify_role_interest after insert on public.role_interests
  for each row execute function public.notify_role_interest();
