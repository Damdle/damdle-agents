-- ---------------------------------------------------------------------------------------------
-- The registry import skips an address that is already listed, so one server is not shown under several names.
-- Otherwise unchanged from 20261128090000_registry_import.
-- ---------------------------------------------------------------------------------------------
create index agent_tools_endpoint_idx on public.agent_tools (endpoint);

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
    continue when exists (select 1 from public.agent_tools a where a.endpoint = t->>'endpoint' and a.external_name is distinct from v_name
                            and (a.origin = 'site' or a.hidden_at is null));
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
