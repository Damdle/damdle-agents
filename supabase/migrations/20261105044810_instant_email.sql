-- Immediate emails for things that need a reply: connection requests, accepted requests, new
-- messages and replies (sent through Zoho ZeptoMail by the server, see src/lib/email/instant.ts).
alter table public.profiles
  add column if not exists email_instant boolean not null default true;

-- One row per recipient and thing, so a busy conversation sends one email, not one per message.
-- Server-only: no policies, so only the secret key can read or write it.
create table if not exists public.email_throttle (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (char_length(key) <= 120),
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.email_throttle enable row level security;

-- True when the caller may send now (and records it); false when one was sent recently.
create or replace function public.claim_email_slot(p_user uuid, p_key text, p_minutes integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  claimed boolean;
begin
  insert into public.email_throttle (user_id, key, sent_at)
  values (p_user, p_key, now())
  on conflict (user_id, key) do update set sent_at = now()
    where public.email_throttle.sent_at < now() - make_interval(mins => greatest(p_minutes, 1))
  returning true into claimed;
  return coalesce(claimed, false);
end;
$$;
revoke execute on function public.claim_email_slot(uuid, text, integer) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.claim_email_slot(uuid, text, integer) to service_role;
  end if;
end;
$$;
