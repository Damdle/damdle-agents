-- Founder-facing numbers: how much of your own profile and builds others have found. Counts only,
-- never who (viewers' own recent-views rows stay private to them).
create or replace function public.my_build_stats(days integer default 28)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  since timestamptz := now() - make_interval(days => greatest(1, least(days, 365)));
  my_projects uuid[];
begin
  if me is null then
    raise exception 'Sign in first' using errcode = '28000';
  end if;
  select coalesce(array_agg(id), '{}') into my_projects from public.projects where owner_id = me;
  return jsonb_build_object(
    'days', greatest(1, least(days, 365)),
    'profile_viewers', (
      select count(distinct user_id) from public.recent_views
      where item_type = 'profile' and item_id = me and user_id <> me and viewed_at >= since
    ),
    'build_viewers', (
      select count(distinct user_id) from public.recent_views
      where item_type = 'build' and item_id = any(my_projects) and user_id <> me and viewed_at >= since
    ),
    'saves', (
      select count(*) from public.saved_items
      where user_id <> me and created_at >= since
        and ((item_type = 'profile' and item_id = me) or (item_type = 'project' and item_id = any(my_projects)))
    ),
    'requests_received', (
      select count(*) from public.connections where recipient_id = me and created_at >= since
    ),
    'connections_made', (
      select count(*) from public.connections
      where status = 'accepted' and (requester_id = me or recipient_id = me) and updated_at >= since
    ),
    'milestones_done', (
      select count(*) from public.milestones m
      where m.project_id = any(my_projects) and m.status = 'done' and m.done_at >= since
    )
  );
end;
$$;
revoke execute on function public.my_build_stats(integer) from public, anon;
grant execute on function public.my_build_stats(integer) to authenticated;
