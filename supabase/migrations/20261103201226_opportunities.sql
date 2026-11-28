-- Damdle Opportunities and Capital (master doc sections 13, 30, 31 phase 2):
-- funding, programmes, events, jobs, partnerships, competitions and fellowships.
-- Information and discovery only: listings never imply funding guarantees.

alter table public.opportunities
  add column if not exists amount text,
  add column if not exists starts_at timestamptz,
  add column if not exists ends_at timestamptz,
  add column if not exists location text,
  add column if not exists is_online boolean not null default false,
  add column if not exists stages public.build_stage[] not null default '{}';

alter table public.opportunities
  add constraint opportunities_title_len check (char_length(btrim(title)) between 2 and 120),
  add constraint opportunities_provider_len check (char_length(btrim(provider)) between 2 and 120),
  add constraint opportunities_summary_len check (summary is null or char_length(summary) <= 600),
  add constraint opportunities_eligibility_len check (eligibility is null or char_length(eligibility) <= 600),
  add constraint opportunities_amount_len check (amount is null or char_length(amount) <= 60),
  add constraint opportunities_url_format check (apply_url is null or apply_url ~* '^https?://[^\s/$.?#][^\s]*$'),
  add constraint opportunities_dates check (ends_at is null or starts_at is null or ends_at >= starts_at);

create unique index opportunities_url_unique on public.opportunities (lower(apply_url))
  where status <> 'rejected' and apply_url is not null;
create index opportunities_starts_idx on public.opportunities (starts_at);
create index opportunities_stages_idx on public.opportunities using gin (stages);

-- Suspended builders cannot suggest; moderators see everything.
-- Same command as before (insert); altered in place rather than dropped and recreated.
alter policy "opportunities submit as self" on public.opportunities
  to authenticated with check (
    submitted_by = auth.uid() and status = 'pending' and not public.is_suspended(auth.uid())
  );
create policy "opportunities readable by moderators" on public.opportunities
  for select to authenticated using (public.is_moderator());

-- Anti-spam: at most 10 suggestions per builder per day.
create or replace function public.opportunities_submission_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.submitted_by is not null and (
    select count(*) from public.opportunities
    where submitted_by = new.submitted_by and created_at > now() - interval '1 day'
  ) >= 10 then
    raise exception 'You have suggested a lot today. Please try again tomorrow.' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger opportunities_submission_limit before insert on public.opportunities
  for each row execute function public.opportunities_submission_limit();

create or replace function public.review_opportunity(opportunity_id uuid, decision text, note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_moderator();
  if decision = 'publish' then
    update public.opportunities set status = 'published', last_verified_at = now()
      where id = opportunity_id and status in ('pending', 'expired', 'rejected');
  elsif decision = 'reject' then
    update public.opportunities set status = 'rejected' where id = opportunity_id and status = 'pending';
  elsif decision = 'verify' then
    update public.opportunities set last_verified_at = now() where id = opportunity_id and status = 'published';
  elsif decision = 'expire' then
    update public.opportunities set status = 'expired' where id = opportunity_id and status = 'published';
  else
    raise exception 'Unknown decision %', decision;
  end if;
  if not found then
    raise exception 'That listing is not in a state for this action';
  end if;
  insert into public.moderation_log (actor_id, action, target_type, target_id, note)
    values (auth.uid(), 'opportunity.' || decision, 'opportunity', opportunity_id, nullif(btrim(note), ''));
end;
$$;
revoke execute on function public.review_opportunity(uuid, text, text) from public, anon;
grant execute on function public.review_opportunity(uuid, text, text) to authenticated;

-- Published listings that are still open: deadline not passed, event not over.
-- security_invoker keeps row level security in force for whoever queries the view.
create view public.open_opportunities with (security_invoker = true) as
  select * from public.opportunities
  where status = 'published'
    and (deadline is null or deadline >= current_date)
    and (starts_at is null or coalesce(ends_at, starts_at) >= now());
grant select on public.open_opportunities to anon, authenticated;
