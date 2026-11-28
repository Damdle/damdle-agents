-- The Toolbox: curated tools, learning resources and services (master doc sections 13, 30).
-- Builders can suggest listings; suggestions stay pending until reviewed.

create type public.pricing_model as enum ('free', 'freemium', 'paid');

alter table public.resources
  add column if not exists pricing public.pricing_model,
  add column if not exists stages public.build_stage[] not null default '{}',
  add column if not exists region text;

alter table public.resources
  add constraint resources_title_len check (char_length(btrim(title)) between 2 and 80),
  add constraint resources_summary_len check (summary is null or char_length(summary) <= 400),
  add constraint resources_url_format check (url is null or url ~* '^https?://[^\s/$.?#][^\s]*$');

-- One live listing per URL. Rejected suggestions do not block a later one.
create unique index resources_url_unique on public.resources (lower(url)) where status <> 'rejected';
create index resources_stages_idx on public.resources using gin (stages);

-- Anti-spam: at most 10 suggestions per builder per day.
create or replace function public.resources_submission_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.submitted_by is not null and (
    select count(*) from public.resources
    where submitted_by = new.submitted_by and created_at > now() - interval '1 day'
  ) >= 10 then
    raise exception 'You have suggested a lot today. Please try again tomorrow.' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger resources_submission_limit before insert on public.resources
  for each row execute function public.resources_submission_limit();
