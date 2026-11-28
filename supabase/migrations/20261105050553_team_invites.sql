-- Invite beyond your connections: owners can invite any builder who is visible in Discover (or who
-- they're connected with). The invitee still accepts or declines, and a build can have at most ten
-- invitations waiting. Altered in place rather than dropped and recreated.
alter policy "owners invite connections" on public.project_members rename to "owners invite builders";
alter policy "owners invite builders" on public.project_members
  with check (
    public.is_project_owner(project_id)
    and status = 'invited'
    and invited_by = auth.uid()
    and user_id <> auth.uid()
    and not public.is_suspended(user_id)
    and (
      public.are_connected(auth.uid(), user_id)
      or exists (select 1 from public.profiles p where p.id = user_id and p.is_discoverable)
    )
  );

create or replace function public.project_invites_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'invited'
     and (select count(*) from public.project_members where project_id = new.project_id and status = 'invited') >= 10 then
    raise exception 'Ten invitations are already waiting. Wait for replies before inviting more.' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger project_invites_limit before insert on public.project_members
  for each row execute function public.project_invites_limit();
