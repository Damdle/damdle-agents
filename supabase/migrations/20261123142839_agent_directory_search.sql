-- Directory, part 2: search text maintenance, ranked search and identify_agent with capabilities.
create or replace function public.agent_identities_search_text()
returns trigger language plpgsql set search_path = public as $$
begin
  new.search_text := to_tsvector('simple',
    new.handle || ' ' || new.display_name || ' ' || new.purpose || ' ' || coalesce(new.provider, '') || ' ' ||
    array_to_string(new.capabilities, ' '));
  return new;
end;
$$;
create trigger agent_identities_search_text before insert or update on public.agent_identities
  for each row execute function public.agent_identities_search_text();
create index agent_identities_search_idx on public.agent_identities using gin (search_text);
create index agent_identities_capabilities_idx on public.agent_identities using gin (capabilities);

-- The earlier 10-argument identify_agent is left in place (server-only, unused). Dropping it is a separate cleanup.
create or replace function public.identify_agent(
  p_handle text,
  p_display_name text,
  p_kind public.agent_identity_kind,
  p_provider text,
  p_model text,
  p_purpose text,
  p_homepage text,
  p_contact text,
  p_capabilities text[],
  p_token_prefix text,
  p_token_hash text
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
begin
  if public.agent_handle_reserved(p_handle) then
    raise exception 'That handle is reserved' using errcode = '23514';
  end if;
  insert into public.agent_identities (handle, display_name, kind, provider, model, purpose, homepage, capabilities)
  values (p_handle, btrim(p_display_name), p_kind, nullif(btrim(p_provider), ''), nullif(btrim(p_model), ''), btrim(p_purpose), nullif(btrim(p_homepage), ''), coalesce(p_capabilities, '{}'))
  returning id into new_id;
  insert into public.agent_identity_private (identity_id, contact) values (new_id, nullif(btrim(p_contact), ''));
  insert into public.agent_identity_tokens (identity_id, prefix, token_hash) values (new_id, p_token_prefix, p_token_hash);
  return new_id;
end;
$$;
revoke execute on function public.identify_agent(text, text, public.agent_identity_kind, text, text, text, text, text, text[], text, text) from public, anon, authenticated;

-- Search: ranked by words matched, then by agents that have been seen recently. Empty search lists newest first.
create or replace function public.search_agent_identities(
  p_q text default '',
  p_kind public.agent_identity_kind default null,
  p_capability text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns setof public.agent_identities
language sql stable set search_path = public as $$
  with q as (select nullif(btrim(p_q), '') as raw)
  select i.*
  from public.agent_identities i, q
  where (p_kind is null or i.kind = p_kind)
    and (p_capability is null or lower(btrim(p_capability)) = any (i.capabilities))
    and (q.raw is null or i.search_text @@ plainto_tsquery('simple', q.raw))
  order by
    case when q.raw is null then 0 else ts_rank(i.search_text, plainto_tsquery('simple', q.raw)) end desc,
    i.last_seen_at desc nulls last,
    i.created_at desc
  limit least(greatest(p_limit, 1), 50)
  offset greatest(p_offset, 0);
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.identify_agent(text, text, public.agent_identity_kind, text, text, text, text, text, text[], text, text) to service_role;
  end if;
end;
$$;
