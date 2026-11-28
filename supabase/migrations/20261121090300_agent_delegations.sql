-- External agents (Claude, ChatGPT, Grok, Cursor and any other MCP client) get their own identity.
--
-- A builder connects an app through OAuth. Until now that app acted as the builder, with every permission their agents
-- hold. A delegation is the builder's record of one connected app: its name, what it may do (a subset of what their agents
-- hold, read-only until they say otherwise), whether it may act on the builder's own rules, and a log that says which app
-- did what. It is created by the server the first time the app calls, never by the builder's browser, and revoking it is final.

create table public.agent_delegations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  oauth_client_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  scopes text[] not null default '{read:toolbox,read:opportunities,read:people,read:builds,read:my_build,read:collection,draft:message}'
    check (scopes <@ array['read:toolbox', 'read:opportunities', 'read:people', 'read:builds', 'read:my_build', 'read:collection',
                           'draft:message', 'write:save', 'write:milestone', 'write:connection', 'write:post',
                           'write:memory', 'write:respond']::text[]),
  can_act_alone boolean not null default false,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
-- One live delegation per app per builder. After a revoke, connecting again makes a new one.
create unique index agent_delegations_live_idx on public.agent_delegations (owner_id, oauth_client_id) where revoked_at is null;
create index agent_delegations_owner_idx on public.agent_delegations (owner_id, created_at desc);
alter table public.agent_delegations enable row level security;

create policy "owners see the apps they connected" on public.agent_delegations
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "owners manage the apps they connected" on public.agent_delegations
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create or replace function public.agent_delegations_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.agent_delegations where owner_id = new.owner_id and revoked_at is null) >= 10 then
      raise exception 'You have connected the most apps allowed. Disconnect one first.' using errcode = 'P0429';
    end if;
    return new;
  end if;
  if current_user in ('authenticated', 'anon') and (
    new.owner_id is distinct from old.owner_id or new.oauth_client_id is distinct from old.oauth_client_id
    or new.created_at is distinct from old.created_at or new.last_used_at is distinct from old.last_used_at
  ) then
    raise exception 'That cannot be changed';
  end if;
  -- Revoking is final: a revoked app has to be connected again to get a new delegation.
  if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception 'A disconnected app stays disconnected';
  end if;
  if old.revoked_at is not null and current_user in ('authenticated', 'anon') then
    raise exception 'A disconnected app cannot be changed';
  end if;
  return new;
end;
$$;
create trigger agent_delegations_guard before insert or update on public.agent_delegations
  for each row execute function public.agent_delegations_guard();

-- The audit log says which connected app made a call.
alter table public.agent_actions
  add column delegation_id uuid references public.agent_delegations (id) on delete set null;
create index agent_actions_delegation_idx on public.agent_actions (delegation_id) where delegation_id is not null;

create or replace function public.agent_actions_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.user_id is distinct from old.user_id or new.agent_id is distinct from old.agent_id
    or new.tool is distinct from old.tool or new.tool_version is distinct from old.tool_version
    or new.risk is distinct from old.risk or new.summary is distinct from old.summary
    or new.input is distinct from old.input or new.result is distinct from old.result
    or new.executed_at is distinct from old.executed_at or new.decided_by is distinct from old.decided_by
    or new.delegation_id is distinct from old.delegation_id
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
