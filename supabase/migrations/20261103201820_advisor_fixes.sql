-- Fixes from the Supabase security and performance advisors, ahead of launch.

-- ---------- 1. Pin search_path on every remaining function ----------
alter function public.set_updated_at() set search_path = public;
alter function public.connections_guard() set search_path = public;
alter function public.messages_guard() set search_path = public;
alter function public.profiles_guard() set search_path = public;
alter function public.posts_guard() set search_path = public;
alter function public.notifications_guard() set search_path = public;
alter function public.project_members_guard() set search_path = public;
alter function public.organisations_guard() set search_path = public;
alter function public.immutable_join(text[]) set search_path = public;
alter function public.prefix_tsquery(text) set search_path = public;

-- ---------- 2. Trigger functions are never called directly ----------
-- Postgres checks EXECUTE only when a trigger is created, not when it fires, so the
-- triggers keep working; the functions just stop being reachable through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.messages_rate_limit() from public, anon, authenticated;
revoke execute on function public.resources_submission_limit() from public, anon, authenticated;
revoke execute on function public.opportunities_submission_limit() from public, anon, authenticated;
revoke execute on function public.yard_rate_limit() from public, anon, authenticated;
revoke execute on function public.replies_count() from public, anon, authenticated;
revoke execute on function public.guidance_request_limit() from public, anon, authenticated;
revoke execute on function public.pitch_request_limit() from public, anon, authenticated;
revoke execute on function public.milestones_guard() from public, anon, authenticated;
revoke execute on function public.notify_connections() from public, anon, authenticated;
revoke execute on function public.notify_team() from public, anon, authenticated;
revoke execute on function public.notify_replies() from public, anon, authenticated;
revoke execute on function public.notify_listing_review() from public, anon, authenticated;
revoke execute on function public.recent_views_prune() from public, anon, authenticated;
revoke execute on function public.sync_email_verified() from public, anon, authenticated;
revoke execute on function public.organisations_add_creator() from public, anon, authenticated;
revoke execute on function public.organisations_limit() from public, anon, authenticated;
revoke execute on function public.log_stage_change() from public, anon, authenticated;

-- ---------- 3. Policy helpers: signed-in users only ----------
-- Row level security evaluates these as the signed-in user, so `authenticated` keeps
-- EXECUTE. Visitors only need the two used by the public organisation pages.
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'accepts_guidance(uuid)', 'accepts_pitches(uuid)', 'are_connected(uuid, uuid)',
    'is_connection_participant(uuid, boolean)', 'is_project_invitee(uuid)', 'is_project_member(uuid)',
    'is_project_owner(uuid)', 'is_suspended(uuid)', 'project_is_public(uuid)',
    'project_pitched_to_me(uuid)', 'require_moderator()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', fn);
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
end;
$$;

-- are_connected answered "are these two people connected?" for anyone. It now only
-- answers for the person asking, which is how every policy uses it.
create or replace function public.are_connected(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (a = auth.uid() or b = auth.uid()) and exists (
    select 1 from public.connections
    where status = 'accepted'
      and ((requester_id = a and recipient_id = b) or (requester_id = b and recipient_id = a))
  );
$$;

-- ---------- 4. Evaluate auth.uid() once per query, not once per row ----------
-- Rewrites every public policy from auth.uid() to (select auth.uid()), as the Supabase
-- docs recommend. The rules themselves don't change.
do $$
declare
  p record;
  q text;
  c text;
  stmt text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies where schemaname = 'public'
  loop
    q := case when p.qual like '%auth.uid()%' and p.qual not like '%SELECT auth.uid()%'
      then replace(p.qual, 'auth.uid()', '(select auth.uid())') end;
    c := case when p.with_check like '%auth.uid()%' and p.with_check not like '%SELECT auth.uid()%'
      then replace(p.with_check, 'auth.uid()', '(select auth.uid())') end;
    if q is not null or c is not null then
      stmt := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
      if q is not null then stmt := stmt || ' using (' || q || ')'; end if;
      if c is not null then stmt := stmt || ' with check (' || c || ')'; end if;
      execute stmt;
    end if;
  end loop;
end;
$$;

-- ---------- 5. Index every foreign key ----------
-- Deleting an account cascades through these columns; without indexes each one is a scan.
create index if not exists applications_opportunity_idx on public.applications (opportunity_id);
create index if not exists connections_blocked_by_idx on public.connections (blocked_by);
create index if not exists connections_project_idx on public.connections (project_id);
create index if not exists messages_sender_idx on public.messages (sender_id);
create index if not exists milestones_assignee_idx on public.milestones (assignee_id);
create index if not exists milestones_created_by_idx on public.milestones (created_by);
create index if not exists moderation_log_actor_idx on public.moderation_log (actor_id);
create index if not exists notifications_actor_idx on public.notifications (actor_id);
create index if not exists opportunities_submitted_by_idx on public.opportunities (submitted_by);
create index if not exists organisations_created_by_idx on public.organisations (created_by);
create index if not exists project_members_invited_by_idx on public.project_members (invited_by);
create index if not exists project_stage_changes_project_idx on public.project_stage_changes (project_id);
create index if not exists recommendation_dismissals_target_idx on public.recommendation_dismissals (target_id);
create index if not exists replies_author_idx on public.replies (author_id);
create index if not exists reports_reporter_idx on public.reports (reporter_id);
create index if not exists reports_reviewed_by_idx on public.reports (reviewed_by);
create index if not exists resources_submitted_by_idx on public.resources (submitted_by);
