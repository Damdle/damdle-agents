-- Personal agents: every builder has one agent that works on their behalf.
--
-- The agent is an ordinary row in public.agents (kind 'personal'), so conversations, rentals, usage, the
-- audit log and approvals all work as they do for the Crew. What is new here:
--   * personal_agents  the owner's name for it, an optional public listing, and who owns it
--   * agent_policies   how much it may do without asking (enforced here, not only in the app)
--   * agent_memories   notes the owner can read, edit and delete
--   * agent_auto_counters / agent_auto_hit  atomic daily caps on what it does alone
--   * data retention for agent conversations and logs
-- Nothing here lets an agent act with more authority than its owner: every tool still runs as the owner, under
-- row level security.

-- ---------------------------------------------------------------------------------------------
-- Scopes for memory and for answering connection requests. Only the owner's own agents may ask for them.
-- ---------------------------------------------------------------------------------------------
alter table public.agents drop constraint agents_scopes_check;
alter table public.agents add constraint agents_scopes_check
  check (scopes <@ array['read:toolbox', 'read:opportunities', 'read:people', 'read:builds', 'read:my_build', 'read:collection',
                         'draft:message', 'write:save', 'write:milestone', 'write:connection', 'write:post',
                         'write:memory', 'write:respond']::text[]);

-- ---------------------------------------------------------------------------------------------
-- Helpers (private schema, like the other policy helpers)
-- ---------------------------------------------------------------------------------------------
-- An agent can be shown publicly only while its owner is discoverable and not suspended.
create or replace function private.agent_listing_visible(p_owner uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = p_owner and p.is_discoverable)
    and not private.is_suspended(p_owner);
$$;
grant execute on function private.agent_listing_visible(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- personal_agents
-- ---------------------------------------------------------------------------------------------
create table public.personal_agents (
  agent_id uuid primary key references public.agents (id) on delete cascade,
  owner_id uuid not null unique references public.profiles (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 60),
  headline text check (headline is null or char_length(btrim(headline)) between 5 and 140),
  listed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.personal_agents enable row level security;

create or replace function private.personal_agent_listed(p_agent uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.personal_agents pa
    where pa.agent_id = p_agent and pa.listed and private.agent_listing_visible(pa.owner_id)
  );
$$;
grant execute on function private.personal_agent_listed(uuid) to anon, authenticated;

create policy "owners see their agent; listed agents are public" on public.personal_agents
  for select to anon, authenticated using (
    owner_id = (select auth.uid()) or (listed and private.agent_listing_visible(owner_id))
  );
create policy "owners edit their agent" on public.personal_agents
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create or replace function public.personal_agents_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.agent_id is distinct from old.agent_id or new.owner_id is distinct from old.owner_id
       or new.created_at is distinct from old.created_at then
      raise exception 'That cannot be changed';
    end if;
    if new.listed and not old.listed and (
      private.is_suspended(new.owner_id)
      or not exists (select 1 from public.profiles p where p.id = new.owner_id and p.is_discoverable)
    ) then
      raise exception 'Turn on discoverability in your profile before listing your agent';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger personal_agents_guard before update on public.personal_agents
  for each row execute function public.personal_agents_guard();

-- Renaming the agent renames its agent row, which the chat and activity screens read.
create or replace function public.personal_agents_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.display_name is distinct from old.display_name then
    update public.agents set name = new.display_name where id = new.agent_id;
  end if;
  return new;
end;
$$;
create trigger personal_agents_sync after update on public.personal_agents
  for each row execute function public.personal_agents_sync();
revoke execute on function public.personal_agents_sync() from public, anon, authenticated;

-- Deleting an account deletes the agent row too (agents.creator_id would only be set to null).
create or replace function public.personal_agents_cleanup()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.agents where id = old.agent_id;
  return old;
end;
$$;
create trigger personal_agents_cleanup after delete on public.personal_agents
  for each row execute function public.personal_agents_cleanup();
revoke execute on function public.personal_agents_cleanup() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- agent_policies: what the agent may do without asking. The shape is enforced by constraints so a bug in the
-- app cannot turn "ask first" into something looser.
-- ---------------------------------------------------------------------------------------------
create table public.agent_policies (
  owner_id uuid primary key references public.profiles (id) on delete cascade,
  autonomy text not null default 'ask_first' check (autonomy in ('ask_first', 'routine', 'autopilot')),
  auto_tools text[] not null default '{}'
    check (auto_tools <@ array['save_item', 'add_milestone', 'post_to_yard', 'request_connection', 'respond_to_connection']::text[]),
  max_auto_per_day integer not null default 20 check (max_auto_per_day between 0 and 100),
  max_people_per_day integer not null default 5 check (max_people_per_day between 0 and 20),
  paused boolean not null default false,
  updated_at timestamptz not null default now(),
  check (autonomy <> 'ask_first' or cardinality(auto_tools) = 0),
  check (autonomy <> 'routine' or auto_tools <@ array['save_item', 'add_milestone']::text[])
);
alter table public.agent_policies enable row level security;
create policy "owners see their agent's rules" on public.agent_policies
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "owners change their agent's rules" on public.agent_policies
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create or replace function public.agent_policies_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and new.owner_id is distinct from old.owner_id then
    raise exception 'That cannot be changed';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger agent_policies_guard before update on public.agent_policies
  for each row execute function public.agent_policies_guard();

-- ---------------------------------------------------------------------------------------------
-- agent_memories: notes the owner can read, edit and delete. Memory never grants permissions.
-- ---------------------------------------------------------------------------------------------
create table public.agent_memories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('about_me', 'preference', 'goal')),
  body text not null check (char_length(btrim(body)) between 3 and 400),
  source text not null default 'owner' check (source in ('owner', 'agent')),
  created_at timestamptz not null default now()
);
create index agent_memories_owner_idx on public.agent_memories (owner_id, created_at desc);
alter table public.agent_memories enable row level security;
create policy "owners read their agent's memory" on public.agent_memories
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "owners add to their agent's memory" on public.agent_memories
  for insert to authenticated with check (owner_id = (select auth.uid()) and source = 'owner');
