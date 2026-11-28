-- Build log and an opt-in public page (master doc sections 22, 25, 31 phase 3 progress tools).

-- ---------- sharing ----------
alter table public.projects
  add column if not exists is_shared boolean not null default false;
alter table public.projects
  add constraint projects_shared_needs_public check (not is_shared or is_public);

-- ---------- the log ----------
create table public.build_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index build_updates_project_idx on public.build_updates (project_id, created_at desc);
create index build_updates_author_idx on public.build_updates (author_id);
alter table public.build_updates enable row level security;

-- Anyone who can see the build can read its log.
create policy "log visible with the build" on public.build_updates
  for select to authenticated using (public.project_is_public(project_id) or public.is_project_member(project_id));
create policy "team writes the log" on public.build_updates
  for insert to authenticated with check (
    public.is_project_member(project_id) and author_id = auth.uid() and not public.is_suspended(auth.uid())
  );
create policy "author or owner removes an update" on public.build_updates
  for delete to authenticated using (author_id = auth.uid() or public.is_project_owner(project_id));

create or replace function public.build_updates_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.build_updates
      where project_id = new.project_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'That''s a lot of updates for one day. Please wait a while.' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger build_updates_limit before insert on public.build_updates
  for each row execute function public.build_updates_limit();

-- ---------- the public page ----------
-- A build page anyone can open, only when its owner switched sharing on. Returns just what the page
-- shows (no team list, no needs of the owner's profile, no private notes), so no table is opened to
-- people who are not signed in.
create or replace function public.shared_build(pid uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'tagline', p.tagline,
    'description', p.description,
    'stage', p.stage,
    'sector', p.sector,
    'needs', p.needs,
    'founder', split_part(coalesce(o.full_name, ''), ' ', 1),
    'updates', coalesce((
      select jsonb_agg(jsonb_build_object('body', u.body, 'created_at', u.created_at) order by u.created_at desc)
      from (select body, created_at from public.build_updates where project_id = p.id order by created_at desc limit 30) u
    ), '[]'::jsonb)
  )
  from public.projects p
  join public.profiles o on o.id = p.owner_id
  where p.id = pid and p.is_shared and p.is_public and o.suspended_at is null;
$$;
revoke execute on function public.shared_build(uuid) from public;
grant execute on function public.shared_build(uuid) to anon, authenticated;

-- Builds that opted in, for the sitemap.
create or replace function public.shared_build_ids()
returns table (id uuid, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.updated_at from public.projects p
  join public.profiles o on o.id = p.owner_id
  where p.is_shared and p.is_public and o.suspended_at is null
  order by p.updated_at desc limit 500;
$$;
revoke execute on function public.shared_build_ids() from public;
grant execute on function public.shared_build_ids() to anon, authenticated;
