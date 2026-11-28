-- Links a team already uses (meeting, code, documents, chat), kept private to the team. Damdle links
-- out to them rather than rebuilding them (master doc section 31 phase 4, integrated collaboration).
create table public.build_links (
  project_id uuid primary key references public.projects (id) on delete cascade,
  meeting_url text check (meeting_url is null or (char_length(meeting_url) <= 300 and meeting_url ~* '^https?://')),
  repo_url text check (repo_url is null or (char_length(repo_url) <= 300 and repo_url ~* '^https?://')),
  docs_url text check (docs_url is null or (char_length(docs_url) <= 300 and docs_url ~* '^https?://')),
  chat_url text check (chat_url is null or (char_length(chat_url) <= 300 and chat_url ~* '^https?://')),
  updated_at timestamptz not null default now()
);
create trigger build_links_updated before update on public.build_links
  for each row execute function public.set_updated_at();
alter table public.build_links enable row level security;

create policy "links for the team" on public.build_links
  for select to authenticated using (public.is_project_member(project_id));
create policy "owner adds links" on public.build_links
  for insert to authenticated with check (public.is_project_owner(project_id));
create policy "owner edits links" on public.build_links
  for update to authenticated using (public.is_project_owner(project_id)) with check (public.is_project_owner(project_id));
create policy "owner removes links" on public.build_links
  for delete to authenticated using (public.is_project_owner(project_id));
