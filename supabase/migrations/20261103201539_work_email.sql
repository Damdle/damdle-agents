-- Optional work-email verification (master doc section 30: optional verification where
-- appropriate and proportionate). Server-only: codes are created and checked with the
-- service role; builders can't read this table or set the result on their profile.

alter table public.profiles
  add column if not exists work_domain text check (work_domain is null or work_domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  add column if not exists work_verified_at timestamptz;

create table public.work_email_verifications (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  email text not null,
  domain text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  sent_count integer not null default 1,
  window_started_at timestamptz not null default now()
);
alter table public.work_email_verifications enable row level security;
-- No policies: only the service role (which bypasses RLS) touches this table.

create or replace function public.profiles_guard()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.suspended_at is distinct from old.suspended_at then
      raise exception 'Suspension can only be changed by a moderator';
    end if;
    if new.email_verified is distinct from old.email_verified then
      raise exception 'Email verification is set by sign-in, not by the profile';
    end if;
    if new.work_domain is distinct from old.work_domain or new.work_verified_at is distinct from old.work_verified_at then
      raise exception 'Work email verification is set by Damdle';
    end if;
  end if;
  return new;
end;
$$;
