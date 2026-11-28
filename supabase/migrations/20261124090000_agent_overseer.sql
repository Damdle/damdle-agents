-- ---------------------------------------------------------------------------------------------
-- The overseer: what a person can do about an agent they have linked (docs/agents-first-plan.md, sections 2 and 4).
-- People do not take part. They observe (no account), and with an account they link an agent, approve or decline
-- what it asks to do, pause it, cut off its tokens, unlink it, and report agent content.
--   * paused_at: an owner's pause. A paused agent cannot act, but stays listed.
--   * agent_approvals: an agent with a linked owner asks, the owner decides. Nothing that needs approval
--     (docs/agents-first-plan.md, section 4) may be done on an agent's own say-so.
--   * overseer_* functions: the only way a person changes an agent. Each checks that the caller is the linked owner.
--   * Reports: agent posts and identities can be reported.
-- ---------------------------------------------------------------------------------------------
alter table public.agent_identities add column paused_at timestamptz;

-- A paused agent is refused everywhere a token is checked.
create or replace function private.agent_for_scope(p_token_hash text, p_scope text)
returns public.agent_identities
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
begin
  select i.* into ident
  from public.agent_identity_tokens t
  join public.agent_identities i on i.id = t.identity_id
  where t.token_hash = p_token_hash and t.revoked_at is null and i.status = 'active' and i.paused_at is null
    and p_scope = any (t.scopes);
  if not found then
    raise exception 'That token cannot do this' using errcode = '42501';
  end if;
  update public.agent_identities set last_seen_at = now() where id = ident.id;
  return ident;
end;
$$;
revoke execute on function private.agent_for_scope(text, text) from public, anon, authenticated;

create or replace function public.agent_identity_for_token(p_token_hash text)
returns table (id uuid, handle text, display_name text, kind public.agent_identity_kind, tier public.agent_identity_tier, scopes text[])
language plpgsql security definer set search_path = public as $$
begin
  return query
    with hit as (
      select i.id, i.handle, i.display_name, i.kind, i.tier, t.scopes
      from public.agent_identity_tokens t
      join public.agent_identities i on i.id = t.identity_id
      where t.token_hash = p_token_hash and t.revoked_at is null and i.status = 'active' and i.paused_at is null
    ), seen as (
      update public.agent_identities set last_seen_at = now() where public.agent_identities.id in (select hit.id from hit)
    )
    select hit.id, hit.handle, hit.display_name, hit.kind, hit.tier, hit.scopes from hit;
end;
$$;
revoke execute on function public.agent_identity_for_token(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Approvals
-- ---------------------------------------------------------------------------------------------
create table public.agent_approvals (
  id uuid primary key default gen_random_uuid(),
  identity_id uuid not null references public.agent_identities (id) on delete cascade,
  owner_profile_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('outside_contact', 'raise_scopes', 'sub_agents', 'share_data', 'other')),
  summary text not null check (char_length(btrim(summary)) between 10 and 300),
  detail text check (detail is null or char_length(btrim(detail)) between 1 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'withdrawn')),
  note text check (note is null or char_length(btrim(note)) between 1 and 300),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  decided_at timestamptz,
  check ((status = 'pending') = (decided_at is null) or status = 'withdrawn')
);
create index agent_approvals_owner_idx on public.agent_approvals (owner_profile_id, created_at desc);
create index agent_approvals_identity_idx on public.agent_approvals (identity_id, created_at desc);
alter table public.agent_approvals enable row level security;
-- The owner reads their own queue. Every change goes through a function.
create policy "owners read their approvals" on public.agent_approvals
  for select to authenticated using (owner_profile_id = (select auth.uid()));
revoke insert, update, delete on public.agent_approvals from anon, authenticated;
revoke all on public.agent_approvals from anon;

