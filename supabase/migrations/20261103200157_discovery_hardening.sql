-- Discovery: connection participants can see each other's profiles, and connection
-- rows are tamper-proof apart from the recipient's response.

create index if not exists profiles_discover_idx on public.profiles (is_discoverable, updated_at desc);

-- A person who has an open or accepted connection with you stays visible to you,
-- even if they are not discoverable in search.
create policy "profiles visible to connection participants" on public.profiles
  for select to authenticated using (
    exists (
      select 1
      from public.connections c
      where c.status in ('pending', 'accepted')
        and (
          (c.requester_id = auth.uid() and c.recipient_id = profiles.id)
          or (c.recipient_id = auth.uid() and c.requester_id = profiles.id)
        )
    )
  );

-- Recipients may only move a pending request to accepted, declined or blocked.
-- Nothing else on the row can change.
create or replace function public.connections_guard()
returns trigger language plpgsql as $$
begin
  if new.requester_id is distinct from old.requester_id
     or new.recipient_id is distinct from old.recipient_id
     or new.message is distinct from old.message
     or new.created_at is distinct from old.created_at then
    raise exception 'Only the status of a connection can change';
  end if;
  if new.status is distinct from old.status and old.status <> 'pending' then
    raise exception 'Only pending requests can be answered';
  end if;
  if new.status = 'pending' and old.status <> 'pending' then
    raise exception 'A request cannot return to pending';
  end if;
  return new;
end;
$$;

create trigger connections_guard before update on public.connections
  for each row execute function public.connections_guard();
