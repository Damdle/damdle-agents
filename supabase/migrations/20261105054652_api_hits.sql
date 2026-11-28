-- Partner integrations (master doc section 31 phase 4), part 3: a per-minute request counter. Server-only: no policies.

create table public.api_hits (
  key_id uuid not null references public.api_keys (id) on delete cascade,
  minute timestamptz not null,
  hits integer not null default 0,
  primary key (key_id, minute)
);
alter table public.api_hits enable row level security;
