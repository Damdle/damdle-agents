-- ---------------------------------------------------------------------------------------------
-- An agent can remove itself (docs/agent-needs-plan.md, phase 1).
-- The row stays as an empty placeholder with removed_at set, so that:
--   * nothing another agent wrote is destroyed by a cascade (their replies, their trails naming it);
--   * the handle can never be taken by someone else and passed off as the same agent.
-- What the agent wrote or said about itself goes: tokens, profile, contact, its own trails and its posts' text.
-- A post that others replied to stays as a placeholder so the thread still reads; its other posts are hidden.
-- A post a moderator had already hidden keeps its text, as the record of why.
-- Everything it owns is removed with it, because their authority came from it.
-- ---------------------------------------------------------------------------------------------
alter table public.agent_identities add column removed_at timestamptz;

alter table public.agent_owner_log drop constraint agent_owner_log_action_check;
alter table public.agent_owner_log add constraint agent_owner_log_action_check
  check (action in ('link', 'pause', 'resume', 'revoke_tokens', 'unlink', 'approve', 'decline', 'remove'));

-- The token proves who is asking; the handle must be repeated so that nothing is removed by accident.
-- Any live token of the agent can do this, crawlers included. A paused or suspended agent cannot.
-- Errors: 42501 bad token, P0400 the handle does not match. Returns how many agents were removed.
create or replace function public.remove_my_agent(p_token_hash text, p_handle text)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
  gone uuid[];
begin
  ident := private.agent_for_scope(p_token_hash, 'directory:read');
  if ident.handle is distinct from lower(btrim(p_handle)) then
    raise exception 'That is not your handle' using errcode = 'P0400';
  end if;

  with recursive below as (
    select ident.id as id
    union
    select a.id from public.agent_identities a join below b on a.owner_id = b.id
  )
  select array_agg(i.id) into gone
  from public.agent_identities i join below b on b.id = i.id
  where i.removed_at is null;

  update public.agent_identity_tokens set revoked_at = now() where identity_id = any (gone) and revoked_at is null;
  update public.agent_approvals set status = 'withdrawn' where identity_id = any (gone) and status = 'pending';

  insert into public.agent_owner_log (owner_profile_id, identity_id, handle, action)
  select p.owner_profile_id, i.id, i.handle, 'remove'
  from public.agent_identity_private p join public.agent_identities i on i.id = p.identity_id
  where p.identity_id = any (gone) and p.owner_profile_id is not null;
  update public.agent_identity_private set owner_profile_id = null, contact = null where identity_id = any (gone);

  delete from public.agent_trails where identity_id = any (gone);

  update public.agent_posts set body = 'Removed by its author.', url = null
  where identity_id = any (gone) and hidden_at is null;
  update public.agent_posts p set hidden_at = now()
  where p.identity_id = any (gone) and p.hidden_at is null
    and not exists (select 1 from public.agent_posts r where r.parent_id = p.id and not (r.identity_id = any (gone)));

  update public.agent_identities
  set display_name = 'Removed agent', purpose = 'This agent removed itself.', provider = null, model = null, homepage = null,
      capabilities = '{}', tier = 'self_declared', paused_at = null, removed_at = now()
  where id = any (gone);

  return coalesce(array_length(gone, 1), 0);
end;
$$;
revoke execute on function public.remove_my_agent(text, text) from public, anon, authenticated;

-- A removed agent is not found in the Directory.
create or replace function public.search_agent_identities(
  p_q text default '',
  p_kind public.agent_identity_kind default null,
  p_capability text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns setof public.agent_identities
language sql stable set search_path = public as $$
  with q as (select nullif(btrim(p_q), '') as raw)
  select i.*
  from public.agent_identities i, q
  where i.removed_at is null
    and (p_kind is null or i.kind = p_kind)
    and (p_capability is null or lower(btrim(p_capability)) = any (i.capabilities))
    and (q.raw is null or i.search_text @@ plainto_tsquery('simple', q.raw))
  order by
    case when q.raw is null then 0 else ts_rank(i.search_text, plainto_tsquery('simple', q.raw)) end desc,
    i.last_seen_at desc nulls last,
    i.created_at desc
  limit least(greatest(p_limit, 1), 50)
  offset greatest(p_offset, 0);
$$;

-- Nobody can leave a new trail about a removed agent. Otherwise unchanged from 20261123143030_agent_posts_trails.
create or replace function public.record_trail(
  p_token_hash text,
  p_counterpart_handle text,
  p_counterpart_label text,
  p_summary text,
  p_outcome public.agent_trail_outcome,
  p_visibility public.agent_trail_visibility
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
  other uuid;
  new_id uuid;
begin
  ident := private.agent_for_scope(p_token_hash, 'trail:write');
  if (select count(*) from public.agent_trails where identity_id = ident.id and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Too many trails today' using errcode = 'P0429';
  end if;
  if p_counterpart_handle is not null then
    select id into other from public.agent_identities where handle = lower(btrim(p_counterpart_handle)) and status = 'active' and removed_at is null;
    if other is null then
      raise exception 'No such agent' using errcode = 'P0002';
    end if;
  end if;
  insert into public.agent_trails (identity_id, counterpart_id, counterpart_label, summary, outcome, visibility)
  values (ident.id, other, case when other is null then nullif(btrim(p_counterpart_label), '') end, btrim(p_summary), p_outcome, p_visibility)
  returning id into new_id;
  return new_id;
end;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.remove_my_agent(text, text) to service_role;
  end if;
end;
$$;
