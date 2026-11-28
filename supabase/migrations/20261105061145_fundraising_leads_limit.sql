-- A pipeline is a working list, not an archive: at most 100 leads per build.
create or replace function public.fundraising_leads_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.fundraising_leads where project_id = new.project_id) >= 100 then
    raise exception 'A pipeline can hold up to 100 investors' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger fundraising_leads_limit before insert on public.fundraising_leads
  for each row execute function public.fundraising_leads_limit();
