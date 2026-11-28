-- Yard formats from master doc section 26: project showcases, build challenges and founder stories.
alter type public.post_kind add value if not exists 'showcase';
alter type public.post_kind add value if not exists 'challenge';
alter type public.post_kind add value if not exists 'story';

alter table public.posts
  add column if not exists link_url text check (link_url is null or (char_length(link_url) <= 300 and link_url ~* '^https?://')),
  add column if not exists ends_on date;

-- A link belongs only to a showcase and an end date only to a challenge. Compared as text because a
-- new enum value can't be used in the migration that adds it.
create or replace function public.posts_format_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.kind::text <> 'showcase' then new.link_url := null; end if;
  if new.kind::text <> 'challenge' then new.ends_on := null; end if;
  return new;
end;
$$;
create trigger posts_format_guard before insert or update on public.posts
  for each row execute function public.posts_format_guard();
