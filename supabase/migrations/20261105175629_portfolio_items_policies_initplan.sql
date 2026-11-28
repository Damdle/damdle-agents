-- Evaluate auth.uid() once per query instead of once per row (database advisor: auth_rls_initplan).
alter policy "portfolio add own" on public.portfolio_items

  with check (((user_id = (select auth.uid())) AND (NOT private.is_suspended((select auth.uid())))));
alter policy "portfolio delete own" on public.portfolio_items
  using ((user_id = (select auth.uid())));
alter policy "portfolio edit own" on public.portfolio_items
  using ((user_id = (select auth.uid())))
  with check ((user_id = (select auth.uid())));
alter policy "portfolio visible with the profile" on public.portfolio_items
  using (((user_id = (select auth.uid())) OR (EXISTS ( SELECT 1 FROM profiles p WHERE ((p.id = portfolio_items.user_id) AND p.is_discoverable AND (p.suspended_at IS NULL)))) OR private.are_connected((select auth.uid()), user_id)));
