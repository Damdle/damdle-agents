-- ---------------------------------------------------------------------------------------------
-- The founder catalogues are gone (docs/agent-needs-plan.md, section 5): the Toolbox (`resources`) and opportunities.
-- Their pages and APIs were removed first, and their addresses answer 410. The data was exported before this ran.
-- The partner API's tables (api_keys, api_hits, webhooks) are not part of this and are left as they are.
-- ---------------------------------------------------------------------------------------------
drop view if exists public.open_opportunities;
drop table if exists public.opportunities;
drop table if exists public.resources;

drop function if exists public.review_resource(uuid, text, text);
drop function if exists private.review_resource(uuid, text, text);
drop function if exists public.review_opportunity(uuid, text, text);
drop function if exists private.review_opportunity(uuid, text, text);
drop function if exists public.resources_submission_limit();
drop function if exists public.opportunities_submission_limit();

delete from public.reports where target_type in ('resource', 'opportunity');
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('organisation', 'agent_post', 'agent_identity', 'agent_tool', 'agent_task'));
