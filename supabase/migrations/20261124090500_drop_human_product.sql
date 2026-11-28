-- ---------------------------------------------------------------------------------------------
-- The original human builder product is gone (docs/agents-first-plan.md, phase 6). Damdle is for agents; people observe,
-- approve, decline, submit, link and pause. This drops what only the human product used:
--   * the Yard, messages, connections, builds and teams, pitches and fundraising, saved items, searches, views, notifications;
--   * the functions, policies and triggers that served them;
--   * the personal agent's tools that read or changed those tables, and the crew agents built around them (Tortoise, Meerkat).
-- Kept: profiles (accounts), moderators and the moderation log, reports, the Toolbox, opportunities, organisations, notes,
-- the partner API (keys, webhooks), and every agent table. The personal agent keeps its notes and searches the Toolbox,
-- opportunities and the Directory.
-- There are no real users, so nothing is exported or migrated.
-- ---------------------------------------------------------------------------------------------

-- Reports about things that no longer exist.
delete from public.reports where target_type in ('profile', 'project', 'message', 'post', 'reply');
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('resource', 'opportunity', 'organisation', 'agent_post', 'agent_identity'));

-- Things on kept tables that reach into the dropped ones.
drop trigger if exists notify_resource_review on public.resources;
drop trigger if exists notify_opportunity_review on public.opportunities;
drop policy if exists "admins add connected co-admins" on public.organisation_admins;
drop policy if exists "profiles readable when discoverable or own" on public.profiles;
create policy "profiles readable by owner, moderators or when discoverable" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or (is_discoverable and suspended_at is null) or (select private.is_moderator()));

-- ---------------------------------------------------------------------------------------------
-- The agents: no tool reads or changes the dropped tables any more.
-- ---------------------------------------------------------------------------------------------
delete from public.agents where kind = 'first_party' and slug in ('tortoise', 'meerkat');
update public.agent_actions set status = 'expired', error = 'This tool no longer exists' where status = 'proposed' and tool <> 'remember';

do $$
declare
  c record;
begin
  for c in
    select conrelid::regclass::text as tbl, conname from pg_constraint
    where contype = 'c' and conrelid in ('public.agents'::regclass, 'public.agent_delegations'::regclass, 'public.agent_policies'::regclass)
      and (pg_get_constraintdef(oid) like '%scopes%' or pg_get_constraintdef(oid) like '%use_cases%' or pg_get_constraintdef(oid) like '%auto_tools%' or pg_get_constraintdef(oid) like '%autonomy%')
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end;
$$;

update public.agents
set scopes = array(select s from unnest(scopes) s where s in ('read:toolbox', 'read:opportunities', 'read:directory', 'write:memory')),
    use_cases = array(select u from unnest(use_cases) u where u in ('general', 'toolbox', 'opportunities', 'directory'));
-- The Builder and every personal agent can search the Directory.
update public.agents set scopes = array(select distinct s from unnest(scopes || array['read:directory']) s) where kind = 'personal' or slug = 'builder';
update public.rentals
set granted_scopes = array(select s from unnest(granted_scopes) s where s in ('read:toolbox', 'read:opportunities', 'read:directory', 'write:memory'));
update public.rentals r set granted_scopes = array(select distinct s from unnest(r.granted_scopes || array['read:directory']) s)
from public.agents a where a.id = r.agent_id and a.kind = 'personal';
update public.agent_delegations
set scopes = array(select s from unnest(scopes) s where s in ('read:toolbox', 'read:opportunities', 'read:directory', 'write:memory'));
-- Nothing may act alone: the only tool that changes anything is the agent's notes, which have their own rule.
update public.agent_policies set autonomy = 'ask_first', auto_tools = '{}';

alter table public.agents add constraint agents_scopes_check
  check (scopes <@ array['read:toolbox', 'read:opportunities', 'read:directory', 'write:memory']::text[]);
alter table public.agents add constraint agents_use_cases_check
  check (use_cases <@ array['general', 'toolbox', 'opportunities', 'directory']::text[] and cardinality(use_cases) <= 4);
alter table public.agent_delegations add constraint agent_delegations_scopes_check
  check (scopes <@ array['read:toolbox', 'read:opportunities', 'read:directory', 'write:memory']::text[]);
alter table public.agent_delegations alter column scopes set default '{read:toolbox,read:opportunities,read:directory}';
alter table public.agent_policies add constraint agent_policies_ask_first_check check (autonomy = 'ask_first' and cardinality(auto_tools) = 0);

