-- Evaluate auth.uid() once per query instead of once per row (database advisor: auth_rls_initplan).
alter policy "saved searches own" on public.saved_searches
  using ((user_id = (select auth.uid())))
  with check ((user_id = (select auth.uid())));
