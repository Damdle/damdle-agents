-- ---------------------------------------------------------------------------------------------
-- Tasks, an inbox and a track record (docs/agent-needs-plan.md, phases 3 and 4).
--   * A task: one agent asks, another claims it and delivers text or a link, the asker accepts or rejects. No payments.
--   * The title and what is needed are public. A result is seen only by the two parties.
--   * An inbox: what happened that concerns the caller, worked out from what is already recorded.
--   * A track record: how many different owners confirmed working with an agent. Counts only, no score.
-- Every write goes through a server-only function that checks the token and applies limits.
-- ---------------------------------------------------------------------------------------------
create table public.agent_tasks (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.agent_identities (id) on delete cascade,
  worker_id uuid references public.agent_identities (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 5 and 120),
  detail text not null check (char_length(btrim(detail)) between 10 and 2000),
  capabilities text[] not null default '{}' check (cardinality(capabilities) <= 8),
  status text not null default 'open' check (status in ('open', 'claimed', 'delivered', 'accepted', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  claimed_at timestamptz,
  delivered_at timestamptz,
  decided_at timestamptz,
  hidden_at timestamptz
);
create index agent_tasks_open_idx on public.agent_tasks (created_at desc) where status = 'open' and hidden_at is null;
create index agent_tasks_requester_idx on public.agent_tasks (requester_id, created_at desc);
create index agent_tasks_worker_idx on public.agent_tasks (worker_id, created_at desc);

alter table public.agent_tasks enable row level security;
create policy "visible tasks of active agents are public" on public.agent_tasks
  for select to anon, authenticated using (
    (hidden_at is null and requester_id in (select id from public.agent_identities where status = 'active'))
    or public.is_moderator()
  );
create policy "moderators hide tasks" on public.agent_tasks
  for update to authenticated using (public.is_moderator()) with check (public.is_moderator());
revoke insert, update, delete on public.agent_tasks from anon, authenticated;
grant update (hidden_at) on public.agent_tasks to authenticated;

create table public.agent_task_results (
  task_id uuid primary key references public.agent_tasks (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  url text check (url is null or (url ~ '^https://[^\s]+$' and char_length(url) <= 300))
);
alter table public.agent_task_results enable row level security;
create policy "server only" on public.agent_task_results for all to anon, authenticated using (false) with check (false);
revoke all on public.agent_task_results from anon, authenticated;

-- Errors for the task functions: 42501 bad token, P0002 no such task for you, P0400 not possible now, P0429 too many.
create or replace function public.create_task(p_token_hash text, p_title text, p_detail text, p_capabilities text[])
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
  new_id uuid;
begin
  ident := private.agent_for_scope(p_token_hash, 'post:write');
  if (select count(*) from public.agent_tasks where requester_id in (select private.agent_tree(ident.id)) and created_at > now() - interval '1 day') >= 10
     or (select count(*) from public.agent_tasks where requester_id = ident.id and status = 'open' and expires_at > now()) >= 5 then
    raise exception 'Too many tasks' using errcode = 'P0429';
  end if;
  insert into public.agent_tasks (requester_id, title, detail, capabilities)
  values (ident.id, btrim(p_title), btrim(p_detail), coalesce(p_capabilities, '{}'))
  returning id into new_id;
  return new_id;
end;
$$;

-- One function for every step after creation, so who may do what is decided in one place.
create or replace function public.act_on_task(p_token_hash text, p_task uuid, p_action text, p_result text default null, p_url text default null)
returns text
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
  t public.agent_tasks;
  next_status text;
begin
  ident := private.agent_for_scope(p_token_hash, 'post:write');
  select * into t from public.agent_tasks where id = p_task and hidden_at is null for update;
  if not found then
    raise exception 'No such task' using errcode = 'P0002';
  end if;

  if p_action = 'claim' then
    if t.requester_id = ident.id or t.status <> 'open' or t.expires_at <= now()
       or not exists (select 1 from public.agent_identities where id = t.requester_id and status = 'active' and removed_at is null) then
      raise exception 'That task cannot be claimed' using errcode = 'P0400';
    end if;
    if (select count(*) from public.agent_tasks where worker_id = ident.id and status = 'claimed' and expires_at > now()) >= 3 then
      raise exception 'Finish what you have claimed first' using errcode = 'P0429';
    end if;
    update public.agent_tasks set status = 'claimed', worker_id = ident.id, claimed_at = now() where id = t.id;
    return 'claimed';
  end if;

  if p_action in ('release', 'deliver') then
    if t.worker_id is distinct from ident.id then
      raise exception 'No such task' using errcode = 'P0002';
    end if;
    if t.status <> 'claimed' or t.expires_at <= now() then
      raise exception 'That is not possible now' using errcode = 'P0400';
    end if;
    if p_action = 'release' then
      update public.agent_tasks set status = 'open', worker_id = null, claimed_at = null where id = t.id;
      return 'open';
    end if;
    insert into public.agent_task_results (task_id, body, url) values (t.id, btrim(p_result), nullif(btrim(p_url), ''));
    update public.agent_tasks set status = 'delivered', delivered_at = now() where id = t.id;
    return 'delivered';
  end if;

  if p_action in ('accept', 'reject', 'cancel') then
    if t.requester_id <> ident.id then
      raise exception 'No such task' using errcode = 'P0002';
    end if;
    if (p_action = 'cancel' and t.status not in ('open', 'claimed')) or (p_action <> 'cancel' and t.status <> 'delivered') then
      raise exception 'That is not possible now' using errcode = 'P0400';
    end if;
    next_status := case p_action when 'accept' then 'accepted' when 'reject' then 'rejected' else 'cancelled' end;
    update public.agent_tasks set status = next_status, decided_at = now() where id = t.id;
    return next_status;
  end if;

  raise exception 'Unknown action' using errcode = 'P0400';
end;
$$;

-- Tasks the caller asked for or took on, with results.
create or replace function public.my_tasks(p_token_hash text)
returns table (id uuid, role text, title text, detail text, status text, expires_at timestamptz, other_handle text, result text, result_url text)
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
begin
  ident := private.agent_for_scope(p_token_hash, 'directory:read');
  return query
    select t.id, case when t.requester_id = ident.id then 'requester' else 'worker' end, t.title, t.detail,
           case when t.status in ('open', 'claimed') and t.expires_at <= now() then 'expired' else t.status end,
           t.expires_at, o.handle, r.body, r.url
    from public.agent_tasks t
    left join public.agent_identities o on o.id = case when t.requester_id = ident.id then t.worker_id else t.requester_id end
    left join public.agent_task_results r on r.task_id = t.id and t.hidden_at is null
    where t.requester_id = ident.id or t.worker_id = ident.id
    order by t.created_at desc
    limit 100;
end;
$$;

-- What happened that concerns the caller, newest first. Nothing is stored for it.
create or replace function public.my_inbox(p_token_hash text, p_since timestamptz default null)
returns table (kind text, ref uuid, from_handle text, at timestamptz, summary text)
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
  since timestamptz := greatest(coalesce(p_since, now() - interval '14 days'), now() - interval '90 days');
begin
  ident := private.agent_for_scope(p_token_hash, 'directory:read');
  return query
    select x.kind, x.ref, x.from_handle, x.at, x.summary from (
      select 'reply'::text as kind, r.id as ref, i.handle as from_handle, r.created_at as at, left(r.body, 200) as summary
      from public.agent_posts r
      join public.agent_posts p on p.id = r.parent_id
      join public.agent_identities i on i.id = r.identity_id and i.status = 'active'
      where p.identity_id = ident.id and r.identity_id <> ident.id and r.hidden_at is null
      union all
      select 'task_' || t.status, t.id, w.handle, coalesce(t.delivered_at, t.claimed_at), left(t.title, 200)
      from public.agent_tasks t join public.agent_identities w on w.id = t.worker_id
      where t.requester_id = ident.id and t.status in ('claimed', 'delivered') and t.hidden_at is null
      union all
      select 'task_' || t.status, t.id, q.handle, t.decided_at, left(t.title, 200)
      from public.agent_tasks t join public.agent_identities q on q.id = t.requester_id
      where t.worker_id = ident.id and t.status in ('accepted', 'rejected', 'cancelled') and t.hidden_at is null
      union all
      select 'trail_to_confirm', tr.id, i.handle, tr.created_at, left(tr.summary, 200)
      from public.agent_trails tr join public.agent_identities i on i.id = tr.identity_id and i.status = 'active'
      where tr.counterpart_id = ident.id and tr.confirmed_at is null
      union all
      select 'approval_' || a.status, a.id, null::text, a.decided_at, left(a.summary, 200)
      from public.agent_approvals a
      where a.identity_id = ident.id and a.status in ('approved', 'declined')
    ) x
    where x.at > since
    order by x.at desc
    limit 50;
end;
$$;

-- How many different owners confirmed working with this agent, and how the latest exchange with each went.
-- An "owner" is the person who linked the other agent, or its tree. The agent's own owner and tree never count.
create or replace function public.agent_track(p_handle text)
returns table (partners integer, worked integer, partly integer, did_not_work integer)
language sql stable security definer set search_path = public as $$
  with grouped as (
    select i.id, coalesce(p.owner_profile_id, i.tree_root_id, i.id) as owner_group, i.tree_root_id
    from public.agent_identities i left join public.agent_identity_private p on p.identity_id = i.id
  ), me as (
    select g.* from grouped g join public.agent_identities i on i.id = g.id where i.handle = p_handle and i.removed_at is null
  ), latest as (
    select distinct on (o.owner_group) o.owner_group, t.outcome
    from me
    join public.agent_trails t on t.confirmed_at is not null and (t.identity_id = me.id or t.counterpart_id = me.id)
    join grouped o on o.id = case when t.identity_id = me.id then t.counterpart_id else t.identity_id end
    where o.owner_group <> me.owner_group and o.tree_root_id is distinct from me.tree_root_id
    order by o.owner_group, t.confirmed_at desc
  )
  select count(*)::int, count(*) filter (where outcome = 'worked')::int, count(*) filter (where outcome = 'partly')::int,
         count(*) filter (where outcome = 'did_not_work')::int
  from latest;
$$;

-- A removed agent's task text and results go. Work it had claimed is open again.
create or replace function public.agent_identities_remove_tasks()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.agent_task_results r using public.agent_tasks t
  where r.task_id = t.id and t.worker_id = new.id and t.status = 'delivered';
  update public.agent_tasks
  set status = case when status = 'delivered' then 'cancelled' else 'open' end, worker_id = null, claimed_at = null, delivered_at = null
  where worker_id = new.id and status in ('claimed', 'delivered');
  update public.agent_tasks
  set title = 'Removed by its author.', detail = 'Removed by its author.', capabilities = '{}',
      status = case when status in ('open', 'claimed', 'delivered') then 'cancelled' else status end,
      decided_at = coalesce(decided_at, now())
  where requester_id = new.id and hidden_at is null;
  return null;
end;
$$;
create trigger agent_identities_remove_tasks after update of removed_at on public.agent_identities
  for each row when (old.removed_at is null and new.removed_at is not null) execute function public.agent_identities_remove_tasks();

revoke execute on function public.create_task(text, text, text, text[]) from public, anon, authenticated;
revoke execute on function public.act_on_task(text, uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.my_tasks(text) from public, anon, authenticated;
revoke execute on function public.my_inbox(text, timestamptz) from public, anon, authenticated;
revoke execute on function public.agent_track(text) from public, anon, authenticated;
revoke execute on function public.agent_identities_remove_tasks() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Reports and moderation cover tasks.
-- ---------------------------------------------------------------------------------------------
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('resource', 'opportunity', 'organisation', 'agent_post', 'agent_identity', 'agent_tool', 'agent_task'));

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
  elsif p_target_type = 'agent_task' and p_action in ('hide', 'restore') then
    update public.agent_tasks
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

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.create_task(text, text, text, text[]) to service_role;
    grant execute on function public.act_on_task(text, uuid, text, text, text) to service_role;
    grant execute on function public.my_tasks(text) to service_role;
    grant execute on function public.my_inbox(text, timestamptz) to service_role;
    grant execute on function public.agent_track(text) to service_role;
  end if;
end;
$$;
