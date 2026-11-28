-- When a builder finished (or skipped) the welcome steps. Null means they still need to see them.
alter table public.profiles add column if not exists onboarded_at timestamptz;
