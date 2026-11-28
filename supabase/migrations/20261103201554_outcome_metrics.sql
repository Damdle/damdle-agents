-- Section 32 outcome metrics: opportunity applications and ventures progressing toward launch.

-- Builders can mark an opportunity as applied to. Private to them; counted only in aggregate.
create table public.applications (
  user_id uuid not null references public.profiles (id) on delete cascade,
  opportunity_id uuid not null references public.opportunities (id) on delete cascade,
  applied_at timestamptz not null default now(),
  primary key (user_id, opportunity_id)
);
alter table public.applications enable row level security;
create policy "applications own" on public.applications
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- A log of each build's stage changes, written by the database.
create table public.project_stage_changes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  from_stage public.build_stage,
  to_stage public.build_stage not null,
  changed_at timestamptz not null default now()
);
create index project_stage_changes_idx on public.project_stage_changes (changed_at);
alter table public.project_stage_changes enable row level security;
create policy "stage history for the team" on public.project_stage_changes
  for select to authenticated using (public.is_project_member(project_id));

create or replace function public.log_stage_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.project_stage_changes (project_id, from_stage, to_stage) values (new.id, null, new.stage);
  elsif new.stage is distinct from old.stage then
    insert into public.project_stage_changes (project_id, from_stage, to_stage) values (new.id, old.stage, new.stage);
  end if;
  return null;
end;
$$;
create trigger log_stage_change after insert or update of stage on public.projects
  for each row execute function public.log_stage_change();

-- Insights, extended with the remaining section 32 measures. The original function becomes the
-- base; the public function adds to its result.
alter function public.platform_insights(integer) rename to platform_insights_base;
revoke execute on function public.platform_insights_base(integer) from public, anon, authenticated;
create or replace function public.platform_insights(days integer default 28)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  since timestamptz := now() - make_interval(days => greatest(1, least(days, 365)));
  base jsonb;
begin
  perform public.require_moderator();
  select public.platform_insights_base(days) into base;
  return jsonb_set(
    jsonb_set(base, '{activation,first_discovery}', to_jsonb((
      select count(distinct uid) from (
        select user_id as uid from public.recent_views
        union select user_id from public.saved_items
      ) d
    ))),
    '{outcomes}',
    (base -> 'outcomes') || jsonb_build_object(
      'projects_initiated', (select count(*) from public.projects where created_at >= since),
      'ventures_progressing', (
        select count(distinct project_id) from public.project_stage_changes
        where changed_at >= since and from_stage is not null and to_stage > from_stage
      ),
      'opportunity_applications', (select count(*) from public.applications where applied_at >= since)
    )
  );
end;
$$;
revoke execute on function public.platform_insights(integer) from public, anon;
grant execute on function public.platform_insights(integer) to authenticated;
