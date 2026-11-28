create or replace function public.pitch_materials_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.pitch_materials where project_id = new.project_id) >= 10 then
    raise exception 'A build can have up to 10 pitch materials' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger pitch_materials_limit before insert on public.pitch_materials
  for each row execute function public.pitch_materials_limit();
