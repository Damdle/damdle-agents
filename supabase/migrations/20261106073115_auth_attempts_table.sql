-- Counters for sign-in, sign-up and password-reset attempts, keyed by a hash of action and caller. Server only.
create table public.auth_attempts (
  key text primary key,
  window_start timestamptz not null default now(),
  attempts integer not null default 1
);
alter table public.auth_attempts enable row level security;
create policy "auth attempts are server only" on public.auth_attempts for all using (false) with check (false);
