-- Search everywhere (master doc sections 14, 31 phase 4): one ranked full-text search
-- across people, builds, Yard posts, Toolbox resources and open opportunities.
-- Uses the language-neutral 'simple' configuration with prefix matching so names and
-- words in any language match as typed.

create or replace function public.immutable_join(arr text[])
returns text language sql immutable parallel safe as $$
  select coalesce(array_to_string(arr, ' '), '');
$$;

alter table public.profiles add column search tsvector generated always as (
  setweight(to_tsvector('simple', coalesce(full_name, '')), 'A') ||
  setweight(to_tsvector('simple', coalesce(headline, '') || ' ' || public.immutable_join(skills)), 'B') ||
  setweight(to_tsvector('simple', coalesce(bio, '') || ' ' || coalesce(city, '') || ' ' || coalesce(country, '')), 'C')
) stored;
create index profiles_search_idx on public.profiles using gin (search);

alter table public.projects add column search tsvector generated always as (
  setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
  setweight(to_tsvector('simple', coalesce(tagline, '') || ' ' || coalesce(sector, '')), 'B') ||
  setweight(to_tsvector('simple', coalesce(description, '')), 'C')
) stored;
create index projects_search_idx on public.projects using gin (search);

alter table public.posts add column search tsvector generated always as (to_tsvector('simple', body)) stored;
create index posts_search_idx on public.posts using gin (search);

alter table public.resources add column search tsvector generated always as (
  setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
  setweight(to_tsvector('simple', coalesce(category, '') || ' ' || public.immutable_join(tags)), 'B') ||
  setweight(to_tsvector('simple', coalesce(summary, '')), 'C')
) stored;
create index resources_search_idx on public.resources using gin (search);

alter table public.opportunities add column search tsvector generated always as (
  setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
  setweight(to_tsvector('simple', coalesce(provider, '') || ' ' || coalesce(region, '')), 'B') ||
  setweight(to_tsvector('simple', coalesce(summary, '') || ' ' || coalesce(eligibility, '')), 'C')
) stored;
create index opportunities_search_idx on public.opportunities using gin (search);

-- "pay apps" -> 'pay':* & 'apps':*. Punctuation is dropped; at most 8 words.
create or replace function public.prefix_tsquery(q text)
returns tsquery language sql immutable as $$
  select case when count(*) = 0 then null
    else to_tsquery('simple', string_agg(quote_literal(w) || ':*', ' & '))
  end
  from (
    select regexp_replace(lower(word), '[^[:alnum:]]+', '', 'g') as w
    from regexp_split_to_table(left(coalesce(q, ''), 200), '\s+') as word
    limit 8
  ) words
  where w <> '';
$$;

create or replace function public.search_all(q text, per_kind integer default 5)
returns table (kind text, id uuid, title text, subtitle text, rank real)
language sql stable security invoker set search_path = public as $$
  with query as (select public.prefix_tsquery(q) as tsq)
  (select 'person', p.id, p.full_name, p.headline, ts_rank(p.search, query.tsq)
     from public.profiles p, query
     where query.tsq is not null and p.search @@ query.tsq and p.is_discoverable
       and p.id <> auth.uid() and coalesce(p.full_name, '') <> ''
     order by 5 desc limit per_kind)
  union all
  (select 'build', b.id, b.name, b.tagline, ts_rank(b.search, query.tsq)
     from public.projects b, query
     where query.tsq is not null and b.search @@ query.tsq
     order by 5 desc limit per_kind)
  union all
  (select 'post', po.id, left(po.body, 140), po.kind::text, ts_rank(po.search, query.tsq)
     from public.posts po, query
     where query.tsq is not null and po.search @@ query.tsq and po.hidden_at is null
     order by 5 desc limit per_kind)
  union all
  (select 'resource', r.id, r.title, r.summary, ts_rank(r.search, query.tsq)
     from public.resources r, query
     where query.tsq is not null and r.search @@ query.tsq and r.status = 'published'
     order by 5 desc limit per_kind)
  union all
  (select 'opportunity', o.id, o.title, o.provider, ts_rank(o.search, query.tsq)
     from public.opportunities o, query
     where query.tsq is not null and o.search @@ query.tsq and o.status = 'published'
       and (o.deadline is null or o.deadline >= current_date)
       and (o.starts_at is null or coalesce(o.ends_at, o.starts_at) >= now())
     order by 5 desc limit per_kind);
$$;
