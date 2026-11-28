alter function public.set_content_hidden(text, uuid, boolean, text) set schema private;
create function public.set_content_hidden(content_type text, content_id uuid, hide boolean, note text default null) returns void
language sql volatile security invoker set search_path = public as $$ select private.set_content_hidden(content_type, content_id, hide, note); $$;
grant execute on function private.set_content_hidden(text, uuid, boolean, text) to authenticated;
revoke execute on function public.set_content_hidden(text, uuid, boolean, text) from public, anon;
grant execute on function public.set_content_hidden(text, uuid, boolean, text) to authenticated;
