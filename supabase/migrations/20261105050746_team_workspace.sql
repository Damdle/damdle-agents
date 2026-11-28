-- Team workspace (master doc section 31 phase 3, collaboration workflows): shared notes and a team
-- thread beside the milestone board. Visible only to the owner and active team members.

create table public.build_notes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  body text not null check (char_length(body) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index build_notes_project_idx on public.build_notes (project_id, updated_at desc);
create index build_notes_author_idx on public.build_notes (author_id);
create trigger build_notes_updated before update on public.build_notes
  for each row execute function public.set_updated_at();
alter table public.build_notes enable row level security;

create policy "notes for the team" on public.build_notes
  for select to authenticated using (public.is_project_member(project_id));
create policy "team adds notes" on public.build_notes
  for insert to authenticated with check (
    public.is_project_member(project_id) and author_id = auth.uid() and not public.is_suspended(auth.uid())
  );
create policy "team edits notes" on public.build_notes
  for update to authenticated using (public.is_project_member(project_id))
  with check (public.is_project_member(project_id));
create policy "author or owner removes notes" on public.build_notes
  for delete to authenticated using (author_id = auth.uid() or public.is_project_owner(project_id));

create or replace function public.build_notes_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.project_id is distinct from old.project_id or new.author_id is distinct from old.author_id
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'Only a note''s title and text can change';
  end if;
  return new;
end;
$$;
create trigger build_notes_guard before update on public.build_notes
  for each row execute function public.build_notes_guard();

create table public.team_messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index team_messages_project_idx on public.team_messages (project_id, created_at desc);
create index team_messages_author_idx on public.team_messages (author_id);
alter table public.team_messages enable row level security;

create policy "thread for the team" on public.team_messages
  for select to authenticated using (public.is_project_member(project_id));
create policy "team posts to the thread" on public.team_messages
  for insert to authenticated with check (
    public.is_project_member(project_id) and author_id = auth.uid() and not public.is_suspended(auth.uid())
  );
create policy "author or owner removes a message" on public.team_messages
  for delete to authenticated using (author_id = auth.uid() or public.is_project_owner(project_id));

create or replace function public.team_messages_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.team_messages
      where author_id = new.author_id and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'You''re sending messages too quickly. Please wait a moment.' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger team_messages_limit before insert on public.team_messages
  for each row execute function public.team_messages_limit();
