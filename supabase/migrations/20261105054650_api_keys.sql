-- Partner integrations (master doc section 31 phase 4), part 1: API keys, stored only as hashes. Organisations' admins create and revoke them.

create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  prefix text not null check (char_length(prefix) between 6 and 16),
  key_hash text not null unique check (char_length(key_hash) = 64),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index api_keys_org_idx on public.api_keys (organisation_id, created_at desc);
create index api_keys_created_by_idx on public.api_keys (created_by);
alter table public.api_keys enable row level security;

create policy "keys visible to the organisation's admins" on public.api_keys
  for select to authenticated using (public.is_organisation_admin(organisation_id));
create policy "admins create keys" on public.api_keys
  for insert to authenticated with check (
    public.is_organisation_admin(organisation_id) and created_by = auth.uid() and revoked_at is null
    and not public.is_suspended(auth.uid())
  );
create policy "admins revoke keys" on public.api_keys
  for update to authenticated using (public.is_organisation_admin(organisation_id)) with check (public.is_organisation_admin(organisation_id));

-- Admins can only revoke a key, never change what it is.
create or replace function public.api_keys_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.organisation_id is distinct from old.organisation_id or new.name is distinct from old.name
    or new.prefix is distinct from old.prefix or new.key_hash is distinct from old.key_hash
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at
    or new.last_used_at is distinct from old.last_used_at or (old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at)
  ) then
    raise exception 'A key can only be revoked';
  end if;
  return new;
end;
$$;
create trigger api_keys_guard before update on public.api_keys
  for each row execute function public.api_keys_guard();

create or replace function public.api_keys_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.api_keys where organisation_id = new.organisation_id and revoked_at is null) >= 5 then
    raise exception 'An organisation can have up to 5 active keys' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger api_keys_limit before insert on public.api_keys
  for each row execute function public.api_keys_limit();
