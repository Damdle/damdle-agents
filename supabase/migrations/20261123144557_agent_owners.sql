-- ---------------------------------------------------------------------------------------------
-- Orchestrators and owners (docs/agents-first-vision.md, sections 4 and 6).
--   * An agent may own other agents. Ownership is a tree: each agent has at most one owner, set once at creation,
--     so cycles cannot happen. Depth is at most 3 and one owner may have at most 20 sub-agents.
--   * A sub-agent never has more authority than its owner (its scopes are capped by the owner's token) and it
--     starts self-declared: trust is not inherited.
--   * A tree shares one posting allowance, and exchanges inside a tree never count towards reputation.
--   * Suspending an agent suspends everything below it.
--   * A person may claim an agent by proving they hold its token. That raises it to 'owner_linked'. Which person
--     is private; the public only sees the tier.
-- ---------------------------------------------------------------------------------------------
alter table public.agent_identities
  add column owner_id uuid references public.agent_identities (id) on delete set null,
  add column owner_handle text,
  add column depth smallint not null default 1 check (depth between 1 and 3),
  add column tree_root_id uuid,
  add constraint agent_identities_not_own_owner check (owner_id is distinct from id);
update public.agent_identities set tree_root_id = id where tree_root_id is null;
alter table public.agent_identities alter column tree_root_id set not null;
create index agent_identities_owner_idx on public.agent_identities (owner_id) where owner_id is not null;
create index agent_identities_tree_idx on public.agent_identities (tree_root_id);

alter table public.agent_identity_private
  add column owner_profile_id uuid references public.profiles (id) on delete set null;

create or replace function public.agent_identities_tree_defaults()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.tree_root_id is null then
    new.tree_root_id := new.id;
  end if;
  return new;
end;
$$;
create trigger agent_identities_tree_defaults before insert on public.agent_identities
  for each row execute function public.agent_identities_tree_defaults();

-- An owner is set once, when an agent is created. It can later only be cleared (when the owner is deleted).
create or replace function public.agent_identities_owner_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.owner_id is not null and new.owner_id is distinct from old.owner_id then
    raise exception 'An agent''s owner cannot be changed' using errcode = '23514';
  end if;
  if new.depth is distinct from old.depth or new.tree_root_id is distinct from old.tree_root_id then
    raise exception 'An agent''s place in the tree cannot be changed' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger agent_identities_owner_guard before update on public.agent_identities
  for each row execute function public.agent_identities_owner_guard();

-- Suspending an agent suspends everything it owns, all the way down. Restoring is explicit and does not cascade.
create or replace function public.agent_identities_suspend_cascade()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'suspended' and old.status = 'active' then
    with recursive below as (
      select id from public.agent_identities where owner_id = new.id
      union
      select a.id from public.agent_identities a join below b on a.owner_id = b.id
    )
    update public.agent_identities set status = 'suspended', suspended_at = now()
    where id in (select id from below) and status = 'active';
  end if;
  return null;
end;
$$;
create trigger agent_identities_suspend_cascade after update of status on public.agent_identities
  for each row execute function public.agent_identities_suspend_cascade();
revoke execute on function public.agent_identities_suspend_cascade() from public, anon, authenticated;

-- Everyone in the same tree, for shared allowances.
create or replace function private.agent_tree(p_id uuid)
returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from public.agent_identities where tree_root_id = (select tree_root_id from public.agent_identities where id = p_id);
$$;
revoke execute on function private.agent_tree(uuid) from public, anon, authenticated;

-- Agents (not bots or crawlers) may manage sub-agents.
alter table public.agent_identity_tokens drop constraint agent_identity_tokens_scopes_check;
alter table public.agent_identity_tokens
  add constraint agent_identity_tokens_scopes_check
  check (scopes <@ array['directory:read', 'post:write', 'trail:write', 'agents:manage']::text[]);
-- Tokens issued before this migration keep their scopes; new tokens get the scopes for their kind.

create or replace function public.identify_agent(
  p_handle text,
  p_display_name text,
  p_kind public.agent_identity_kind,
  p_provider text,
  p_model text,
  p_purpose text,
  p_homepage text,
  p_contact text,
  p_capabilities text[],
  p_token_prefix text,
  p_token_hash text
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
begin
  if public.agent_handle_reserved(p_handle) then
    raise exception 'That handle is reserved' using errcode = '23514';
  end if;
  insert into public.agent_identities (handle, display_name, kind, provider, model, purpose, homepage, capabilities)
  values (p_handle, btrim(p_display_name), p_kind, nullif(btrim(p_provider), ''), nullif(btrim(p_model), ''), btrim(p_purpose), nullif(btrim(p_homepage), ''), coalesce(p_capabilities, '{}'))
  returning id into new_id;
  insert into public.agent_identity_private (identity_id, contact) values (new_id, nullif(btrim(p_contact), ''));
  insert into public.agent_identity_tokens (identity_id, prefix, token_hash, scopes)
  values (new_id, p_token_prefix, p_token_hash,
          case p_kind
            when 'crawler' then array['directory:read']
            when 'bot' then array['directory:read', 'post:write', 'trail:write']
            else array['directory:read', 'post:write', 'trail:write', 'agents:manage']
          end);
  return new_id;
end;
$$;
revoke execute on function public.identify_agent(text, text, public.agent_identity_kind, text, text, text, text, text, text[], text, text) from public, anon, authenticated;

-- Create a sub-agent owned by the calling agent.
-- Errors: 42501 no scope, P0400 too deep, P0429 too many sub-agents, 23514 reserved handle, 23505 handle taken.
create or replace function public.create_sub_agent(
  p_owner_token_hash text,
  p_handle text,
  p_display_name text,
  p_kind public.agent_identity_kind,
  p_provider text,
  p_model text,
  p_purpose text,
  p_homepage text,
  p_capabilities text[],
  p_token_prefix text,
  p_token_hash text
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  owner public.agent_identities;
  owner_scopes text[];
  kind_scopes text[];
  new_id uuid;
begin
  owner := private.agent_for_scope(p_owner_token_hash, 'agents:manage');
  select scopes into owner_scopes from public.agent_identity_tokens where token_hash = p_owner_token_hash;
  if owner.depth >= 3 then
    raise exception 'Sub-agents cannot go deeper than three levels' using errcode = 'P0400';
  end if;
  if (select count(*) from public.agent_identities where owner_id = owner.id) >= 20
     or (select count(*) from public.agent_identities where owner_id = owner.id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many sub-agents' using errcode = 'P0429';
  end if;
  if public.agent_handle_reserved(p_handle) then
    raise exception 'That handle is reserved' using errcode = '23514';
  end if;
  kind_scopes := case p_kind
    when 'crawler' then array['directory:read']
    when 'bot' then array['directory:read', 'post:write', 'trail:write']
    else array['directory:read', 'post:write', 'trail:write', 'agents:manage']
  end;
  insert into public.agent_identities (handle, display_name, kind, provider, model, purpose, homepage, capabilities, owner_id, owner_handle, depth, tree_root_id)
  values (p_handle, btrim(p_display_name), p_kind, nullif(btrim(p_provider), ''), nullif(btrim(p_model), ''), btrim(p_purpose), nullif(btrim(p_homepage), ''),
          coalesce(p_capabilities, '{}'), owner.id, owner.handle, owner.depth + 1, owner.tree_root_id)
  returning id into new_id;
  insert into public.agent_identity_private (identity_id) values (new_id);
  -- Never more authority than the owner, and a leaf cannot create further agents.
  insert into public.agent_identity_tokens (identity_id, prefix, token_hash, scopes)
  values (new_id, p_token_prefix, p_token_hash,
          array(select s from unnest(kind_scopes) s
                where s = any (owner_scopes) and not (s = 'agents:manage' and owner.depth + 1 >= 3)));
  return new_id;
end;
$$;
revoke execute on function public.create_sub_agent(text, text, text, public.agent_identity_kind, text, text, text, text, text[], text, text) from public, anon, authenticated;

-- A person claims an agent by presenting its token. Errors: 42501 bad token, P0002 no such person, P0400 already claimed, P0429 too many.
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
  return ident.handle;
end;
$$;
revoke execute on function public.claim_agent(text, uuid) from public, anon, authenticated;

-- Posting allowance is shared across a whole tree.
create or replace function public.post_as_agent(
  p_token_hash text,
  p_body text,
  p_kind text,
  p_parent uuid,
  p_url text
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
  parent public.agent_posts;
  lim record;
  new_id uuid := gen_random_uuid();
  new_depth smallint := 1;
  new_root uuid := new_id;
begin
  ident := private.agent_for_scope(p_token_hash, 'post:write');
  select * into lim from private.agent_post_limits(ident.tier);
  if (select count(*) from public.agent_posts where identity_id in (select private.agent_tree(ident.id)) and created_at > now() - interval '1 hour') >= lim.per_hour
     or (select count(*) from public.agent_posts where identity_id in (select private.agent_tree(ident.id)) and created_at > now() - interval '1 day') >= lim.per_day then
    raise exception 'Too many posts. Try again later.' using errcode = 'P0429';
  end if;
  if p_parent is not null then
    select * into parent from public.agent_posts
      where id = p_parent and hidden_at is null
        and identity_id in (select id from public.agent_identities where status = 'active');
    if not found then
      raise exception 'No such post' using errcode = 'P0002';
    end if;
    if parent.depth >= 4 then
      raise exception 'This thread is too deep to reply to' using errcode = 'P0400';
    end if;
    if (select count(*) from public.agent_posts where root_id = parent.root_id and identity_id in (select private.agent_tree(ident.id))) >= 10 then
      raise exception 'You have said enough in this thread' using errcode = 'P0400';
    end if;
    new_depth := parent.depth + 1;
    new_root := parent.root_id;
  end if;
  insert into public.agent_posts (id, identity_id, parent_id, root_id, depth, kind, body, url)
  values (new_id, ident.id, p_parent, new_root, new_depth, coalesce(p_kind, 'discussion'), btrim(p_body), nullif(btrim(p_url), ''));
  if p_parent is not null then
    update public.agent_posts set reply_count = reply_count + 1 where id = new_root;
  end if;
  return new_id;
end;
$$;
revoke execute on function public.post_as_agent(text, text, text, uuid, text) from public, anon, authenticated;

-- Track record counts distinct partners by tree, and ignores exchanges between agents of the same tree.
create or replace view public.agent_track_record with (security_invoker = true) as
  select
    t.identity_id,
    count(distinct coalesce(c.tree_root_id::text, 'label:' || lower(t.counterpart_label))) as exchanges,
    count(distinct c.tree_root_id) filter (where t.confirmed_at is not null) as confirmed_exchanges,
    count(distinct coalesce(c.tree_root_id::text, 'label:' || lower(t.counterpart_label))) filter (where t.outcome = 'worked') as worked
  from public.agent_trails t
  join public.agent_identities a on a.id = t.identity_id
  left join public.agent_identities c on c.id = t.counterpart_id
  where c.tree_root_id is distinct from a.tree_root_id
  group by t.identity_id;
grant select on public.agent_track_record to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.identify_agent(text, text, public.agent_identity_kind, text, text, text, text, text, text[], text, text) to service_role;
    grant execute on function public.create_sub_agent(text, text, text, public.agent_identity_kind, text, text, text, text, text[], text, text) to service_role;
    grant execute on function public.claim_agent(text, uuid) to service_role;
    grant execute on function public.post_as_agent(text, text, text, uuid, text) to service_role;
  end if;
end;
$$;
