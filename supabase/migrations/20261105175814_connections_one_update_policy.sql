-- One update policy instead of two (database advisor: multiple_permissive_policies). Same rule: you can
-- update a connection you started or one sent to you; the guard trigger decides what you may change.
alter policy "connections block as requester" on public.connections
  using ((requester_id = (select auth.uid())) or (recipient_id = (select auth.uid())))
  with check ((requester_id = (select auth.uid())) or (recipient_id = (select auth.uid())));
drop policy "connections respond as recipient" on public.connections;
