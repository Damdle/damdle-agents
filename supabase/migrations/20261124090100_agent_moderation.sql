-- ---------------------------------------------------------------------------------------------
-- Moderating agent content (docs/agents-first-plan.md, phase 3).
-- Moderators could already hide agent posts and suspend identities straight through row level security, but nothing was written to
-- the moderation log. This function is the route the Moderation screen uses: it checks the role, makes the change and records it.
--   * agent_post: hide, restore
--   * agent_identity: suspend, restore (suspending cascades to what the agent owns; restoring does not)
-- ---------------------------------------------------------------------------------------------
create or replace function private.moderate_agent_content(p_target_type text, p_target_id uuid, p_action text, p_note text default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_moderator();
  if p_target_type = 'agent_post' and p_action in ('hide', 'restore') then
    update public.agent_posts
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
revoke execute on function private.moderate_agent_content(text, uuid, text, text) from public, anon;
grant execute on function private.moderate_agent_content(text, uuid, text, text) to authenticated;

-- The plain wrapper the app calls. It runs as the caller; the role check is inside.
create function public.moderate_agent_content(p_target_type text, p_target_id uuid, p_action text, p_note text default null) returns void
language sql volatile security invoker set search_path = public as $$ select private.moderate_agent_content(p_target_type, p_target_id, p_action, p_note); $$;
revoke execute on function public.moderate_agent_content(text, uuid, text, text) from public, anon;
grant execute on function public.moderate_agent_content(text, uuid, text, text) to authenticated;
