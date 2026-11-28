-- Pitch materials: links to a deck, one-pager, financials or demo. The team can see them, and so can
-- an investor the owner has sent a pitch for this build.
create table public.pitch_materials (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null check (kind in ('deck', 'one_pager', 'financials', 'demo', 'other')),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  url text not null check (char_length(url) <= 300 and url ~* '^https?://'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index pitch_materials_project_idx on public.pitch_materials (project_id, created_at);
create index pitch_materials_created_by_idx on public.pitch_materials (created_by);
alter table public.pitch_materials enable row level security;

create policy "materials for the team" on public.pitch_materials
  for select to authenticated using (public.is_project_member(project_id));
create policy "owner adds materials" on public.pitch_materials
  for insert to authenticated with check (public.is_project_owner(project_id) and created_by = auth.uid());
create policy "owner removes materials" on public.pitch_materials
  for delete to authenticated using (public.is_project_owner(project_id));
