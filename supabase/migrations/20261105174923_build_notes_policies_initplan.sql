-- Evaluate auth.uid() once per query instead of once per row (database advisor: auth_rls_initplan).
alter policy "author or owner removes notes" on public.build_notes
  using (((author_id = (select auth.uid())) OR private.is_project_owner(project_id)));
alter policy "team adds notes" on public.build_notes

  with check ((private.is_project_member(project_id) AND (author_id = (select auth.uid())) AND (NOT private.is_suspended((select auth.uid())))));