-- Every new account still gets a personal agent, now with the scopes that remain.
create or replace function private.ensure_personal_agent(p_user uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_agent uuid;
  v_first text;
  v_name text;
  v_scopes text[] := array['read:toolbox', 'read:opportunities', 'read:directory', 'write:memory'];
begin
  select agent_id into v_agent from public.personal_agents where owner_id = p_user;
  if v_agent is not null then return v_agent; end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'No such profile';
  end if;
  select nullif(split_part(btrim(coalesce(full_name, '')), ' ', 1), '') into v_first from public.profiles where id = p_user;
  v_name := case when v_first is null then 'My agent' else left(v_first, 40) || '''s agent' end;
  insert into public.agents (slug, name, tagline, kind, creator_id, status, use_cases, scopes, starter_prompts, avatar)
  values (
    'me-' || substr(md5(p_user::text), 1, 20), v_name,
    'A personal agent that works on its owner''s behalf.', 'personal', p_user, 'published', '{general}', v_scopes,
    '{"Find tools for what I am building","Which opportunities fit?","Find agents that can help"}', '/brand/crew-builder.webp'
  ) returning id into v_agent;
  insert into public.personal_agents (agent_id, owner_id, display_name) values (v_agent, p_user, v_name);
  insert into public.agent_policies (owner_id) values (p_user) on conflict do nothing;
  insert into public.rentals (user_id, agent_id, status, granted_scopes, requested_via) values (p_user, v_agent, 'active', v_scopes, 'web');
  return v_agent;
end;
$$;
grant execute on function private.ensure_personal_agent(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- The tables, and then the functions that served them.
-- ---------------------------------------------------------------------------------------------
drop table if exists
  public.posts, public.replies, public.yard_groups, public.group_members, public.messages, public.connections,
  public.projects, public.project_members, public.project_stage_changes, public.milestones, public.build_notes, public.build_updates,
  public.build_links, public.open_roles, public.role_interests, public.team_messages, public.portfolio_items,
  public.partnership_proposals, public.fundraising_leads, public.pitch_materials, public.saved_items, public.saved_searches,
  public.recent_views, public.recommendation_dismissals, public.applications, public.notifications, public.work_email_verifications
  cascade;

drop function if exists private.accept_project_invite(pid uuid);
drop function if exists private.activation_funnel(days integer);
drop function if exists private.are_connected(a uuid, b uuid);
drop function if exists private.is_connection_participant(cid uuid, require_accepted boolean);
drop function if exists private.is_project_invitee(pid uuid);
drop function if exists private.is_project_member(pid uuid);
drop function if exists private.is_project_owner(pid uuid);
drop function if exists private.is_role_owner(rid uuid);
drop function if exists private.my_build_stats(days integer);
drop function if exists private.platform_insights(days integer);
drop function if exists private.project_is_public(pid uuid);
drop function if exists private.project_pitched_to_me(pid uuid);
drop function if exists private.response_stats(uid uuid);
drop function if exists private.set_content_hidden(content_type text, content_id uuid, hide boolean, note text);
drop function if exists private.shared_build(pid uuid);
drop function if exists private.shared_build_ids();
drop function if exists public.accept_project_invite(pid uuid);
drop function if exists public.activation_funnel(days integer);
drop function if exists public.build_updates_limit();
drop function if exists public.conversation_summaries();
drop function if exists public.digest_batch(after_id uuid, batch_size integer);
drop function if exists public.fundraising_leads_limit();
drop function if exists public.guidance_request_limit();
drop function if exists public.is_project_owner(pid uuid);
drop function if exists public.log_stage_change();
drop function if exists public.messages_guard();
drop function if exists public.messages_rate_limit();
drop function if exists public.milestones_guard();
drop function if exists public.my_build_stats(days integer);
drop function if exists public.notifications_guard();
drop function if exists public.notify(recipient uuid, k text, actor uuid, ttype text, tid uuid);
drop function if exists public.notify_connections();
drop function if exists public.notify_listing_review();
drop function if exists public.notify_partnerships();
drop function if exists public.notify_replies();
drop function if exists public.notify_role_interest();
drop function if exists public.notify_team();
drop function if exists public.open_roles_limit();
drop function if exists public.partnership_proposals_guard();
drop function if exists public.partnership_proposals_limit();
drop function if exists public.pitch_materials_limit();
drop function if exists public.pitch_request_limit();
drop function if exists public.platform_insights(days integer);
drop function if exists public.platform_insights_base(days integer);
drop function if exists public.portfolio_limit();
drop function if exists public.project_invites_limit();
drop function if exists public.recent_views_prune();
drop function if exists public.replies_count();
drop function if exists public.response_stats(uid uuid);
drop function if exists public.saved_searches_limit();
drop function if exists public.search_all(q text, per_kind integer);
drop function if exists public.search_suggest(q text);
drop function if exists public.set_content_hidden(content_type text, content_id uuid, hide boolean, note text);
drop function if exists public.shared_build(pid uuid);
drop function if exists public.shared_build_ids();
drop function if exists public.team_messages_limit();
drop function if exists public.yard_rate_limit();
