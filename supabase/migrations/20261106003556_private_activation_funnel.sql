-- Activation funnel for people who joined in the window. Counts only, moderators only.
create function private.activation_funnel(days integer default 28)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  since timestamptz := now() - make_interval(days => greatest(1, least(days, 365)));
  result jsonb;
begin
  perform public.require_moderator();
  with cohort as (
    select p.id, p.created_at, p.headline, p.skills, p.onboarded_at
    from public.profiles p
    where p.created_at >= since and p.suspended_at is null
  ),
  activity as (
    select requester_id as uid, created_at from public.connections
    union all select sender_id, created_at from public.messages
    union all select author_id, created_at from public.posts
    union all select author_id, created_at from public.replies
    union all select user_id, created_at from public.saved_items
  )
  select jsonb_build_object(
    'days', days,
    'joined', (select count(*) from cohort),
    'profile_started', (select count(*) from cohort where headline is not null and headline <> ''),
    'skills_added', (select count(*) from cohort where coalesce(array_length(skills, 1), 0) > 0),
    'sent_request', (select count(*) from cohort c where exists (select 1 from public.connections x where x.requester_id = c.id)),
    'got_reply', (select count(*) from cohort c where exists (
      select 1 from public.connections x where x.requester_id = c.id and x.status in ('accepted', 'declined'))),
    'eligible_week', (select count(*) from cohort where created_at <= now() - interval '7 days'),
    'returned_week', (select count(*) from cohort c where c.created_at <= now() - interval '7 days' and exists (
      select 1 from activity a where a.uid = c.id and a.created_at >= c.created_at + interval '7 days'))
  ) into result;
  return result;
end $$;
revoke execute on function private.activation_funnel(integer) from public, anon;
grant execute on function private.activation_funnel(integer) to authenticated;