create policy "owners edit their agent's memory" on public.agent_memories
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owners delete from their agent's memory" on public.agent_memories
  for delete to authenticated using (owner_id = (select auth.uid()));

create or replace function public.agent_memories_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.agent_memories where owner_id = new.owner_id) >= 100 then
      raise exception 'Your agent has 100 notes. Remove some first.' using errcode = 'P0429';
    end if;
    return new;
  end if;
  if current_user in ('authenticated', 'anon') and (
    new.owner_id is distinct from old.owner_id or new.source is distinct from old.source or new.created_at is distinct from old.created_at
  ) then
    raise exception 'That cannot be changed';
  end if;
  return new;
end;
$$;
create trigger agent_memories_guard before insert or update on public.agent_memories
  for each row execute function public.agent_memories_guard();

-- ---------------------------------------------------------------------------------------------
-- Daily caps on what an agent does without asking. One atomic upsert, so concurrent calls cannot overshoot.
-- ---------------------------------------------------------------------------------------------
create table public.agent_auto_counters (
  owner_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  class text not null check (class in ('any', 'people', 'memory')),
  n integer not null default 0,
  primary key (owner_id, day, class)
);
alter table public.agent_auto_counters enable row level security;
create policy "server only" on public.agent_auto_counters
  for all to anon, authenticated using (false) with check (false);

