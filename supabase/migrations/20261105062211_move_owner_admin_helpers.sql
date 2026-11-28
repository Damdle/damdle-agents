-- Called by policies and by name from other functions and the app, so each leaves a public wrapper behind.
alter function public.is_project_owner(uuid) set schema private;
create function public.is_project_owner(pid uuid) returns boolean
language sql stable security invoker set search_path = public as $$ select private.is_project_owner(pid); $$;
alter function public.is_organisation_admin(uuid) set schema private;
create function public.is_organisation_admin(oid uuid) returns boolean
language sql stable security invoker set search_path = public as $$ select private.is_organisation_admin(oid); $$;
