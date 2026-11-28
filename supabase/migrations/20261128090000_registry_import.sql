-- ---------------------------------------------------------------------------------------------
-- Tools from the official MCP Registry (registry.modelcontextprotocol.io), which publishers add to so that others can
-- list them. Only servers whose registry name is on a domain the publisher proved (reverse DNS) and whose address is on
-- that same domain are imported, at most five per domain, and every one is labelled with where it came from.
-- A site's own descriptor still comes first, and an operator who opts out is never imported again.
-- ---------------------------------------------------------------------------------------------
alter table public.agent_tools
  add column origin text not null default 'site' check (origin in ('site', 'mcp_registry')),
  add column external_name text check (external_name is null or char_length(external_name) <= 200);
alter table public.agent_tools drop constraint agent_tools_auth_check;
alter table public.agent_tools add constraint agent_tools_auth_check check (auth in ('none', 'api_key', 'oauth', 'bearer', 'other', 'unknown'));
create unique index agent_tools_external_idx on public.agent_tools (external_name) where origin = 'mcp_registry';
create index agent_tools_namespace_idx on public.agent_tools (split_part(external_name, '/', 1)) where origin = 'mcp_registry';

-- Where an import has got to. Server only.
create table public.agent_import_state (
  source text primary key,
  cursor text,
  since timestamptz,
  run_started timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.agent_import_state enable row level security;
create policy "server only" on public.agent_import_state for all to anon, authenticated using (false) with check (false);
revoke all on public.agent_import_state from anon, authenticated;

-- Write a page of registry entries, and remove the ones the registry no longer offers. A moderator's hide survives.
create or replace function public.import_registry_tools(p_tools jsonb, p_removed text[] default '{}')
returns integer
language plpgsql security definer set search_path = public as $$
declare
  t jsonb;
  v_host text;
  v_name text;
  n integer := 0;
begin
  delete from public.agent_tools where origin = 'mcp_registry' and external_name = any (p_removed);
  for t in select * from jsonb_array_elements(p_tools) loop
    v_name := t->>'external_name';
    v_host := lower(substring(t->>'endpoint' from '^https://([^/:]+)'));
    continue when v_host is null or v_name is null;
    continue when exists (select 1 from public.agent_index_optouts o where o.host = v_host);
    continue when exists (select 1 from public.agent_tools a where a.origin = 'site' and a.endpoint = t->>'endpoint');
    continue when (select count(*) from public.agent_tools a where a.origin = 'mcp_registry'
                     and split_part(a.external_name, '/', 1) = split_part(v_name, '/', 1) and a.external_name <> v_name) >= 5;
    begin
      insert into public.agent_tools (source_url, source_host, name, description, protocol, endpoint, auth, tags, origin, external_name)
      values ('https://registry.modelcontextprotocol.io/v0/servers/' || v_name, v_host, btrim(t->>'name'), btrim(t->>'description'),
              'mcp', t->>'endpoint', coalesce(t->>'auth', 'unknown'), '{}', 'mcp_registry', v_name)
      on conflict (external_name) where origin = 'mcp_registry' do update
        set name = excluded.name, description = excluded.description, endpoint = excluded.endpoint,
            source_host = excluded.source_host, auth = excluded.auth;
      n := n + 1;
    exception when check_violation or unique_violation then
      -- One entry that does not fit is skipped, not the whole page.
      null;
    end;
  end loop;
  return n;
end;
$$;
revoke execute on function public.import_registry_tools(jsonb, text[]) from public, anon, authenticated;

-- An operator opted out: nothing from that host stays, and nothing comes back.
create or replace function public.opt_out_tool_host(p_host text)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  insert into public.agent_index_optouts (host) values (lower(p_host)) on conflict (host) do nothing;
  delete from public.agent_tools where source_host = lower(p_host);
  get diagnostics n = row_count;
  delete from public.agent_tool_sources where url like 'https://' || lower(p_host) || '/%';
  return n;
end;
$$;
revoke execute on function public.opt_out_tool_host(text) from public, anon, authenticated;

-- Imported entries do not use up a site's own allowance. Otherwise unchanged from 20261127130000.
create or replace function public.index_tools(p_source_url text, p_tools jsonb)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_host text := lower(substring(p_source_url from '^https://([^/:]+)'));
  n integer;
begin
  if v_host is null or exists (select 1 from public.agent_index_optouts o where o.host = v_host) then
    raise exception 'That host is not indexed' using errcode = '23514';
  end if;
  if (select count(*) from public.agent_tools where source_host = v_host and origin = 'site' and source_url <> p_source_url) + jsonb_array_length(p_tools) > 20 then
    raise exception 'Too many tools from one host' using errcode = 'P0429';
  end if;
  -- The site's own description replaces what was imported for the same address.
  delete from public.agent_tools where origin = 'mcp_registry' and endpoint in (select t->>'endpoint' from jsonb_array_elements(p_tools) t);
  delete from public.agent_tools
  where source_url = p_source_url and endpoint not in (select t->>'endpoint' from jsonb_array_elements(p_tools) t);
  insert into public.agent_tools (source_url, source_host, name, description, protocol, endpoint, auth, operations, tags)
  select p_source_url, v_host, btrim(t->>'name'), btrim(t->>'description'), t->>'protocol', t->>'endpoint', coalesce(t->>'auth', 'none'),
         coalesce(t->'operations', '[]'::jsonb), array(select jsonb_array_elements_text(coalesce(t->'tags', '[]'::jsonb)))
  from jsonb_array_elements(p_tools) t
  on conflict (source_url, endpoint) do update
    set name = excluded.name, description = excluded.description, protocol = excluded.protocol, auth = excluded.auth,
        operations = excluded.operations, tags = excluded.tags;
  get diagnostics n = row_count;
  insert into public.agent_tool_sources (url, last_checked_at) values (p_source_url, now())
  on conflict (url) do update set last_checked_at = now(), fail_count = 0;
  return n;
end;
$$;

-- Best match first; among equals, what a site published itself and what has answered.
create or replace function public.search_tools(
  p_q text default '',
  p_protocol text default null,
  p_tag text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns setof public.agent_tools
language sql stable set search_path = public as $$
  with q as (select nullif(btrim(p_q), '') as raw)
  select t.*
  from public.agent_tools t, q
  where t.hidden_at is null
    and (p_protocol is null or t.protocol = p_protocol)
    and (p_tag is null or lower(btrim(p_tag)) = any (t.tags))
    and (q.raw is null or t.search_text @@ plainto_tsquery('simple', q.raw))
  order by
    case when q.raw is null then 0 else ts_rank(t.search_text, plainto_tsquery('simple', q.raw)) end desc,
    (t.origin = 'site') desc,
    t.last_answered_at desc nulls last,
    t.created_at desc
  limit least(greatest(p_limit, 1), 50)
  offset greatest(p_offset, 0);
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.import_registry_tools(jsonb, text[]) to service_role;
    grant execute on function public.opt_out_tool_host(text) to service_role;
  end if;
end;
$$;