create or replace function public.agent_auto_hit(p_owner uuid, p_class text, p_max integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v integer;
begin
  if p_max is null or p_max <= 0 then return false; end if;
  insert into public.agent_auto_counters (owner_id, day, class, n)
  values (p_owner, current_date, p_class, 1)
  on conflict (owner_id, day, class) do update set n = public.agent_auto_counters.n + 1
    where public.agent_auto_counters.n < p_max
  returning n into v;
  return v is not null;
end;
$$;
revoke execute on function public.agent_auto_hit(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.agent_auto_hit(uuid, text, integer) to service_role;

-- ---------------------------------------------------------------------------------------------
-- The audit log says who decided: the owner, or the owner's own rules.
-- ---------------------------------------------------------------------------------------------
alter table public.agent_actions
  add column decided_by text check (decided_by in ('owner', 'policy'));

create or replace function public.agent_actions_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.user_id is distinct from old.user_id or new.agent_id is distinct from old.agent_id
    or new.tool is distinct from old.tool or new.tool_version is distinct from old.tool_version
    or new.risk is distinct from old.risk or new.summary is distinct from old.summary
    or new.input is distinct from old.input or new.result is distinct from old.result
    or new.executed_at is distinct from old.executed_at or new.decided_by is distinct from old.decided_by
  ) then
    raise exception 'A proposal can only be declined';
  end if;
  if new.status = 'declined' and old.status = 'proposed' then
    new.decided_at := now();
    if current_user in ('authenticated', 'anon') then new.decided_by := 'owner'; end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Guards: a personal agent belongs to its owner and is managed from its own settings.
-- ---------------------------------------------------------------------------------------------
create or replace function public.agents_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then
    new.updated_at := now();
    return new;
  end if;
  if tg_op = 'UPDATE' and old.kind = 'personal' then
    raise exception 'Your personal agent is changed from its own settings';
  end if;
  -- Memory and answering requests are for a builder's own agent, not for agents made to be shared.
  if new.scopes && array['write:memory', 'write:respond']::text[] then
    raise exception 'Those permissions are only for personal agents';
  end if;
  if tg_op = 'INSERT' then
    if new.avatar is not null then raise exception 'Creators cannot set an avatar'; end if;
    new.review_note := null; new.reviewed_by := null; new.reviewed_at := null; new.version := 1;
    if (select count(*) from public.agents where creator_id = new.creator_id and kind = 'third_party') >= 10 then
      raise exception 'You can have up to 10 agents' using errcode = 'P0429';
    end if;
    return new;
  end if;
  if new.kind is distinct from old.kind or new.creator_id is distinct from old.creator_id
     or new.slug is distinct from old.slug or new.created_at is distinct from old.created_at
     or new.avatar is distinct from old.avatar or new.reviewed_by is distinct from old.reviewed_by
     or new.reviewed_at is distinct from old.reviewed_at or new.review_note is distinct from old.review_note
     or new.version is distinct from old.version then
    raise exception 'That cannot be changed here';
  end if;
  if new.status is distinct from old.status and not (
    (old.status = 'draft' and new.status = 'in_review') or (old.status = 'in_review' and new.status = 'draft')
    or (old.status = 'rejected' and new.status in ('draft', 'in_review'))
    or (old.status = 'published' and new.status in ('draft', 'in_review'))
  ) then
    raise exception 'That status change is not allowed';
  end if;
  -- Changing what a published agent does or asks for sends it back for review.
  if old.status = 'published' and new.status = 'published' and (
    new.name is distinct from old.name or new.tagline is distinct from old.tagline
    or new.description is distinct from old.description or new.use_cases is distinct from old.use_cases
    or new.scopes is distinct from old.scopes or new.starter_prompts is distinct from old.starter_prompts
  ) then
    new.status := 'in_review';
  end if;
  if new.status = 'in_review' and old.status is distinct from 'in_review' then
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.rentals_guard()
returns trigger language plpgsql set search_path = public as $$
declare
  a public.agents;
begin
  select * into a from public.agents where id = new.agent_id;
  -- Nobody, not even the server, can put someone else's personal agent on their own list.
  if tg_op = 'INSERT' and a.kind = 'personal' and new.user_id is distinct from a.creator_id then
    raise exception 'A personal agent belongs to its owner';
  end if;
  if current_user not in ('authenticated', 'anon') then
    new.updated_at := now();
    return new;
  end if;
  if a.id is null then raise exception 'No such agent'; end if;
  if not (new.granted_scopes <@ a.scopes) then
    raise exception 'An agent can only be given scopes it asks for';
  end if;
  if tg_op = 'INSERT' then
    if not (a.status = 'published' or a.creator_id = new.user_id) then
      raise exception 'That agent is not available';
    end if;
    if (select count(*) from public.rentals r join public.agents ag on ag.id = r.agent_id
        where r.user_id = new.user_id and r.status <> 'ended' and ag.kind <> 'personal') >= 20 then
      raise exception 'You have a lot of agents on. End one first.' using errcode = 'P0429';
    end if;
    return new;
  end if;
  if new.user_id is distinct from old.user_id or new.agent_id is distinct from old.agent_id
     or new.created_at is distinct from old.created_at or new.requested_via is distinct from old.requested_via then
    raise exception 'That cannot be changed';
  end if;
  if a.kind = 'personal' and new.status = 'ended' then
    raise exception 'Pause your personal agent instead of ending it';
  end if;
  if new.status is distinct from old.status and not (
    (old.status = 'pending_approval' and new.status in ('active', 'ended'))
    or (old.status = 'active' and new.status in ('paused', 'ended'))
    or (old.status = 'paused' and new.status in ('active', 'ended'))
  ) then
    raise exception 'That status change is not allowed';
  end if;
  if new.status = 'ended' and old.status <> 'ended' then new.ended_at := now(); end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Personal agents are public only when listed; everything else keeps the old rule.
drop policy "published agents are public; creators and moderators see more" on public.agents;
create policy "published agents are public; creators and moderators see more" on public.agents
  for select to anon, authenticated using (
    (status = 'published' and kind <> 'personal')
    or (status = 'published' and kind = 'personal' and private.personal_agent_listed(id))
    or creator_id = (select auth.uid())
    or (select private.is_moderator())
  );

-- ---------------------------------------------------------------------------------------------
-- Provisioning: every profile gets a personal agent, with an active rental that grants everything it asks for.
-- Autonomy still starts at "ask first", so nothing it proposes happens without the owner.
-- ---------------------------------------------------------------------------------------------
create or replace function private.ensure_personal_agent(p_user uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_agent uuid;
  v_first text;
  v_name text;
  v_scopes text[] := array['read:toolbox', 'read:opportunities', 'read:people', 'read:builds', 'read:my_build', 'read:collection',
                           'draft:message', 'write:save', 'write:milestone', 'write:connection', 'write:post',
                           'write:memory', 'write:respond'];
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
    '{"What should I do next?","Find people who could help me","Check my inbox"}', '/brand/crew-builder.webp'
  ) returning id into v_agent;
  insert into public.personal_agents (agent_id, owner_id, display_name) values (v_agent, p_user, v_name);
  insert into public.agent_policies (owner_id) values (p_user) on conflict do nothing;
  insert into public.rentals (user_id, agent_id, status, granted_scopes, requested_via) values (p_user, v_agent, 'active', v_scopes, 'web');
  return v_agent;
end;
$$;
grant execute on function private.ensure_personal_agent(uuid) to authenticated;

-- A failure here must never block someone from creating an account; the app also provisions on first use.
create or replace function public.profiles_personal_agent()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform private.ensure_personal_agent(new.id);
  exception when others then
    raise warning 'Could not create a personal agent for %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;
create trigger profiles_personal_agent after insert on public.profiles
  for each row execute function public.profiles_personal_agent();
revoke execute on function public.profiles_personal_agent() from public, anon, authenticated;

create function public.ensure_my_personal_agent() returns uuid
language sql volatile security invoker set search_path = public as $$ select private.ensure_personal_agent(auth.uid()); $$;
revoke execute on function public.ensure_my_personal_agent() from public, anon;
grant execute on function public.ensure_my_personal_agent() to authenticated;

-- Everyone who already has a profile gets one now.
select private.ensure_personal_agent(id) from public.profiles;

-- ---------------------------------------------------------------------------------------------
-- Retention. Conversations (and the proposals inside them) go after 180 days. Other logs: reads and drafts after 90,
-- proposals that never ran after 30, executed changes after a year. Usage rows after 90. Notes stay until deleted.
-- Run daily by the cron route.
-- ---------------------------------------------------------------------------------------------
create or replace function public.purge_agent_data()
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c integer; a integer; u integer;
begin
  delete from public.agent_conversations where updated_at < now() - interval '180 days';
  get diagnostics c = row_count;
  delete from public.agent_actions
  where (status in ('declined', 'expired', 'failed') and created_at < now() - interval '30 days')
     or (risk in ('read', 'draft') and created_at < now() - interval '90 days')
     or created_at < now() - interval '365 days';
  get diagnostics a = row_count;
  delete from public.agent_usage where created_at < now() - interval '90 days';
  get diagnostics u = row_count;
  delete from public.agent_auto_counters where day < current_date - 3;
  delete from public.agent_token_hits where minute < now() - interval '1 day';
  return jsonb_build_object('conversations', c, 'actions', a, 'usage', u);
end;
$$;
revoke execute on function public.purge_agent_data() from public, anon, authenticated;
grant execute on function public.purge_agent_data() to service_role;
