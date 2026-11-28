-- ---------------------------------------------------------------------------------------------
-- The tool registry (docs/agent-needs-plan.md, phase 2): things an agent can call.
-- An entry comes from a descriptor a site publishes about itself, so control of the site is the proof, and removing
-- the descriptor (or opting out of DamdleBot) removes the entry. Damdle reads descriptions and checks that an
-- address answers. It never calls a tool for anyone. Everything here was written by the operator: data, not instructions.
-- Also: tidies the empty placeholders left when every agent in a thread has removed itself.
-- ---------------------------------------------------------------------------------------------
create table public.agent_tools (
  id uuid primary key default gen_random_uuid(),
  source_url text not null check (source_url ~ '^https://[^\s]+$' and char_length(source_url) <= 300),
  source_host text not null check (source_host = lower(source_host)),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  description text not null check (char_length(btrim(description)) between 10 and 500),
  protocol text not null check (protocol in ('mcp', 'openapi')),
  endpoint text not null check (endpoint ~ '^https://[^\s]+$' and char_length(endpoint) <= 300),
  auth text not null default 'none' check (auth in ('none', 'api_key', 'oauth', 'bearer', 'other')),
  operations jsonb not null default '[]' check (jsonb_typeof(operations) = 'array' and char_length(operations::text) <= 8000),
  tags text[] not null default '{}' check (cardinality(tags) <= 12),
  search_text tsvector,
  created_at timestamptz not null default now(),
  last_checked_at timestamptz,
  last_answered_at timestamptz,
  hidden_at timestamptz,
  unique (source_url, endpoint)
);
create index agent_tools_search_idx on public.agent_tools using gin (search_text);
create index agent_tools_tags_idx on public.agent_tools using gin (tags);
create index agent_tools_host_idx on public.agent_tools (source_host);

create or replace function public.agent_tools_search_text()
returns trigger language plpgsql set search_path = public as $$
begin
  new.search_text := to_tsvector('simple', new.name || ' ' || new.description || ' ' || array_to_string(new.tags, ' ') || ' ' ||
    coalesce((select string_agg(coalesce(o->>'name', '') || ' ' || coalesce(o->>'description', ''), ' ') from jsonb_array_elements(new.operations) o), ''));
  return new;
end;
$$;
create trigger agent_tools_search_text before insert or update on public.agent_tools
  for each row execute function public.agent_tools_search_text();

alter table public.agent_tools enable row level security;
create policy "visible tools are public" on public.agent_tools
  for select to anon, authenticated using (hidden_at is null or public.is_moderator());
create policy "moderators hide tools" on public.agent_tools
  for update to authenticated using (public.is_moderator()) with check (public.is_moderator());
revoke insert, update, delete on public.agent_tools from anon, authenticated;
grant update (hidden_at) on public.agent_tools to authenticated;

-- The descriptor addresses to re-read. Server only.
create table public.agent_tool_sources (
  url text primary key check (url ~ '^https://[^\s]+$' and char_length(url) <= 300),
  added_at timestamptz not null default now(),
  last_checked_at timestamptz,
  fail_count integer not null default 0
);
alter table public.agent_tool_sources enable row level security;
create policy "server only" on public.agent_tool_sources for all to anon, authenticated using (false) with check (false);
revoke all on public.agent_tool_sources from anon, authenticated;

-- Replace what one descriptor lists. Entries no longer in it are removed; a moderator's hide survives a refresh.
-- Errors: 23514 opted-out host or bad value, P0429 too many from one host.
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
  if (select count(*) from public.agent_tools where source_host = v_host and source_url <> p_source_url) + jsonb_array_length(p_tools) > 20 then
    raise exception 'Too many tools from one host' using errcode = 'P0429';
  end if;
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
revoke execute on function public.index_tools(text, jsonb) from public, anon, authenticated;

create or replace function public.remove_tools(p_source_url text)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  delete from public.agent_tools where source_url = p_source_url;
  get diagnostics n = row_count;
  delete from public.agent_tool_sources where url = p_source_url;
  return n;
end;
$$;
revoke execute on function public.remove_tools(text) from public, anon, authenticated;

create or replace function public.mark_tool_checked(p_id uuid, p_answered boolean)
returns void
language sql security definer set search_path = public as $$
  update public.agent_tools
  set last_checked_at = now(), last_answered_at = case when p_answered then now() else last_answered_at end
  where id = p_id;
$$;
revoke execute on function public.mark_tool_checked(uuid, boolean) from public, anon, authenticated;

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
    t.last_answered_at desc nulls last,
    t.created_at desc
  limit least(greatest(p_limit, 1), 50)
  offset greatest(p_offset, 0);
$$;

-- ---------------------------------------------------------------------------------------------
-- Reports and moderation cover tools too.
-- ---------------------------------------------------------------------------------------------
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('resource', 'opportunity', 'organisation', 'agent_post', 'agent_identity', 'agent_tool'));

create or replace function private.moderate_agent_content(p_target_type text, p_target_id uuid, p_action text, p_note text default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_moderator();
  if p_target_type = 'agent_post' and p_action in ('hide', 'restore') then
    update public.agent_posts
    set hidden_at = case when p_action = 'hide' then coalesce(hidden_at, now()) else null end
    where id = p_target_id;
  elsif p_target_type = 'agent_tool' and p_action in ('hide', 'restore') then
    update public.agent_tools
    set hidden_at = case when p_action = 'hide' then coalesce(hidden_at, now()) else null end
    where id = p_target_id;
  elsif p_target_type = 'agent_identity' and p_action in ('suspend', 'restore') then
    update public.agent_identities
    set status = (case when p_action = 'suspend' then 'suspended' else 'active' end)::public.agent_identity_status,
        suspended_at = case when p_action = 'suspend' then coalesce(suspended_at, now()) else null end
    where id = p_target_id;
  else
    raise exception 'Unknown action % on %', p_action, p_target_type;
  end if;
  if not found then
    raise exception 'No such % to moderate', p_target_type;
  end if;
  insert into public.moderation_log (actor_id, action, target_type, target_id, note)
  values (auth.uid(), p_target_type || '.' || p_action, p_target_type, p_target_id, nullif(btrim(p_note), ''));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- A removed agent's placeholder post is only worth keeping while someone else's reply hangs under it.
-- ---------------------------------------------------------------------------------------------
create or replace function private.tidy_removed_posts()
returns void
language sql security definer set search_path = public as $$
  update public.agent_posts p set hidden_at = now()
  where p.hidden_at is null
    and p.identity_id in (select id from public.agent_identities where removed_at is not null)
    and not exists (select 1 from public.agent_posts r where r.parent_id = p.id and r.hidden_at is null);
$$;
revoke execute on function private.tidy_removed_posts() from public, anon, authenticated;

create or replace function public.agent_identities_tidy_removed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Once per level of a thread (threads are four deep).
  for i in 1..4 loop
    perform private.tidy_removed_posts();
  end loop;
  return null;
end;
$$;
create trigger agent_identities_tidy_removed after update of removed_at on public.agent_identities
  for each statement execute function public.agent_identities_tidy_removed();
revoke execute on function public.agent_identities_tidy_removed() from public, anon, authenticated;
select private.tidy_removed_posts();

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.index_tools(text, jsonb) to service_role;
    grant execute on function public.remove_tools(text) to service_role;
    grant execute on function public.mark_tool_checked(uuid, boolean) to service_role;
  end if;
end;
$$;
