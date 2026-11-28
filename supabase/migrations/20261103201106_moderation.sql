-- Moderation (master doc section 30): a moderator role, a review queue for listings,
-- report handling, profile suspension and an audit log.
-- All moderator changes go through security definer functions that check the role
-- and write to the log. There are no direct write policies for moderators.

-- ---------- moderators ----------
-- Granted from the SQL editor or with the service role only:
--   insert into public.moderators (user_id) values ('<auth user id>');
create table public.moderators (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.moderators enable row level security;
create policy "moderators see own row" on public.moderators
  for select to authenticated using (user_id = auth.uid());

create or replace function public.is_moderator()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.moderators where user_id = auth.uid());
$$;

-- ---------- audit log ----------
create table public.moderation_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text not null,
  target_id uuid not null,
  note text,
  created_at timestamptz not null default now()
);
create index moderation_log_created_idx on public.moderation_log (created_at desc);
alter table public.moderation_log enable row level security;
create policy "moderation log readable by moderators" on public.moderation_log
  for select to authenticated using (public.is_moderator());

-- ---------- suspension ----------
alter table public.profiles add column if not exists suspended_at timestamptz;

create or replace function public.is_suspended(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and suspended_at is not null);
$$;

-- Suspended builders disappear from discovery and cannot start new interactions.
-- Same command as before (select); altered in place rather than dropped and recreated.
alter policy "profiles readable when discoverable or own" on public.profiles
  to authenticated using (
    (is_discoverable and suspended_at is null) or id = auth.uid() or public.is_moderator()
  );

-- Same command as before (insert); altered in place rather than dropped and recreated.
alter policy "connections request as self" on public.connections
  to authenticated with check (
    requester_id = auth.uid() and status = 'pending'
    and not public.is_suspended(auth.uid()) and not public.is_suspended(recipient_id)
  );

-- Same command as before (insert); altered in place rather than dropped and recreated.
alter policy "messages sent by participants of accepted connections" on public.messages
  to authenticated with check (
    sender_id = auth.uid() and public.is_connection_participant(connection_id, true)
    and not public.is_suspended(auth.uid())
  );

-- Same command as before (insert); altered in place rather than dropped and recreated.
alter policy "resources submit as self" on public.resources
  to authenticated with check (
    submitted_by = auth.uid() and status = 'pending' and not public.is_suspended(auth.uid())
  );

-- Moderators can see every listing and every report.
create policy "resources readable by moderators" on public.resources
  for select to authenticated using (public.is_moderator());

-- ---------- reports ----------
create type public.report_status as enum ('open', 'actioned', 'dismissed');
alter table public.reports
  add column if not exists status public.report_status not null default 'open',
  add column if not exists reviewed_by uuid references public.profiles (id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists resolution_note text;
create index reports_open_idx on public.reports (status, created_at);

create policy "reports readable by moderators" on public.reports
  for select to authenticated using (public.is_moderator());

-- ---------- moderator actions ----------
create or replace function public.require_moderator()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_moderator() then
    raise exception 'Moderators only' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.review_resource(resource_id uuid, decision text, note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_moderator();
  if decision = 'publish' then
    update public.resources set status = 'published', last_verified_at = now()
      where id = resource_id and status in ('pending', 'expired', 'rejected');
  elsif decision = 'reject' then
    update public.resources set status = 'rejected' where id = resource_id and status = 'pending';
  elsif decision = 'verify' then
    update public.resources set last_verified_at = now() where id = resource_id and status = 'published';
  elsif decision = 'expire' then
    update public.resources set status = 'expired' where id = resource_id and status = 'published';
  else
    raise exception 'Unknown decision %', decision;
  end if;
  if not found then
    raise exception 'That listing is not in a state for this action';
  end if;
  insert into public.moderation_log (actor_id, action, target_type, target_id, note)
    values (auth.uid(), 'resource.' || decision, 'resource', resource_id, nullif(btrim(note), ''));
end;
$$;

create or replace function public.resolve_report(report_id uuid, decision text, note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_moderator();
  if decision not in ('actioned', 'dismissed') then
    raise exception 'Unknown decision %', decision;
  end if;
  update public.reports
    set status = decision::public.report_status, reviewed_by = auth.uid(), reviewed_at = now(),
        resolution_note = nullif(btrim(note), '')
    where id = report_id and status = 'open';
  if not found then
    raise exception 'That report is already resolved';
  end if;
  insert into public.moderation_log (actor_id, action, target_type, target_id, note)
    values (auth.uid(), 'report.' || decision, 'report', report_id, nullif(btrim(note), ''));
end;
$$;

create or replace function public.set_profile_suspension(profile_id uuid, suspend boolean, note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_moderator();
  if profile_id = auth.uid() then
    raise exception 'Moderators cannot suspend themselves';
  end if;
  update public.profiles
    set suspended_at = case when suspend then coalesce(suspended_at, now()) else null end
    where id = profile_id;
  if not found then
    raise exception 'No such profile';
  end if;
  insert into public.moderation_log (actor_id, action, target_type, target_id, note)
    values (auth.uid(), case when suspend then 'profile.suspend' else 'profile.restore' end,
            'profile', profile_id, nullif(btrim(note), ''));
end;
$$;

-- These functions check the role themselves; signed-in users may call them.
revoke execute on function public.review_resource(uuid, text, text) from public, anon;
revoke execute on function public.resolve_report(uuid, text, text) from public, anon;
revoke execute on function public.set_profile_suspension(uuid, boolean, text) from public, anon;
grant execute on function public.review_resource(uuid, text, text) to authenticated;
grant execute on function public.resolve_report(uuid, text, text) to authenticated;
grant execute on function public.set_profile_suspension(uuid, boolean, text) to authenticated;

-- Builders can edit their own profile, but never their suspension.
-- Inside the security definer function above, current_user is the function owner.
create or replace function public.profiles_guard()
returns trigger language plpgsql as $$
begin
  if new.suspended_at is distinct from old.suspended_at and current_user in ('authenticated', 'anon') then
    raise exception 'Suspension can only be changed by a moderator';
  end if;
  return new;
end;
$$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();