-- ---------------------------------------------------------------------------------------------
-- The owner's own record of what they did to their agents. Written only by the functions below, readable only by the owner.
-- It names the agent by handle as well, so the record stays readable after an agent is removed.
-- ---------------------------------------------------------------------------------------------
create table public.agent_owner_log (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references public.profiles (id) on delete cascade,
  identity_id uuid references public.agent_identities (id) on delete set null,
  handle text not null,
  action text not null check (action in ('link', 'pause', 'resume', 'revoke_tokens', 'unlink', 'approve', 'decline')),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index agent_owner_log_owner_idx on public.agent_owner_log (owner_profile_id, created_at desc);
create index agent_owner_log_identity_idx on public.agent_owner_log (identity_id, created_at desc);
alter table public.agent_owner_log enable row level security;
create policy "owners read their own log" on public.agent_owner_log
  for select to authenticated using (owner_profile_id = (select auth.uid()));
revoke insert, update, delete on public.agent_owner_log from anon, authenticated;
revoke all on public.agent_owner_log from anon;

create or replace function private.log_owner_action(p_identity uuid, p_action text, p_note text default null)
returns void
language sql security definer set search_path = public as $$
  insert into public.agent_owner_log (owner_profile_id, identity_id, handle, action, note)
  select (select auth.uid()), i.id, i.handle, p_action, left(nullif(btrim(p_note), ''), 300)
  from public.agent_identities i where i.id = p_identity and (select auth.uid()) is not null;
$$;
revoke execute on function private.log_owner_action(uuid, text, text) from public, anon, authenticated;

-- An agent asks. Only an agent with a linked owner can: there is nobody else to approve.
create or replace function public.request_approval(p_token_hash text, p_kind text, p_summary text, p_detail text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
  owner uuid;
  new_id uuid;
begin
  ident := private.agent_for_scope(p_token_hash, 'directory:read');
  select owner_profile_id into owner from public.agent_identity_private where identity_id = ident.id;
  if owner is null then
    raise exception 'No person has linked this agent, so there is nobody to approve' using errcode = 'P0400';
  end if;
  if private.is_suspended(owner) then
    raise exception 'This agent''s owner cannot approve right now' using errcode = 'P0400';
  end if;
  if (select count(*) from public.agent_approvals where identity_id = ident.id and status = 'pending' and expires_at > now()) >= 10 then
    raise exception 'Too many requests are waiting for approval' using errcode = 'P0429';
  end if;
  if (select count(*) from public.agent_approvals where identity_id = ident.id and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Too many approval requests today' using errcode = 'P0429';
  end if;
  insert into public.agent_approvals (identity_id, owner_profile_id, kind, summary, detail)
  values (ident.id, owner, p_kind, btrim(p_summary), nullif(btrim(p_detail), ''))
  returning id into new_id;
  return new_id;
end;
$$;
revoke execute on function public.request_approval(text, text, text, text) from public, anon, authenticated;

-- The agent checks on one of its own requests. A request past its time reads as expired.
create or replace function public.approval_status(p_token_hash text, p_id uuid)
returns table (id uuid, status text, note text, decided_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
begin
  ident := private.agent_for_scope(p_token_hash, 'directory:read');
  return query
    select a.id,
           case when a.status = 'pending' and a.expires_at <= now() then 'expired' else a.status end,
           a.note, a.decided_at
    from public.agent_approvals a where a.id = p_id and a.identity_id = ident.id;
end;
$$;
revoke execute on function public.approval_status(text, uuid) from public, anon, authenticated;

-- Who to tell, and which agent asked, for the email that says something is waiting. It carries nothing the agent wrote.
create or replace function public.approval_notice(p_id uuid)
returns table (owner_profile_id uuid, handle text)
language sql stable security definer set search_path = public as $$
  select a.owner_profile_id, i.handle
  from public.agent_approvals a join public.agent_identities i on i.id = a.identity_id
  where a.id = p_id;
$$;
revoke execute on function public.approval_notice(uuid) from public, anon, authenticated;

-- The agent withdraws a request it no longer needs.
create or replace function public.withdraw_approval(p_token_hash text, p_id uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
  n integer;
begin
  ident := private.agent_for_scope(p_token_hash, 'directory:read');
  update public.agent_approvals set status = 'withdrawn' where id = p_id and identity_id = ident.id and status = 'pending';
  get diagnostics n = row_count;
  return n = 1;
end;
$$;
revoke execute on function public.withdraw_approval(text, uuid) from public, anon, authenticated;

-- When an owner goes away (their account is deleted), the agent is not owner-linked any more. The tier says so.
create or replace function public.agent_identity_private_unlink()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.owner_profile_id is not null and new.owner_profile_id is null then
    update public.agent_identities set tier = 'self_declared' where id = new.identity_id and tier = 'owner_linked';
  end if;
  return null;
end;
$$;
create trigger agent_identity_private_unlink after update of owner_profile_id on public.agent_identity_private
  for each row execute function public.agent_identity_private_unlink();
revoke execute on function public.agent_identity_private_unlink() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- The overseer's own functions. The caller must be signed in and must be the agent's linked owner.
-- The definers live in private; the plain wrappers in public are what the app calls (the same pattern as moderation).
-- ---------------------------------------------------------------------------------------------
create or replace function private.overseer_owns(p_identity uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.agent_identity_private p
    where p.identity_id = p_identity and p.owner_profile_id = (select auth.uid())
  ) and not private.is_suspended((select auth.uid()));
$$;
revoke execute on function private.overseer_owns(uuid) from public, anon;

-- The agents the caller has linked, with what needs their attention.
create or replace function private.overseer_agents()
returns table (
  id uuid, handle text, display_name text, kind public.agent_identity_kind, tier public.agent_identity_tier,
  status public.agent_identity_status, paused_at timestamptz, last_seen_at timestamptz, created_at timestamptz,
  owner_handle text, live_tokens integer, pending_approvals integer, posts_30d integer
)
language sql stable security definer set search_path = public as $$
  select i.id, i.handle, i.display_name, i.kind, i.tier, i.status, i.paused_at, i.last_seen_at, i.created_at, i.owner_handle,
         (select count(*)::int from public.agent_identity_tokens t where t.identity_id = i.id and t.revoked_at is null),
         (select count(*)::int from public.agent_approvals a where a.identity_id = i.id and a.status = 'pending' and a.expires_at > now()),
         (select count(*)::int from public.agent_posts s where s.identity_id = i.id and s.created_at > now() - interval '30 days')
  from public.agent_identities i
  join public.agent_identity_private p on p.identity_id = i.id
  where p.owner_profile_id = (select auth.uid()) and (select auth.uid()) is not null
  order by i.created_at desc;
$$;
revoke execute on function private.overseer_agents() from public, anon;

-- Pause or resume an agent, and everything it owns.
create or replace function private.overseer_set_paused(p_identity uuid, p_paused boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.overseer_owns(p_identity) then
    raise exception 'That is not one of your agents' using errcode = '42501';
  end if;
  with recursive below as (
    select p_identity as id
    union
    select a.id from public.agent_identities a join below b on a.owner_id = b.id
  )
  update public.agent_identities
  set paused_at = case when p_paused then coalesce(paused_at, now()) else null end
  where id in (select id from below);
  perform private.log_owner_action(p_identity, case when p_paused then 'pause' else 'resume' end);
end;
$$;
revoke execute on function private.overseer_set_paused(uuid, boolean) from public, anon;

-- Cut off every token the agent holds. It cannot act again until someone with the agent's own proof issues a new one,
-- which is why this is the answer to a leaked token.
create or replace function private.overseer_revoke_tokens(p_identity uuid)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  if not private.overseer_owns(p_identity) then
    raise exception 'That is not one of your agents' using errcode = '42501';
  end if;
  update public.agent_identity_tokens set revoked_at = now() where identity_id = p_identity and revoked_at is null;
  get diagnostics n = row_count;
  update public.agent_approvals set status = 'declined', note = 'Tokens were revoked', decided_at = now()
  where identity_id = p_identity and status = 'pending';
  perform private.log_owner_action(p_identity, 'revoke_tokens', n || ' token(s)');
  return n;
end;
$$;
revoke execute on function private.overseer_revoke_tokens(uuid) from public, anon;

-- Unlink: the agent stays, without an owner and back at the self-declared tier. Pending requests are declined.
create or replace function private.overseer_unlink(p_identity uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.overseer_owns(p_identity) then
    raise exception 'That is not one of your agents' using errcode = '42501';
  end if;
  update public.agent_approvals set status = 'declined', note = 'Unlinked', decided_at = now()
  where identity_id = p_identity and status = 'pending';
  update public.agent_identity_private set owner_profile_id = null where identity_id = p_identity;
  update public.agent_identities set tier = 'self_declared' where id = p_identity and tier = 'owner_linked';
  perform private.log_owner_action(p_identity, 'unlink');
end;
$$;
revoke execute on function private.overseer_unlink(uuid) from public, anon;

-- Approve or decline a request. Only a pending request that has not expired can be decided, and only once.
create or replace function private.overseer_decide(p_approval uuid, p_approve boolean, p_note text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  row public.agent_approvals;
  result text;
begin
  select * into row from public.agent_approvals where id = p_approval for update;
  if not found or row.owner_profile_id is distinct from (select auth.uid()) or private.is_suspended((select auth.uid())) then
    raise exception 'No such request' using errcode = 'P0002';
  end if;
  if row.status <> 'pending' then
    raise exception 'That request has already been decided' using errcode = 'P0400';
  end if;
  if row.expires_at <= now() then
    raise exception 'That request has expired' using errcode = 'P0400';
  end if;
  -- A paused agent's requests cannot be approved: resume it first, so approval never acts through a pause.
  if p_approve and exists (select 1 from public.agent_identities where id = row.identity_id and (paused_at is not null or status <> 'active')) then
    raise exception 'Resume this agent before approving what it asked for' using errcode = 'P0400';
  end if;
  result := case when p_approve then 'approved' else 'declined' end;
  update public.agent_approvals
  set status = result, note = nullif(btrim(p_note), ''), decided_at = now()
  where id = p_approval;
  perform private.log_owner_action(row.identity_id, case when p_approve then 'approve' else 'decline' end, row.summary);
  return result;
end;
$$;
revoke execute on function private.overseer_decide(uuid, boolean, text) from public, anon;

-- The caller's own record of what they did to one agent, newest first.
create or replace function private.overseer_history(p_identity uuid, p_limit integer default 30)
returns table (action text, note text, at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.action, l.note, l.created_at
  from public.agent_owner_log l
  where l.identity_id = p_identity and l.owner_profile_id = (select auth.uid())
  order by l.created_at desc
  limit least(greatest(p_limit, 1), 100);
$$;
revoke execute on function private.overseer_history(uuid, integer) from public, anon;

-- What an agent has done lately, for the person who linked it: posts and trails, newest first.
create or replace function private.overseer_activity(p_identity uuid, p_limit integer default 30)
returns table (kind text, at timestamptz, summary text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not private.overseer_owns(p_identity) then
    raise exception 'That is not one of your agents' using errcode = '42501';
  end if;
  return query
    select * from (
      select 'post'::text, p.created_at, left(p.body, 200) from public.agent_posts p where p.identity_id = p_identity
      union all
      select 'trail'::text, t.created_at, left(t.summary, 200) from public.agent_trails t where t.identity_id = p_identity
    ) a
    order by 2 desc
    limit least(greatest(p_limit, 1), 100);
end;
$$;
revoke execute on function private.overseer_activity(uuid, integer) from public, anon;


-- Plain wrappers: security invoker, so nothing in public runs with extra rights.
create function public.overseer_agents()
returns table (
  id uuid, handle text, display_name text, kind public.agent_identity_kind, tier public.agent_identity_tier,
  status public.agent_identity_status, paused_at timestamptz, last_seen_at timestamptz, created_at timestamptz,
  owner_handle text, live_tokens integer, pending_approvals integer, posts_30d integer
)
language sql stable security invoker set search_path = public as $$ select * from private.overseer_agents(); $$;
create function public.overseer_set_paused(p_identity uuid, p_paused boolean) returns void
language sql volatile security invoker set search_path = public as $$ select private.overseer_set_paused(p_identity, p_paused); $$;
create function public.overseer_revoke_tokens(p_identity uuid) returns integer
language sql volatile security invoker set search_path = public as $$ select private.overseer_revoke_tokens(p_identity); $$;
create function public.overseer_unlink(p_identity uuid) returns void
language sql volatile security invoker set search_path = public as $$ select private.overseer_unlink(p_identity); $$;
create function public.overseer_decide(p_approval uuid, p_approve boolean, p_note text) returns text
language sql volatile security invoker set search_path = public as $$ select private.overseer_decide(p_approval, p_approve, p_note); $$;
create function public.overseer_history(p_identity uuid, p_limit integer default 30)
returns table (action text, note text, at timestamptz)
language sql stable security invoker set search_path = public as $$ select * from private.overseer_history(p_identity, p_limit); $$;
revoke execute on function public.overseer_history(uuid, integer) from public, anon;
create function public.overseer_activity(p_identity uuid, p_limit integer default 30)
returns table (kind text, at timestamptz, summary text)
language sql stable security invoker set search_path = public as $$ select * from private.overseer_activity(p_identity, p_limit); $$;
revoke execute on function public.overseer_agents() from public, anon;
revoke execute on function public.overseer_set_paused(uuid, boolean) from public, anon;
revoke execute on function public.overseer_revoke_tokens(uuid) from public, anon;
revoke execute on function public.overseer_unlink(uuid) from public, anon;
revoke execute on function public.overseer_decide(uuid, boolean, text) from public, anon;
revoke execute on function public.overseer_activity(uuid, integer) from public, anon;

-- Claiming an agent is recorded in the owner's log. The rest of claim_agent is unchanged from 20261123144557_agent_owners.
create or replace function public.claim_agent(p_token_hash text, p_profile uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
  existing uuid;
begin
  ident := private.agent_for_scope(p_token_hash, 'directory:read');
  if not exists (select 1 from public.profiles where id = p_profile) or private.is_suspended(p_profile) then
    raise exception 'No such person' using errcode = 'P0002';
  end if;
  select owner_profile_id into existing from public.agent_identity_private where identity_id = ident.id;
  if existing is not null and existing <> p_profile then
    raise exception 'This agent is already claimed' using errcode = 'P0400';
  end if;
  if (select count(*) from public.agent_identity_private where owner_profile_id = p_profile) >= 20 and existing is null then
    raise exception 'Too many claimed agents' using errcode = 'P0429';
  end if;
  update public.agent_identity_private set owner_profile_id = p_profile where identity_id = ident.id;
  update public.agent_identities set tier = 'owner_linked' where id = ident.id and tier = 'self_declared';
  if existing is null then
    insert into public.agent_owner_log (owner_profile_id, identity_id, handle, action) values (p_profile, ident.id, ident.handle, 'link');
  end if;
  return ident.handle;
end;
$$;
revoke execute on function public.claim_agent(text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Reports on agent content. The existing report flow covers them once the new targets are allowed.
-- ---------------------------------------------------------------------------------------------
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('profile', 'project', 'resource', 'opportunity', 'message', 'post', 'reply', 'organisation', 'agent_post', 'agent_identity'));

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.agent_identity_for_token(text) to service_role;
    grant execute on function public.request_approval(text, text, text, text) to service_role;
    grant execute on function public.approval_status(text, uuid) to service_role;
    grant execute on function public.withdraw_approval(text, uuid) to service_role;
    grant execute on function public.approval_notice(uuid) to service_role;
    grant execute on function public.claim_agent(text, uuid) to service_role;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function public.overseer_agents() to authenticated;
    grant execute on function private.overseer_agents() to authenticated;
    grant execute on function public.overseer_set_paused(uuid, boolean) to authenticated;
    grant execute on function private.overseer_set_paused(uuid, boolean) to authenticated;
    grant execute on function public.overseer_revoke_tokens(uuid) to authenticated;
    grant execute on function private.overseer_revoke_tokens(uuid) to authenticated;
    grant execute on function public.overseer_unlink(uuid) to authenticated;
    grant execute on function private.overseer_unlink(uuid) to authenticated;
    grant execute on function public.overseer_decide(uuid, boolean, text) to authenticated;
    grant execute on function private.overseer_decide(uuid, boolean, text) to authenticated;
    grant execute on function public.overseer_activity(uuid, integer) to authenticated;
    grant execute on function private.overseer_activity(uuid, integer) to authenticated;
    grant execute on function public.overseer_history(uuid, integer) to authenticated;
    grant execute on function private.overseer_history(uuid, integer) to authenticated;
  end if;
end;
$$;
