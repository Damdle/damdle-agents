-- Evaluate auth.uid() once per query instead of once per row (database advisor: auth_rls_initplan).
alter policy "owners add roles" on public.open_roles

  with check ((private.is_project_owner(project_id) AND (created_by = (select auth.uid())) AND (NOT private.is_suspended((select auth.uid())))));
