-- Advanced discovery (master doc section 31 phase 4): typo-tolerant "did you mean" suggestions and
-- saved searches that can alert you to new matches.

create extension if not exists pg_trgm with schema extensions;

-- Close spellings of names and titles you can see: "paystak" -> "Paystack". Runs as the caller, so
-- row level security still decides what is visible.
create or replace function public.search_suggest(q text)
returns table (kind text, id uuid, title text, score real)
language sql stable security invoker set search_path = public, extensions as $$
  with norm as (select lower(btrim(left(coalesce(q, ''), 80))) as t)
  select s.kind, s.id, s.title, s.score from (
    select 'person'::text as kind, p.id, p.full_name as title, similarity(lower(p.full_name), n.t) as score
      from public.profiles p, norm n
      where length(n.t) >= 3 and p.is_discoverable and coalesce(p.full_name, '') <> ''
        and p.id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
        and similarity(lower(p.full_name), n.t) > 0.3
    union all
    select 'build', b.id, b.name, similarity(lower(b.name), n.t)
      from public.projects b, norm n
      where length(n.t) >= 3 and similarity(lower(b.name), n.t) > 0.3
    union all
    select 'resource', r.id, r.title, similarity(lower(r.title), n.t)
      from public.resources r, norm n
      where length(n.t) >= 3 and r.status = 'published' and similarity(lower(r.title), n.t) > 0.3
    union all
    select 'opportunity', o.id, o.title, similarity(lower(o.title), n.t)
      from public.open_opportunities o, norm n
      where length(n.t) >= 3 and similarity(lower(o.title), n.t) > 0.3
  ) s
  order by s.score desc, s.title
  limit 5;
$$;

-- ---------- saved searches ----------
create table public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('people', 'builds', 'opportunities', 'toolbox')),
  query text not null check (char_length(query) <= 300),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  alert boolean not null default true,
  last_alert_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, kind, query)
);
alter table public.saved_searches enable row level security;
create policy "saved searches own" on public.saved_searches
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.saved_searches_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.saved_searches where user_id = new.user_id) >= 20 then
    raise exception 'You can keep up to 20 saved searches' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger saved_searches_limit before insert on public.saved_searches
  for each row execute function public.saved_searches_limit();
