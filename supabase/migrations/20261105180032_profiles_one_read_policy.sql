-- One read policy instead of two: discoverable profiles, your own, moderators', and people you have a live
-- connection with.
alter policy "profiles readable when discoverable or own" on public.profiles
  using (
    (is_discoverable and suspended_at is null)
    or (id = (select auth.uid()))
    or private.is_moderator()
    or exists (
      select 1 from public.connections c
      where c.status = any (array['pending'::connection_status, 'accepted'::connection_status])
        and (
          (c.requester_id = (select auth.uid()) and c.recipient_id = profiles.id)
          or (c.recipient_id = (select auth.uid()) and c.requester_id = profiles.id)
        )
    )
  );
drop policy "profiles visible to connection participants" on public.profiles;
