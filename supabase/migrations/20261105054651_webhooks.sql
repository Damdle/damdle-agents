-- Partner integrations (master doc section 31 phase 4), part 2: webhooks, with the organisation's admins in control.

create table public.webhooks (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  url text not null check (char_length(url) <= 300 and url ~* '^https://'),
  secret text not null check (char_length(secret) between 16 and 80),
  active boolean not null default true,
  failure_count integer not null default 0,
  last_status integer,
  last_attempt_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index webhooks_org_idx on public.webhooks (organisation_id);
create index webhooks_created_by_idx on public.webhooks (created_by);
alter table public.webhooks enable row level security;

create policy "webhooks for the organisation's admins" on public.webhooks
  for select to authenticated using (public.is_organisation_admin(organisation_id));
create policy "admins add webhooks" on public.webhooks
  for insert to authenticated with check (
    public.is_organisation_admin(organisation_id) and created_by = auth.uid() and not public.is_suspended(auth.uid())
  );
create policy "admins remove webhooks" on public.webhooks
  for delete to authenticated using (public.is_organisation_admin(organisation_id));
create policy "admins switch webhooks on or off" on public.webhooks
  for update to authenticated using (public.is_organisation_admin(organisation_id)) with check (public.is_organisation_admin(organisation_id));

create or replace function public.webhooks_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.organisation_id is distinct from old.organisation_id or new.url is distinct from old.url
    or new.secret is distinct from old.secret or new.created_by is distinct from old.created_by
    or new.failure_count is distinct from old.failure_count or new.last_status is distinct from old.last_status
    or new.last_attempt_at is distinct from old.last_attempt_at or new.created_at is distinct from old.created_at
  ) then
    raise exception 'A webhook can only be switched on or off';
  end if;
  return new;
end;
$$;
create trigger webhooks_guard before update on public.webhooks
  for each row execute function public.webhooks_guard();

create or replace function public.webhooks_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.webhooks where organisation_id = new.organisation_id) >= 3 then
    raise exception 'An organisation can have up to 3 webhooks' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger webhooks_limit before insert on public.webhooks
  for each row execute function public.webhooks_limit();
