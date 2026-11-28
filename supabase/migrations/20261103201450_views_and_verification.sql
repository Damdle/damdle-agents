-- Recently viewed (master doc section 22, Activity) and an email-verified signal
-- (section 30: separate verified information from self-reported claims).

-- ---------- recently viewed ----------
create table public.recent_views (
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_type text not null check (item_type in ('profile', 'build')),
  item_id uuid not null,
  viewed_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id)
);
create index recent_views_user_idx on public.recent_views (user_id, viewed_at desc);
alter table public.recent_views enable row level security;
create policy "recent views own" on public.recent_views
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Keep only the 50 most recent per builder.
create or replace function public.recent_views_prune()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.recent_views
  where user_id = new.user_id
    and (item_type, item_id) in (
      select item_type, item_id from public.recent_views
      where user_id = new.user_id order by viewed_at desc offset 50
    );
  return null;
end;
$$;
create trigger recent_views_prune after insert on public.recent_views
  for each row execute function public.recent_views_prune();

-- ---------- email verified ----------
alter table public.profiles add column if not exists email_verified boolean not null default false;

create or replace function public.sync_email_verified()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email_verified = (new.email_confirmed_at is not null) where id = new.id;
  return null;
end;
$$;
-- Named to run after on_auth_user_created, which creates the profile row.
create trigger zz_sync_email_verified after insert or update of email_confirmed_at on auth.users
  for each row execute function public.sync_email_verified();

update public.profiles p set email_verified = (u.email_confirmed_at is not null)
  from auth.users u where u.id = p.id;

-- Builders can't set their own verification or suspension.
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
  end if;
  return new;
end;
$$;
