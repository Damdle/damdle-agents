alter function public.review_resource(uuid, text, text) set schema private;
create function public.review_resource(resource_id uuid, decision text, note text default null) returns void
language sql volatile security invoker set search_path = public as $$ select private.review_resource(resource_id, decision, note); $$;
grant execute on function private.review_resource(uuid, text, text) to authenticated;
revoke execute on function public.review_resource(uuid, text, text) from public, anon;
grant execute on function public.review_resource(uuid, text, text) to authenticated;
