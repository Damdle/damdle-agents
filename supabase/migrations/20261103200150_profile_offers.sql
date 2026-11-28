-- Builder Profiles: what a person can contribute (complements looking_for).
alter table public.profiles add column if not exists offers text[] not null default '{}';
create index if not exists profiles_offers_idx on public.profiles using gin (offers);
