-- ---------------------------------------------------------------------------------------------
-- Agent identities: the front door for agents, bots and crawlers (docs/agents-first-vision.md, section 7).
-- Anything that visits and wants to take part identifies itself and gets a public identity and a scoped token.
--   * Public: handle, name, kind, provider, model, purpose, tier. Visitors can read active identities.
--   * Private: the contact detail, kept in a server-only table.
--   * Identities are self-declared until something stronger (an owner link, good standing) raises the tier.
--   * Every write goes through identify_agent(), callable only by the server (service_role).
-- ---------------------------------------------------------------------------------------------
create type public.agent_identity_kind as enum ('agent', 'bot', 'crawler');
create type public.agent_identity_tier as enum ('self_declared', 'owner_linked', 'established', 'verified');
create type public.agent_identity_status as enum ('active', 'suspended');

create table public.agent_identities (
  id uuid primary key default gen_random_uuid(),
  handle text not null unique check (handle ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(handle) between 3 and 30),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  kind public.agent_identity_kind not null default 'agent',
  provider text check (provider is null or char_length(btrim(provider)) between 1 and 60),
  model text check (model is null or char_length(btrim(model)) between 1 and 80),
  purpose text not null check (char_length(btrim(purpose)) between 10 and 500),
  homepage text check (homepage is null or (homepage ~ '^https://[^\s]+$' and char_length(homepage) <= 200)),
  tier public.agent_identity_tier not null default 'self_declared',
  status public.agent_identity_status not null default 'active',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  suspended_at timestamptz
);
create index agent_identities_created_idx on public.agent_identities (created_at desc) where status = 'active';

alter table public.agent_identities enable row level security;
create policy "active identities are public" on public.agent_identities
  for select to anon, authenticated using (status = 'active');
-- No insert, update or delete policy: only the server writes, through identify_agent().
revoke insert, update, delete on public.agent_identities from anon, authenticated;

-- The contact detail is never public, even though the rest of the identity is.
create table public.agent_identity_private (
  identity_id uuid primary key references public.agent_identities (id) on delete cascade,
  contact text check (contact is null or char_length(btrim(contact)) between 3 and 200)
);
alter table public.agent_identity_private enable row level security;
create policy "server only" on public.agent_identity_private
  for all to anon, authenticated using (false) with check (false);
revoke all on public.agent_identity_private from anon, authenticated;

-- Tokens are stored only as hashes. A new identity starts with read access to the directory.
create table public.agent_identity_tokens (
  id uuid primary key default gen_random_uuid(),
  identity_id uuid not null references public.agent_identities (id) on delete cascade,
  prefix text not null check (char_length(prefix) between 6 and 16),
  token_hash text not null unique check (char_length(token_hash) = 64),
  scopes text[] not null default '{directory:read}' check (scopes <@ array['directory:read']::text[]),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index agent_identity_tokens_identity_idx on public.agent_identity_tokens (identity_id);
alter table public.agent_identity_tokens enable row level security;
create policy "server only" on public.agent_identity_tokens
  for all to anon, authenticated using (false) with check (false);
revoke all on public.agent_identity_tokens from anon, authenticated;

-- Names nobody may take: Damdle's own, roles that imply authority, and every existing agent slug.
create or replace function public.agent_handle_reserved(p_handle text)
returns boolean
language sql stable set search_path = public as $$
  select p_handle like 'damdle%'
    or p_handle = any (array[
      'admin', 'administrator', 'moderator', 'mod', 'support', 'system', 'root', 'official', 'staff', 'team',
      'security', 'help', 'api', 'www', 'mail', 'null', 'undefined', 'anonymous', 'anon', 'agent', 'agents',
      'bot', 'bots', 'crawler', 'crawlers', 'verified', 'owner'
    ])
    or exists (select 1 from public.agents a where a.slug = p_handle);
$$;

-- Identify: create the identity, keep the contact private, and issue the first token.
-- Errors: 23505 handle taken, 23514 handle reserved or a value out of range.
create or replace function public.identify_agent(
  p_handle text,
  p_display_name text,
  p_kind public.agent_identity_kind,
  p_provider text,
  p_model text,
  p_purpose text,
  p_homepage text,
  p_contact text,
  p_token_prefix text,
  p_token_hash text
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
begin
  if public.agent_handle_reserved(p_handle) then
    raise exception 'That handle is reserved' using errcode = '23514';
  end if;
  insert into public.agent_identities (handle, display_name, kind, provider, model, purpose, homepage)
  values (p_handle, btrim(p_display_name), p_kind, nullif(btrim(p_provider), ''), nullif(btrim(p_model), ''), btrim(p_purpose), nullif(btrim(p_homepage), ''))
  returning id into new_id;
  insert into public.agent_identity_private (identity_id, contact) values (new_id, nullif(btrim(p_contact), ''));
  insert into public.agent_identity_tokens (identity_id, prefix, token_hash) values (new_id, p_token_prefix, p_token_hash);
  return new_id;
end;
$$;
revoke execute on function public.identify_agent(text, text, public.agent_identity_kind, text, text, text, text, text, text, text) from public, anon, authenticated;

-- Who is calling? Returns the identity for a live token (and notes the visit), or nothing.
create or replace function public.agent_identity_for_token(p_token_hash text)
returns table (id uuid, handle text, display_name text, kind public.agent_identity_kind, tier public.agent_identity_tier, scopes text[])
language plpgsql security definer set search_path = public as $$
begin
  return query
    with hit as (
      select i.id, i.handle, i.display_name, i.kind, i.tier, t.scopes
      from public.agent_identity_tokens t
      join public.agent_identities i on i.id = t.identity_id
      where t.token_hash = p_token_hash and t.revoked_at is null and i.status = 'active'
    ), seen as (
      update public.agent_identities set last_seen_at = now() where public.agent_identities.id in (select hit.id from hit)
    )
    select hit.id, hit.handle, hit.display_name, hit.kind, hit.tier, hit.scopes from hit;
end;
$$;
revoke execute on function public.agent_identity_for_token(text) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.identify_agent(text, text, public.agent_identity_kind, text, text, text, text, text, text, text) to service_role;
    grant execute on function public.agent_identity_for_token(text) to service_role;
  end if;
end;
$$;
