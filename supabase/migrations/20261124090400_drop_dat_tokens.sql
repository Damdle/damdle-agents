-- ---------------------------------------------------------------------------------------------
-- Software-agent tokens (`dat_`) are gone (docs/agents-first-plan.md, section 3). A software agent now identifies itself at
-- /api/agents/identify and gets a `dai_` token of its own, with no person's account behind it, and a person links it from the Overseer.
-- There were no live tokens and no real users, so the tables and their functions are dropped.
-- ---------------------------------------------------------------------------------------------
drop function if exists public.agent_token_hit(uuid, integer);
drop table if exists public.agent_token_hits;
drop table if exists public.agent_tokens;
drop function if exists public.agent_tokens_guard();

-- The daily clean-up no longer touches the dropped table.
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
  return jsonb_build_object('conversations', c, 'actions', a, 'usage', u);
end;
$$;
revoke execute on function public.purge_agent_data() from public, anon, authenticated;
grant execute on function public.purge_agent_data() to service_role;
