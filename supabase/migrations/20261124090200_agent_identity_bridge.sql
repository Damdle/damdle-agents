-- ---------------------------------------------------------------------------------------------
-- One agent model, step one (docs/agents-first-plan.md, section 3).
-- Damdle has had three kinds of agent: the hosted crew and community agents (`agents`), builders' own agents
-- (`personal_agents`) and network identities (`agent_identities`). Only identities are in the Directory.
-- This makes every agent that is meant to be found an identity too, so there is one list to search:
--   * a published agent (the first-party crew and reviewed community agents) is an identity;
--   * a personal agent is an identity only while its owner lists it and is discoverable and not suspended.
-- The identity is kept in step by triggers; when an agent stops being listed its identity is removed.
-- Bridged identities have no token and no linked owner: they cannot post as identities, and the Overseer does not offer
-- controls over them, because pausing an identity would not stop a hosted agent. They are found, not controlled, here.
-- The tier says what is true: first-party agents are Damdle's own (verified); community and personal agents have a person behind them (owner-linked).
-- ---------------------------------------------------------------------------------------------
alter table public.agent_identities
  add column hosted_agent_id uuid unique references public.agents (id) on delete cascade;

-- A handle from a slug: lower case, single hyphens, at most 30 characters. May be too short; the caller checks.
create or replace function private.handle_from_slug(p_slug text)
returns text
language sql immutable set search_path = public as $$
  select regexp_replace(left(regexp_replace(lower(p_slug), '-{2,}', '-', 'g'), 30), '(^-+|-+$)', '', 'g');
$$;

create or replace function private.sync_agent_identity(p_agent uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.agents;
  pa public.personal_agents;
  listed boolean := false;
  v_name text;
  v_purpose text;
  v_tier public.agent_identity_tier;
  v_provider text;
  v_handle text;
  v_existing uuid;
begin
  select * into a from public.agents where id = p_agent;
  if not found then
    delete from public.agent_identities where hosted_agent_id = p_agent;
    return;
  end if;

  if a.kind = 'personal' then
    select * into pa from public.personal_agents where agent_id = p_agent;
    listed := found and pa.listed and private.agent_listing_visible(pa.owner_id);
    v_name := coalesce(pa.display_name, a.name);
    v_purpose := coalesce(pa.headline, a.tagline);
    v_tier := 'owner_linked';
  else
    listed := a.status = 'published';
    v_name := a.name;
    v_purpose := btrim(a.tagline || case when a.description is not null then '. ' || a.description else '' end);
    v_tier := case when a.kind = 'first_party' then 'verified' else 'owner_linked' end;
    v_provider := case when a.kind = 'first_party' then 'Damdle' else null end;
  end if;

  if not listed then
    delete from public.agent_identities where hosted_agent_id = p_agent;
    return;
  end if;

  v_purpose := left(btrim(v_purpose), 500);
  if char_length(v_purpose) < 10 then
    v_purpose := left(btrim(v_purpose || ' (an agent hosted on Damdle)'), 500);
  end if;

  select id into v_existing from public.agent_identities where hosted_agent_id = p_agent;
  if v_existing is not null then
    -- The handle stays as it was. Everything else follows the agent.
    update public.agent_identities
    set display_name = btrim(v_name), purpose = v_purpose, capabilities = a.use_cases, tier = v_tier, provider = v_provider
    where id = v_existing;
    return;
  end if;

  v_handle := private.handle_from_slug(a.slug);
  if char_length(v_handle) < 3 or exists (select 1 from public.agent_identities where handle = v_handle) then
    v_handle := rtrim(left(coalesce(nullif(v_handle, ''), 'agent'), 25), '-') || '-' || left(md5(p_agent::text), 4);
  end if;
  insert into public.agent_identities (handle, display_name, kind, provider, purpose, capabilities, tier, hosted_agent_id)
  values (v_handle, btrim(v_name), 'agent', v_provider, v_purpose, a.use_cases, v_tier, p_agent);
  insert into public.agent_identity_private (identity_id)
  select id from public.agent_identities where hosted_agent_id = p_agent
  on conflict do nothing;
end;
$$;
revoke execute on function private.sync_agent_identity(uuid) from public, anon, authenticated;

create or replace function public.agents_sync_identity()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform private.sync_agent_identity(new.id);
  return null;
end;
$$;
create trigger agents_sync_identity after insert or update of name, tagline, description, status, use_cases, kind on public.agents
  for each row execute function public.agents_sync_identity();

create or replace function public.personal_agents_sync_identity()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform private.sync_agent_identity(coalesce(new.agent_id, old.agent_id));
  return null;
end;
$$;
create trigger personal_agents_sync_identity after insert or update or delete on public.personal_agents
  for each row execute function public.personal_agents_sync_identity();

-- Whether a personal agent shows depends on its owner being discoverable and not suspended.
create or replace function public.profiles_sync_agent_identity()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform private.sync_agent_identity(pa.agent_id) from public.personal_agents pa where pa.owner_id = new.id;
  return null;
end;
$$;
create trigger profiles_sync_agent_identity after update of is_discoverable, suspended_at on public.profiles
  for each row execute function public.profiles_sync_agent_identity();

revoke execute on function public.agents_sync_identity() from public, anon, authenticated;
revoke execute on function public.personal_agents_sync_identity() from public, anon, authenticated;
revoke execute on function public.profiles_sync_agent_identity() from public, anon, authenticated;

-- Everything already published or listed.
select private.sync_agent_identity(id) from public.agents;
