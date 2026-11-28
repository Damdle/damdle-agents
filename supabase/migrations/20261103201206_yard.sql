-- The Damdle Yard (master doc section 26): a practical community for builders.
-- Posts say what someone is building, learned, needs, can offer, achieved or is asking.
-- Groups organise posts by sector, stage or interest.

create type public.post_kind as enum ('building', 'learned', 'need', 'offer', 'win', 'question');
create type public.group_kind as enum ('sector', 'stage', 'interest');

-- ---------- groups ----------
create table public.yard_groups (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null,
  description text,
  kind public.group_kind not null,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.yard_groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);

insert into public.yard_groups (slug, name, description, kind) values
  ('fintech', 'Fintech', 'Payments, lending, savings and financial access.', 'sector'),
  ('health', 'Health', 'Care delivery, health records and wellbeing.', 'sector'),
  ('education', 'Education', 'Learning, skills and edtech.', 'sector'),
  ('agriculture', 'Agriculture', 'Farming, food and supply chains.', 'sector'),
  ('climate-energy', 'Climate & energy', 'Clean energy, climate adaptation and sustainability.', 'sector'),
  ('commerce-logistics', 'Commerce & logistics', 'Retail, marketplaces, delivery and trade.', 'sector'),
  ('ai', 'AI', 'Building with machine learning and AI.', 'sector'),
  ('idea-stage', 'Idea stage', 'Shaping and validating an idea.', 'stage'),
  ('building-stage', 'Building', 'Shipping the first product.', 'stage'),
  ('launched-stage', 'Launched and growing', 'Finding customers and scaling.', 'stage'),
  ('first-time-founders', 'First-time founders', 'Questions nobody tells you to ask.', 'interest'),
  ('technical-founders', 'Technical founders', 'Engineering, architecture and hiring engineers.', 'interest'),
  ('fundraising', 'Fundraising', 'Grants, angels, accelerators and venture capital.', 'interest')
on conflict (slug) do nothing;

-- ---------- posts and replies ----------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind public.post_kind not null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  group_id uuid references public.yard_groups (id) on delete set null,
  needs text[] not null default '{}',
  reply_count integer not null default 0,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  hidden_at timestamptz
);
create index posts_feed_idx on public.posts (created_at desc) where hidden_at is null;
create index posts_group_idx on public.posts (group_id, created_at desc) where hidden_at is null;
create index posts_author_idx on public.posts (author_id, created_at desc);

create table public.replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  hidden_at timestamptz
);
create index replies_post_idx on public.replies (post_id, created_at);

-- ---------- row level security ----------
alter table public.yard_groups enable row level security;
alter table public.group_members enable row level security;
alter table public.posts enable row level security;
alter table public.replies enable row level security;

create policy "groups readable by builders" on public.yard_groups
  for select to authenticated using (true);

create policy "memberships readable by builders" on public.group_members
  for select to authenticated using (true);
create policy "join groups as self" on public.group_members
  for insert to authenticated with check (user_id = auth.uid() and not public.is_suspended(auth.uid()));
create policy "leave groups as self" on public.group_members
  for delete to authenticated using (user_id = auth.uid());

-- Hidden content and content by suspended builders is visible only to its author and moderators.
create policy "posts readable by builders" on public.posts
  for select to authenticated using (
    (hidden_at is null and not public.is_suspended(author_id))
    or author_id = auth.uid() or public.is_moderator()
  );
create policy "posts written as self" on public.posts
  for insert to authenticated with check (
    author_id = auth.uid() and hidden_at is null and not public.is_suspended(auth.uid())
  );
create policy "posts edited by author" on public.posts
  for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "posts deleted by author" on public.posts
  for delete to authenticated using (author_id = auth.uid());

create policy "replies readable by builders" on public.replies
  for select to authenticated using (
    (
      hidden_at is null and not public.is_suspended(author_id)
      and exists (select 1 from public.posts p where p.id = post_id)
    )
    or author_id = auth.uid() or public.is_moderator()
  );
create policy "replies written as self" on public.replies
  for insert to authenticated with check (
    author_id = auth.uid() and hidden_at is null and not public.is_suspended(auth.uid())
    and exists (select 1 from public.posts p where p.id = post_id and p.hidden_at is null)
  );
create policy "replies deleted by author" on public.replies
  for delete to authenticated using (author_id = auth.uid());

-- Authors may only change the body of a post. Visibility and counters are the database's job.
create or replace function public.posts_guard()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.author_id is distinct from old.author_id
       or new.created_at is distinct from old.created_at
       or new.hidden_at is distinct from old.hidden_at
       or new.reply_count is distinct from old.reply_count then
      raise exception 'Only the text, type, group and needs of a post can be edited';
    end if;
    if new.body is distinct from old.body or new.kind is distinct from old.kind
       or new.group_id is distinct from old.group_id or new.needs is distinct from old.needs then
      new.edited_at := now();
    end if;
  end if;
  return new;
end;
$$;
create trigger posts_guard before update on public.posts
  for each row execute function public.posts_guard();

create or replace function public.replies_count()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set reply_count = reply_count + 1 where id = new.post_id;
  elsif tg_op = 'DELETE' then
    update public.posts set reply_count = greatest(reply_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end;
$$;
create trigger replies_count after insert or delete on public.replies
  for each row execute function public.replies_count();

-- Anti-spam: 10 posts an hour and 30 replies an hour per builder.
create or replace function public.yard_rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  recent integer;
begin
  if tg_table_name = 'posts' then
    select count(*) into recent from public.posts
      where author_id = new.author_id and created_at > now() - interval '1 hour';
    if recent >= 10 then
      raise exception 'You are posting a lot. Please wait a while.' using errcode = 'P0429';
    end if;
  else
    select count(*) into recent from public.replies
      where author_id = new.author_id and created_at > now() - interval '1 hour';
    if recent >= 30 then
      raise exception 'You are replying a lot. Please wait a while.' using errcode = 'P0429';
    end if;
  end if;
  return new;
end;
$$;
create trigger posts_rate_limit before insert on public.posts
  for each row execute function public.yard_rate_limit();
create trigger replies_rate_limit before insert on public.replies
  for each row execute function public.yard_rate_limit();

-- ---------- moderation ----------
-- Reports on this content type are allowed by 20261107040000_report_targets.sql.

create or replace function public.set_content_hidden(content_type text, content_id uuid, hide boolean, note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_moderator();
  if content_type = 'post' then
    update public.posts set hidden_at = case when hide then coalesce(hidden_at, now()) else null end where id = content_id;
  elsif content_type = 'reply' then
    update public.replies set hidden_at = case when hide then coalesce(hidden_at, now()) else null end where id = content_id;
  else
    raise exception 'Unknown content type %', content_type;
  end if;
  if not found then
    raise exception 'No such content';
  end if;
  insert into public.moderation_log (actor_id, action, target_type, target_id, note)
    values (auth.uid(), content_type || case when hide then '.hide' else '.restore' end, content_type, content_id,
            nullif(btrim(note), ''));
end;
$$;
revoke execute on function public.set_content_hidden(text, uuid, boolean, text) from public, anon;
grant execute on function public.set_content_hidden(text, uuid, boolean, text) to authenticated;
