-- Pin approved agent actions to the tool contract version that created them.
-- Pending legacy proposals cannot prove what contract their approval covered, so require a fresh proposal.
alter table public.agent_actions
  add column tool_version text
  check (tool_version is null or tool_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$');

update public.agent_actions
set status = 'expired',
    decided_at = coalesce(decided_at, now()),
    error = 'Tool contract changed. Ask the agent to propose this again.'
where status = 'proposed';

alter table public.agent_actions
  add constraint agent_actions_proposal_version_required
  check (status <> 'proposed' or tool_version is not null);

create or replace function public.agent_actions_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.user_id is distinct from old.user_id or new.agent_id is distinct from old.agent_id
    or new.tool is distinct from old.tool or new.tool_version is distinct from old.tool_version
    or new.risk is distinct from old.risk or new.summary is distinct from old.summary
    or new.input is distinct from old.input or new.result is distinct from old.result
    or new.executed_at is distinct from old.executed_at
  ) then
    raise exception 'A proposal can only be declined';
  end if;
  if new.status = 'declined' and old.status = 'proposed' then new.decided_at := now(); end if;
  return new;
end;
$$;
