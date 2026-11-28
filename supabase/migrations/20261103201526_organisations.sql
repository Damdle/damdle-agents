-- Organisation profiles (master doc sections 7.6 and 14: profiles represent people, projects
-- and organisations). Universities, accelerators, funds, coworking spaces, communities and
-- other ecosystem partners get a page that collects who they are and what they offer.

create type public.organisation_kind as enum (
  'university', 'accelerator', 'incubator', 'fund', 'coworking', 'community',
  'agency', 'company', 'government', 'ngo', 'other'
);

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$'),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  kind public.organisation_kind not null,
  tagline text check (tagline is null or char_length(tagline) <= 140),
  description text check (description is null or char_length(description) <= 2000),
  website text check (website is null or website ~* '^https?://[^\s/$.?#][^\s]*$'),
  country text check (country is null or char_length(country) <= 60),
  city text check (city is null or char_length(city) <= 60),
  verified_at timestamptz,
  hidden_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index organisations_kind_idx on public.organisations (kind) where hidden_at is null;
create trigger organisations_updated before update on public.organisations
  for each row execute function public.set_updated_at();

alter table public.organisations add column search tsvector generated always as (
  setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
  setweight(to_tsvector('simple', coalesce(tagline, '') || ' ' || coalesce(city, '') || ' ' || coalesce(country, '')), 'B') ||
  setweight(to_tsvector('simple', coalesce(description, '')), 'C')
) stored;
create index organisations_search_idx on public.organisations using gin (search);

create table public.organisation_admins (
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (organisation_id, user_id)
);
create index organisation_admins_user_idx on public.organisation_admins (user_id);

create or replace function public.is_organisation_admin(oid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.organisation_admins where organisation_id = oid and user_id = auth.uid());
$$;

-- The creator becomes the first admin.
create or replace function public.organisations_add_creator()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is not null then
    insert into public.organisation_admins (organisation_id, user_id) values (new.id, new.created_by)
      on conflict do nothing;
  end if;
  return null;
end;
$$;
create trigger organisations_add_creator after insert on public.organisations
  for each row execute function public.organisations_add_creator();

-- Anti-spam: 3 new organisations per builder per day.
create or replace function public.organisations_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.organisations where created_by = new.created_by and created_at > now() - interval '1 day') >= 3 then
    raise exception 'You have created several organisations today. Please try again tomorrow.' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger organisations_limit before insert on public.organisations
  for each row execute function public.organisations_limit();

-- Admins edit details; verification and visibility belong to moderators.
create or replace function public.organisations_guard()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.verified_at is distinct from old.verified_at or new.hidden_at is distinct from old.hidden_at
    or new.created_by is distinct from old.created_by or new.slug is distinct from old.slug
  ) then
    raise exception 'Only details can be edited; verification is set by Damdle';
  end if;
  return new;
end;
$$;
create trigger organisations_guard before update on public.organisations
  for each row execute function public.organisations_guard();

alter table public.organisations enable row level security;
alter table public.organisation_admins enable row level security;

create policy "organisations are public" on public.organisations
  for select to anon, authenticated using (hidden_at is null or public.is_organisation_admin(id) or public.is_moderator());
create policy "organisations created by builders" on public.organisations
  for insert to authenticated with check (
    created_by = auth.uid() and verified_at is null and hidden_at is null and not public.is_suspended(auth.uid())
  );
create policy "organisations edited by admins" on public.organisations
  for update to authenticated using (public.is_organisation_admin(id)) with check (public.is_organisation_admin(id));

create policy "organisation admins are public" on public.organisation_admins
  for select to anon, authenticated using (true);
-- Admins add co-admins from their own connections; anyone can step down.
create policy "admins add connected co-admins" on public.organisation_admins
  for insert to authenticated with check (
    public.is_organisation_admin(organisation_id) and public.are_connected(auth.uid(), user_id)
  );
create policy "admins remove admins, admins step down" on public.organisation_admins
  for delete to authenticated using (public.is_organisation_admin(organisation_id) or user_id = auth.uid());

