-- Evaluate auth.uid() once per query instead of once per row (database advisor: auth_rls_initplan).
alter policy "owner adds materials" on public.pitch_materials

  with check ((private.is_project_owner(project_id) AND (created_by = (select auth.uid()))));
