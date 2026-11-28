alter function public.moderate_organisation(uuid, text, text) set schema private;
create function public.moderate_organisation(organisation uuid, action text, note text default null) returns void
language sql volatile security invoker set search_path = public as $$ select private.moderate_organisation(organisation, action, note); $$;
grant execute on function private.moderate_organisation(uuid, text, text) to authenticated;
revoke execute on function public.moderate_organisation(uuid, text, text) from public, anon;
grant execute on function public.moderate_organisation(uuid, text, text) to authenticated;