-- Opportunities can be posted on behalf of an organisation by its admins.
alter table public.opportunities add column if not exists organisation_id uuid references public.organisations (id) on delete set null;
create index opportunities_organisation_idx on public.opportunities (organisation_id);

-- Same command as before (insert); altered in place rather than dropped and recreated.
alter policy "opportunities submit as self" on public.opportunities
  to authenticated with check (
    submitted_by = auth.uid() and status = 'pending' and not public.is_suspended(auth.uid())
    and (organisation_id is null or public.is_organisation_admin(organisation_id))
  );

-- The open-opportunities view picks up the new column.
create or replace view public.open_opportunities with (security_invoker = true) as
  select * from public.opportunities
  where status = 'published'
    and (deadline is null or deadline >= current_date)
    and (starts_at is null or coalesce(ends_at, starts_at) >= now());

-- ---------- moderation ----------
-- Reports on this content type are allowed by 20261107040000_report_targets.sql.

create or replace function public.moderate_organisation(organisation uuid, action text, note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_moderator();
  if action = 'verify' then
    update public.organisations set verified_at = coalesce(verified_at, now()) where id = organisation;
  elsif action = 'unverify' then
    update public.organisations set verified_at = null where id = organisation;
  elsif action = 'hide' then
    update public.organisations set hidden_at = coalesce(hidden_at, now()) where id = organisation;
  elsif action = 'restore' then
    update public.organisations set hidden_at = null where id = organisation;
  else
    raise exception 'Unknown action %', action;
  end if;
  if not found then
    raise exception 'No such organisation';
  end if;
  insert into public.moderation_log (actor_id, action, target_type, target_id, note)
    values (auth.uid(), 'organisation.' || action, 'organisation', organisation, nullif(btrim(note), ''));
end;
$$;
revoke execute on function public.moderate_organisation(uuid, text, text) from public, anon;
grant execute on function public.moderate_organisation(uuid, text, text) to authenticated;

-- ---------- search ----------
create or replace function public.search_all(q text, per_kind integer default 5)
returns table (kind text, id uuid, title text, subtitle text, rank real)
language sql stable security invoker set search_path = public as $$
  with query as (select public.prefix_tsquery(q) as tsq)
  (select 'person', p.id, p.full_name, p.headline, ts_rank(p.search, query.tsq)
     from public.profiles p, query
     where query.tsq is not null and p.search @@ query.tsq and p.is_discoverable
       and p.id <> auth.uid() and coalesce(p.full_name, '') <> ''
     order by 5 desc limit per_kind)
  union all
  (select 'build', b.id, b.name, b.tagline, ts_rank(b.search, query.tsq)
     from public.projects b, query
     where query.tsq is not null and b.search @@ query.tsq
     order by 5 desc limit per_kind)
  union all
  (select 'organisation', o.id, o.name, o.tagline, ts_rank(o.search, query.tsq)
     from public.organisations o, query
     where query.tsq is not null and o.search @@ query.tsq and o.hidden_at is null
     order by 5 desc limit per_kind)
  union all
  (select 'post', po.id, left(po.body, 140), po.kind::text, ts_rank(po.search, query.tsq)
     from public.posts po, query
     where query.tsq is not null and po.search @@ query.tsq and po.hidden_at is null
     order by 5 desc limit per_kind)
  union all
  (select 'resource', r.id, r.title, r.summary, ts_rank(r.search, query.tsq)
     from public.resources r, query
     where query.tsq is not null and r.search @@ query.tsq and r.status = 'published'
     order by 5 desc limit per_kind)
  union all
  (select 'opportunity', o.id, o.title, o.provider, ts_rank(o.search, query.tsq)
     from public.opportunities o, query
     where query.tsq is not null and o.search @@ query.tsq and o.status = 'published'
       and (o.deadline is null or o.deadline >= current_date)
       and (o.starts_at is null or coalesce(o.ends_at, o.starts_at) >= now())
     order by 5 desc limit per_kind);
$$;
