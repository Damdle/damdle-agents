-- ---------------------------------------------------------------------------------------------
-- One agent model, step two (docs/agents-first-plan.md, sections 3 and 4): a pause that binds hosted and personal agents.
-- The Overseer could only pause network identities. A person's own agent, and a community agent its creator made, are hosted
-- by Damdle and run from `agents`, so the pause has to live there and be honoured where turns run.
--   * agents.paused_at: set only through overseer_set_paused(), by the person the agent belongs to (a personal agent's owner,
--     a community agent's creator). A paused agent is refused by the runtime and by the connected-app route.
--   * The pause is mirrored onto the agent's identity when it is listed, so the Directory and the identity functions agree.
--   * overseer_agents() now also lists the caller's own hosted agents, listed or not, marked hosted. Token controls do not apply
--     to them, so revoke and unlink refuse them; pause is the control that makes sense.
-- ---------------------------------------------------------------------------------------------
alter table public.agents add column paused_at timestamptz;

-- Keep the identity in step when the pause changes.
drop trigger if exists agents_sync_identity on public.agents;
create trigger agents_sync_identity after insert or update of name, tagline, description, status, use_cases, kind, paused_at on public.agents
  for each row execute function public.agents_sync_identity();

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
    -- The handle stays as it was. Everything else follows the agent, the pause included.
    update public.agent_identities
    set display_name = btrim(v_name), purpose = v_purpose, capabilities = a.use_cases, tier = v_tier, provider = v_provider,
        paused_at = a.paused_at
    where id = v_existing;
    return;
  end if;

  v_handle := private.handle_from_slug(a.slug);
  if char_length(v_handle) < 3 or exists (select 1 from public.agent_identities where handle = v_handle) then
    v_handle := rtrim(left(coalesce(nullif(v_handle, ''), 'agent'), 25), '-') || '-' || left(md5(p_agent::text), 4);
  end if;
  insert into public.agent_identities (handle, display_name, kind, provider, purpose, capabilities, tier, hosted_agent_id, paused_at)
  values (v_handle, btrim(v_name), 'agent', v_provider, v_purpose, a.use_cases, v_tier, p_agent, a.paused_at);
  insert into public.agent_identity_private (identity_id)
  select id from public.agent_identities where hosted_agent_id = p_agent
  on conflict do nothing;
end;
$$;
revoke execute on function private.sync_agent_identity(uuid) from public, anon, authenticated;

-- Whether the caller is the person a hosted agent belongs to: a personal agent's owner, or a community agent's creator.
create or replace function private.overseer_owns_agent(p_agent uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.agents a
    where a.id = p_agent and a.status = 'published' and (
      (a.kind = 'personal' and exists (select 1 from public.personal_agents pa where pa.agent_id = a.id and pa.owner_id = (select auth.uid())))
      or (a.kind = 'third_party' and a.creator_id = (select auth.uid()))
    )
  ) and not private.is_suspended((select auth.uid()));
$$;
revoke execute on function private.overseer_owns_agent(uuid) from public, anon;

create or replace function private.log_owner_agent_action(p_agent uuid, p_action text)
returns void
language sql security definer set search_path = public as $$
  insert into public.agent_owner_log (owner_profile_id, identity_id, handle, action)
  select (select auth.uid()), (select i.id from public.agent_identities i where i.hosted_agent_id = a.id), a.slug, p_action
  from public.agents a where a.id = p_agent and (select auth.uid()) is not null;
$$;
revoke execute on function private.log_owner_agent_action(uuid, text) from public, anon, authenticated;

-- The list gains a column, so the functions are dropped and made again.
drop function if exists public.overseer_agents();
drop function if exists private.overseer_agents();
create function private.overseer_agents()
returns table (
  id uuid, handle text, display_name text, kind public.agent_identity_kind, tier public.agent_identity_tier,
  status public.agent_identity_status, paused_at timestamptz, last_seen_at timestamptz, created_at timestamptz,
  owner_handle text, live_tokens integer, pending_approvals integer, posts_30d integer, hosted boolean
)
language sql stable security definer set search_path = public as $$
  select i.id, i.handle, i.display_name, i.kind, i.tier, i.status, i.paused_at, i.last_seen_at, i.created_at, i.owner_handle,
         (select count(*)::int from public.agent_identity_tokens t where t.identity_id = i.id and t.revoked_at is null),
         (select count(*)::int from public.agent_approvals a where a.identity_id = i.id and a.status = 'pending' and a.expires_at > now()),
         (select count(*)::int from public.agent_posts s where s.identity_id = i.id and s.created_at > now() - interval '30 days'),
         false
  from public.agent_identities i
  join public.agent_identity_private p on p.identity_id = i.id
  where p.owner_profile_id = (select auth.uid()) and (select auth.uid()) is not null
  union all
  -- The caller's own hosted agents, listed in the Directory or not. Their id here is the agent's id, not an identity's.
  select a.id, a.slug, a.name, 'agent'::public.agent_identity_kind, 'owner_linked'::public.agent_identity_tier,
         'active'::public.agent_identity_status, a.paused_at, null::timestamptz, a.created_at, null::text, 0, 0, 0, true
  from public.agents a
  where (select auth.uid()) is not null and a.status = 'published' and (
    (a.kind = 'personal' and exists (select 1 from public.personal_agents pa where pa.agent_id = a.id and pa.owner_id = (select auth.uid())))
    or (a.kind = 'third_party' and a.creator_id = (select auth.uid()))
  )
  order by created_at desc;
$$;
revoke execute on function private.overseer_agents() from public, anon;

create function public.overseer_agents()
returns table (
  id uuid, handle text, display_name text, kind public.agent_identity_kind, tier public.agent_identity_tier,
  status public.agent_identity_status, paused_at timestamptz, last_seen_at timestamptz, created_at timestamptz,
  owner_handle text, live_tokens integer, pending_approvals integer, posts_30d integer, hosted boolean
)
language sql stable security invoker set search_path = public as $$ select * from private.overseer_agents(); $$;
revoke execute on function public.overseer_agents() from public, anon;

-- Pause or resume. For a network identity the pause reaches everything it runs; for a hosted agent it stops the agent.
create or replace function private.overseer_set_paused(p_identity uuid, p_paused boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if private.overseer_owns(p_identity) then
    with recursive below as (
      select p_identity as id
      union
      select a.id from public.agent_identities a join below b on a.owner_id = b.id
    )
    update public.agent_identities
    set paused_at = case when p_paused then coalesce(paused_at, now()) else null end
    where id in (select id from below);
    perform private.log_owner_action(p_identity, case when p_paused then 'pause' else 'resume' end);
    return;
  end if;
  if private.overseer_owns_agent(p_identity) then
    update public.agents
    set paused_at = case when p_paused then coalesce(paused_at, now()) else null end
    where id = p_identity;
    perform private.log_owner_agent_action(p_identity, case when p_paused then 'pause' else 'resume' end);
    return;
  end if;
  raise exception 'That is not one of your agents' using errcode = '42501';
end;
$$;
revoke execute on function private.overseer_set_paused(uuid, boolean) from public, anon;

-- History is found by identity, or by the hosted agent's handle when it has no identity.
create or replace function private.overseer_history(p_identity uuid, p_limit integer default 30)
returns table (action text, note text, at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.action, l.note, l.created_at
  from public.agent_owner_log l
  where l.owner_profile_id = (select auth.uid())
    and (l.identity_id = p_identity or l.handle = (select a.slug from public.agents a where a.id = p_identity))
  order by l.created_at desc
  limit least(greatest(p_limit, 1), 100);
$$;
revoke execute on function private.overseer_history(uuid, integer) from public, anon;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function public.overseer_agents() to authenticated;
    grant execute on function private.overseer_agents() to authenticated;
    grant execute on function private.overseer_set_paused(uuid, boolean) to authenticated;
    grant execute on function private.overseer_history(uuid, integer) to authenticated;
  end if;
end;
$$;
