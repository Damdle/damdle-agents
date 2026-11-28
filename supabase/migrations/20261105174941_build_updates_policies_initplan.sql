-- Evaluate auth.uid() once per query instead of once per row (database advisor: auth_rls_initplan).
alter policy "author or owner removes an update" on public.build_updates
  using (((author_id = (select auth.uid())) OR private.is_project_owner(project_id)));
alter policy "team writes the log" on public.build_updates

  with check ((private.is_project_member(project_id) AND (author_id = (select auth.uid())) AND (NOT private.is_suspended((select auth.uid())))));
