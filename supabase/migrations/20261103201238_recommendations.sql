-- Recommendations (master doc section 22): suggestions must be easy to dismiss.
create table public.recommendation_dismissals (
  user_id uuid not null references public.profiles (id) on delete cascade,
  target_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, target_id),
  check (user_id <> target_id)
);
alter table public.recommendation_dismissals enable row level security;
create policy "dismissals own" on public.recommendation_dismissals
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
