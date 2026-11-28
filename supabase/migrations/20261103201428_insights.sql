-- Platform insights (master doc section 32). Aggregates only, for moderators.
-- Primary value metric: meaningful connections, i.e. accepted connections where both
-- people have sent at least one message. Countries with fewer than 5 builders are
-- grouped as 'Other' so nobody can be singled out.

create or replace function public.platform_insights(days integer default 28)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  since timestamptz := now() - make_interval(days => greatest(1, least(days, 365)));
  result jsonb;
begin
  perform public.require_moderator();

  with
  builders as (select * from public.profiles where suspended_at is null),
  active as (
    select requester_id as uid from public.connections where created_at >= since
    union select sender_id from public.messages where created_at >= since
    union select author_id from public.posts where created_at >= since
    union select author_id from public.replies where created_at >= since
    union select user_id from public.saved_items where created_at >= since
    union select created_by from public.milestones where created_at >= since
  ),
  two_way as (
    select c.id, c.purpose, min(m.created_at) as first_message
    from public.connections c
    join public.messages m on m.connection_id = c.id
    where c.status in ('accepted', 'blocked')
    group by c.id, c.purpose
    having count(distinct m.sender_id) = 2
  ),
  countries as (
    select coalesce(nullif(initcap(btrim(country)), ''), 'Not shared') as country, count(*) as n
    from builders group by 1
  ),
  weeks as (
    select generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') as week
  )
  select jsonb_build_object(
    'days', greatest(1, least(days, 365)),
    'acquisition', jsonb_build_object(
      'builders', (select count(*) from builders),
      'new', (select count(*) from builders where created_at >= since),
      'by_role', (select coalesce(jsonb_object_agg(role, n), '{}') from (select role, count(*) n from builders group by role) r),
      'by_country', (
        select coalesce(jsonb_agg(jsonb_build_object('country', country, 'builders', n) order by n desc), '[]')
        from (
          select case when n >= 5 or country = 'Not shared' then country else 'Other' end as country, sum(n)::int as n
          from countries group by 1
        ) c
      )
    ),
    'activation', jsonb_build_object(
      'foundation', (select count(*) from builders where coalesce(headline, '') <> '' and cardinality(skills) > 0
                       and cardinality(looking_for) + cardinality(offers) > 0),
      'build_space', (select count(distinct owner_id) from public.projects),
      'sent_request', (select count(distinct requester_id) from public.connections),
      'saved_something', (select count(distinct user_id) from public.saved_items)
    ),
    'engagement', jsonb_build_object(
      'active_builders', (select count(*) from active where uid is not null),
      'messages', (select count(*) from public.messages where created_at >= since),
      'posts', (select count(*) from public.posts where created_at >= since),
      'replies', (select count(*) from public.replies where created_at >= since),
      'saves', (select count(*) from public.saved_items where created_at >= since)
    ),
    'outcomes', jsonb_build_object(
      'meaningful_connections', (select count(*) from two_way where first_message >= since),
      'meaningful_by_purpose', (
        select coalesce(jsonb_object_agg(purpose, n), '{}')
        from (select purpose, count(*) n from two_way where first_message >= since group by purpose) p
      ),
      'accepted_connections', (select count(*) from public.connections where status = 'accepted' and updated_at >= since),
      'teams_joined', (select count(*) from public.project_members where status = 'active' and created_at >= since),
      'milestones_done', (select count(*) from public.milestones where done_at >= since),
      'listings_published', (
        (select count(*) from public.resources where status = 'published' and last_verified_at >= since)
        + (select count(*) from public.opportunities where status = 'published' and last_verified_at >= since)
      )
    ),
    'weekly', (
      select jsonb_agg(jsonb_build_object(
        'week', to_char(w.week, 'YYYY-MM-DD'),
        'new_builders', (select count(*) from builders b where b.created_at >= w.week and b.created_at < w.week + interval '1 week'),
        'meaningful_connections', (select count(*) from two_way t where t.first_message >= w.week and t.first_message < w.week + interval '1 week')
      ) order by w.week)
      from weeks w
    )
  ) into result;
  return result;
end;
$$;
revoke execute on function public.platform_insights(integer) from public, anon;
grant execute on function public.platform_insights(integer) to authenticated;
