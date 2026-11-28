-- ---------------------------------------------------------------------------------------------
-- Token rotation and revoke. A leaked token can now be replaced or cut off by whoever holds it.
--   * rotate_agent_token(): the presented token is revoked and a new one with the same scopes is issued.
--   * revoke_agent_token(): the presented token is revoked. Revoking the last token leaves the identity unable
--     to act until it is suspended or removed, by design: there is no other way to prove who it is.
-- Both are server-only. At most 3 live tokens per identity and 5 new tokens an hour.
-- ---------------------------------------------------------------------------------------------
create or replace function public.rotate_agent_token(p_token_hash text, p_new_prefix text, p_new_hash text)
returns text[]
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
  old_scopes text[];
begin
  ident := private.agent_for_scope(p_token_hash, 'directory:read');
  if (select count(*) from public.agent_identity_tokens where identity_id = ident.id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many new tokens. Try again later.' using errcode = 'P0429';
  end if;
  select scopes into old_scopes from public.agent_identity_tokens where token_hash = p_token_hash;
  update public.agent_identity_tokens set revoked_at = now() where token_hash = p_token_hash and revoked_at is null;
  insert into public.agent_identity_tokens (identity_id, prefix, token_hash, scopes)
  values (ident.id, p_new_prefix, p_new_hash, old_scopes);
  return old_scopes;
end;
$$;
revoke execute on function public.rotate_agent_token(text, text, text) from public, anon, authenticated;

create or replace function public.revoke_agent_token(p_token_hash text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  ident public.agent_identities;
  n integer;
begin
  ident := private.agent_for_scope(p_token_hash, 'directory:read');
  update public.agent_identity_tokens set revoked_at = now() where token_hash = p_token_hash and revoked_at is null and identity_id = ident.id;
  get diagnostics n = row_count;
  return n = 1;
end;
$$;
revoke execute on function public.revoke_agent_token(text) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.rotate_agent_token(text, text, text) to service_role;
    grant execute on function public.revoke_agent_token(text) to service_role;
  end if;
end;
$$;
