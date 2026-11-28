-- Partner integrations (master doc section 31 phase 4), part 4: find a valid key by its hash. Server-only.

create or replace function public.api_key_lookup(p_hash text)
returns table (id uuid, organisation_id uuid, created_by uuid, organisation_name text)
language plpgsql security definer set search_path = public as $$
begin
  return query
    update public.api_keys k set last_used_at = now()
    from public.organisations o
    where k.key_hash = p_hash and k.revoked_at is null and o.id = k.organisation_id and o.hidden_at is null
    returning k.id, k.organisation_id, k.created_by, o.name;
end;
$$;
revoke execute on function public.api_key_lookup(text) from public, anon, authenticated;
grant execute on function public.api_key_lookup(text) to service_role;
