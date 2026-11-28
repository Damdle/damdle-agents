alter function public.is_moderator() set schema private;
create function public.is_moderator() returns boolean
language sql stable security invoker set search_path = public as $$ select private.is_moderator(); $$;
