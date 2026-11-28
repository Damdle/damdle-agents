-- Recovered from the live project's migration record (version 20261116102929, name "channels").
-- It was applied to the database but never committed. Nothing in the app uses these tables yet;
-- they are the groundwork for the WhatsApp and email chat channels listed in docs/agents.md.
create table public.channel_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  channel text not null check (channel in ('whatsapp', 'email')),
  address text check (address is null or char_length(address) between 3 and 120),
  code_hash text check (code_hash is null or char_length(code_hash) = 64),
  code_expires_at timestamptz,
  verified_at timestamptz,
  last_inbound_at timestamptz,
  created_at timestamptz not null default now(),
  check ((verified_at is not null and address is not null) or code_hash is not null),
  unique (user_id, channel)
);
create unique index channel_links_address_idx on public.channel_links (channel, address) where verified_at is not null;
create index channel_links_code_idx on public.channel_links (code_hash) where code_hash is not null;
alter table public.channel_links enable row level security;
create policy "people see their own chat links" on public.channel_links
  for select to authenticated using (user_id = (select auth.uid()));
create policy "people remove their own chat links" on public.channel_links
  for delete to authenticated using (user_id = (select auth.uid()));

create table public.channel_inbox (
  channel text not null check (channel in ('whatsapp', 'email')),
  message_id text not null check (char_length(message_id) between 1 and 300),
  user_id uuid references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (channel, message_id)
);
create index channel_inbox_user_idx on public.channel_inbox (user_id, created_at desc);
alter table public.channel_inbox enable row level security;
create policy "server only" on public.channel_inbox
  for all to anon, authenticated using (false) with check (false);
