-- Fundraising tracker (master doc section 31 phase 4, founder workflows): a private pipeline of
-- investors a build owner is talking to. Only the owner sees it.
create table public.fundraising_leads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  investor_id uuid references public.profiles (id) on delete set null,
  investor_name text not null check (char_length(btrim(investor_name)) between 1 and 80),
  stage text not null default 'researching' check (stage in ('researching', 'contacted', 'meeting', 'diligence', 'committed', 'passed')),
  amount_note text check (amount_note is null or char_length(amount_note) <= 60),
  next_step text check (next_step is null or char_length(next_step) <= 140),
  next_step_on date,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index fundraising_leads_project_idx on public.fundraising_leads (project_id, stage);
create index fundraising_leads_investor_idx on public.fundraising_leads (investor_id);
create index fundraising_leads_created_by_idx on public.fundraising_leads (created_by);
create trigger fundraising_leads_updated before update on public.fundraising_leads
  for each row execute function public.set_updated_at();
alter table public.fundraising_leads enable row level security;

create policy "pipeline for the owner" on public.fundraising_leads
  for select to authenticated using (public.is_project_owner(project_id));
create policy "owner adds leads" on public.fundraising_leads
  for insert to authenticated with check (public.is_project_owner(project_id) and created_by = auth.uid());
create policy "owner edits leads" on public.fundraising_leads
  for update to authenticated using (public.is_project_owner(project_id)) with check (public.is_project_owner(project_id));
create policy "owner removes leads" on public.fundraising_leads
  for delete to authenticated using (public.is_project_owner(project_id));
