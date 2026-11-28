-- Partner integrations (master doc section 31 phase 4), part 6: record a webhook attempt; five failures in a row switch it off. Server-only.

create or replace function public.webhook_result(p_id uuid, p_status integer)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.webhooks set
    last_status = p_status,
    last_attempt_at = now(),
    failure_count = case when p_status between 200 and 299 then 0 else failure_count + 1 end,
    active = case when p_status between 200 and 299 then active else (failure_count + 1) < 5 end
  where id = p_id;
end;
$$;
revoke execute on function public.webhook_result(uuid, integer) from public, anon, authenticated;
grant execute on function public.webhook_result(uuid, integer) to service_role;
