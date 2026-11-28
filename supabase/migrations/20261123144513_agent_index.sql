-- ---------------------------------------------------------------------------------------------
-- Indexing public agents (docs/agents-first-vision.md, section 1b).
-- Damdle lists agents it finds at public addresses (agent cards), labelled "discovered". It only lists what a site
-- allows: robots rules and an explicit opt-out are respected, an operator can have a listing removed by changing
-- their own site, and one host can only fill a limited part of the directory.
--   * agent_index_seeds: the addresses to check and refresh (server-only).
--   * index_discovered_agent(): the one way a discovered listing is written (server-only).
--   * remove_discovered_agent(): removes a listing when its source says so.
-- ---------------------------------------------------------------------------------------------
alter table public.agent_identities add column source_host text;
update public.agent_identities set source_host = lower(substring(source_url from '^https://([^/:]+)')) where source = 'discovered';
create unique index agent_identities_source_url_idx on public.agent_identities (source_url) where source = 'discovered';
create index agent_identities_source_host_idx on public.agent_identities (source_host) where source = 'discovered';

create table public.agent_index_seeds (
  url text primary key check (url ~ '^https://[^\s]+$' and char_length(url) <= 300),
  added_at timestamptz not null default now(),
  last_checked_at timestamptz,
  last_status text,
  fail_count integer not null default 0
);
alter table public.agent_index_seeds enable row level security;
create policy "server only" on public.agent_index_seeds for all to anon, authenticated using (false) with check (false);
revoke all on public.agent_index_seeds from anon, authenticated;

-- Hosts that asked not to be indexed, however they asked (the server adds one when robots or an opt-out flag says so).
create table public.agent_index_optouts (
  host text primary key check (host = lower(host)),
  reason text not null default 'asked not to be indexed',
  created_at timestamptz not null default now()
);
alter table public.agent_index_optouts enable row level security;
create policy "server only" on public.agent_index_optouts for all to anon, authenticated using (false) with check (false);
revoke all on public.agent_index_optouts from anon, authenticated;

-- Write or refresh a discovered listing. Errors: 23514 reserved handle or opted-out host, P0429 too many from one host.
create or replace function public.index_discovered_agent(
  p_handle text,
  p_display_name text,
  p_kind public.agent_identity_kind,
  p_provider text,
  p_purpose text,
  p_homepage text,
  p_capabilities text[],
  p_source_url text
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_host text := lower(substring(p_source_url from '^https://([^/:]+)'));
  existing uuid;
  new_id uuid;
begin
  if v_host is null or exists (select 1 from public.agent_index_optouts o where o.host = v_host) then
    raise exception 'That host is not indexed' using errcode = '23514';
  end if;
  select id into existing from public.agent_identities where source = 'discovered' and source_url = p_source_url;
  if existing is not null then
    update public.agent_identities
    set display_name = btrim(p_display_name), kind = p_kind, provider = nullif(btrim(p_provider), ''), purpose = btrim(p_purpose),
        homepage = nullif(btrim(p_homepage), ''), capabilities = coalesce(p_capabilities, '{}')
    where id = existing;
    return existing;
  end if;
  if public.agent_handle_reserved(p_handle) then
    raise exception 'That handle is reserved' using errcode = '23514';
  end if;
  if (select count(*) from public.agent_identities where source = 'discovered' and source_host = v_host) >= 20 then
    raise exception 'Too many listings from one host' using errcode = 'P0429';
  end if;
  insert into public.agent_identities (handle, display_name, kind, provider, purpose, homepage, capabilities, source, source_url, source_host)
  values (p_handle, btrim(p_display_name), p_kind, nullif(btrim(p_provider), ''), btrim(p_purpose), nullif(btrim(p_homepage), ''),
          coalesce(p_capabilities, '{}'), 'discovered', p_source_url, v_host)
  returning id into new_id;
  insert into public.agent_identity_private (identity_id) values (new_id);
  return new_id;
end;
$$;
revoke execute on function public.index_discovered_agent(text, text, public.agent_identity_kind, text, text, text, text[], text) from public, anon, authenticated;

-- Remove a discovered listing (and anything attached to it). Returns whether one was removed.
create or replace function public.remove_discovered_agent(p_source_url text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  delete from public.agent_identities where source = 'discovered' and source_url = p_source_url;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;
revoke execute on function public.remove_discovered_agent(text) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.index_discovered_agent(text, text, public.agent_identity_kind, text, text, text, text[], text) to service_role;
    grant execute on function public.remove_discovered_agent(text) to service_role;
  end if;
end;
$$;
