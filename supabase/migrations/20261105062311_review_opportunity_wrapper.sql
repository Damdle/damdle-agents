alter function public.review_opportunity(uuid, text, text) set schema private;
create function public.review_opportunity(opportunity_id uuid, decision text, note text default null) returns void
language sql volatile security invoker set search_path = public as $$ select private.review_opportunity(opportunity_id, decision, note); $$;
grant execute on function private.review_opportunity(uuid, text, text) to authenticated;
revoke execute on function public.review_opportunity(uuid, text, text) from public, anon;
grant execute on function public.review_opportunity(uuid, text, text) to authenticated;
