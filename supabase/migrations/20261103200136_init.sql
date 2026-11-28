-- Damdle initial schema: Builder Profiles, Build Spaces, connections,
-- Building Materials (resources), opportunities, My Collection, reports.
-- Aligned with docs/master-brand.md sections 13, 14, 22, 23 and 30.

create extension if not exists "pgcrypto";

-- ---------- enums ----------
create type public.builder_role as enum ('founder', 'professional', 'mentor', 'investor', 'partner');
create type public.build_stage as enum ('idea', 'validating', 'building', 'launched', 'growing');
create type public.connection_status as enum ('pending', 'accepted', 'declined', 'blocked');
create type public.listing_status as enum ('pending', 'published', 'expired', 'rejected');
create type public.resource_kind as enum ('tool', 'learn', 'service');
create type public.opportunity_kind as enum (
  'funding', 'programme', 'event', 'job', 'partnership', 'competition', 'fellowship'
);
create type public.saved_item_type as enum ('profile', 'project', 'resource', 'opportunity');

-- ---------- helpers ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- builder profiles ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text unique check (handle ~ '^[a-z0-9_]{3,30}$'),
  full_name text,
  headline text,
  bio text,
  role public.builder_role not null default 'founder',
  stage public.build_stage,
  country text,
  city text,
  skills text[] not null default '{}',
  interests text[] not null default '{}',
  looking_for text[] not null default '{}',
  availability text,
  links jsonb not null default '{}'::jsonb,
  avatar_url text,
  is_discoverable boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_skills_idx on public.profiles using gin (skills);
create index profiles_looking_for_idx on public.profiles using gin (looking_for);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile row for every new auth user.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- build spaces (projects) ----------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  tagline text,
  description text,
  stage public.build_stage not null default 'idea',
  sector text,
  needs text[] not null default '{}',
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_owner_idx on public.projects (owner_id);
create index projects_needs_idx on public.projects using gin (needs);
create trigger projects_updated before update on public.projects
  for each row execute function public.set_updated_at();

-- ---------- connections ----------
create table public.connections (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  message text,
  status public.connection_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> recipient_id),
  unique (requester_id, recipient_id)
);
create index connections_recipient_idx on public.connections (recipient_id, status);
create trigger connections_updated before update on public.connections
  for each row execute function public.set_updated_at();

-- ---------- building materials (tools, learning, services) ----------
create table public.resources (
  id uuid primary key default gen_random_uuid(),
  kind public.resource_kind not null,
  title text not null,
  summary text,
  url text,
  category text,
  tags text[] not null default '{}',
  submitted_by uuid references public.profiles (id) on delete set null,
  status public.listing_status not null default 'pending',
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index resources_status_kind_idx on public.resources (status, kind);
create index resources_tags_idx on public.resources using gin (tags);
create trigger resources_updated before update on public.resources
  for each row execute function public.set_updated_at();

-- ---------- opportunities (funding, programmes, events, jobs...) ----------
create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  kind public.opportunity_kind not null,
  title text not null,
  provider text not null,
  summary text,
  eligibility text,
  apply_url text,
  deadline date,
  region text,
  tags text[] not null default '{}',
  submitted_by uuid references public.profiles (id) on delete set null,
  status public.listing_status not null default 'pending',
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index opportunities_status_kind_idx on public.opportunities (status, kind);
create index opportunities_deadline_idx on public.opportunities (deadline);
create trigger opportunities_updated before update on public.opportunities
  for each row execute function public.set_updated_at();

-- ---------- my collection (saved items) ----------
create table public.saved_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_type public.saved_item_type not null,
  item_id uuid not null,
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, item_type, item_id)
);
create index saved_items_user_idx on public.saved_items (user_id);

-- ---------- trust & safety ----------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('profile', 'project', 'resource', 'opportunity', 'message')),
  target_id uuid not null,
  reason text not null,
  details text,
  created_at timestamptz not null default now()
);

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.connections enable row level security;
alter table public.resources enable row level security;
alter table public.opportunities enable row level security;
alter table public.saved_items enable row level security;
alter table public.reports enable row level security;

-- profiles: discoverable profiles are readable by signed-in users; owners manage their own.
create policy "profiles readable when discoverable or own" on public.profiles
  for select to authenticated using (is_discoverable or id = auth.uid());
create policy "profiles update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- projects: public ones are readable by signed-in users; owners manage their own.
create policy "projects readable when public or own" on public.projects
  for select to authenticated using (is_public or owner_id = auth.uid());
create policy "projects insert own" on public.projects
  for insert to authenticated with check (owner_id = auth.uid());
create policy "projects update own" on public.projects
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "projects delete own" on public.projects
  for delete to authenticated using (owner_id = auth.uid());

-- connections: only the two people involved can see or act on a request.
create policy "connections visible to participants" on public.connections
  for select to authenticated using (requester_id = auth.uid() or recipient_id = auth.uid());
create policy "connections request as self" on public.connections
  for insert to authenticated with check (requester_id = auth.uid() and status = 'pending');
create policy "connections respond as recipient" on public.connections
  for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
create policy "connections withdraw as requester" on public.connections
  for delete to authenticated using (requester_id = auth.uid());

-- resources & opportunities: published listings are public; submitters see their own pending ones.
create policy "resources published are public" on public.resources
  for select to anon, authenticated using (status = 'published' or submitted_by = auth.uid());
create policy "resources submit as self" on public.resources
  for insert to authenticated with check (submitted_by = auth.uid() and status = 'pending');

create policy "opportunities published are public" on public.opportunities
  for select to anon, authenticated using (status = 'published' or submitted_by = auth.uid());
create policy "opportunities submit as self" on public.opportunities
  for insert to authenticated with check (submitted_by = auth.uid() and status = 'pending');

-- saved items & reports: private to the user.
create policy "saved items own" on public.saved_items
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "reports create as self" on public.reports
  for insert to authenticated with check (reporter_id = auth.uid());
create policy "reports read own" on public.reports
  for select to authenticated using (reporter_id = auth.uid());
