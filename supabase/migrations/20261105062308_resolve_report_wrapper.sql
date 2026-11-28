alter function public.resolve_report(uuid, text, text) set schema private;
create function public.resolve_report(report_id uuid, decision text, note text default null) returns void
language sql volatile security invoker set search_path = public as $$ select private.resolve_report(report_id, decision, note); $$;
grant execute on function private.resolve_report(uuid, text, text) to authenticated;
revoke execute on function public.resolve_report(uuid, text, text) from public, anon;
grant execute on function public.resolve_report(uuid, text, text) to authenticated;
