-- Evaluate auth.uid() once per query instead of once per row (database advisor: auth_rls_initplan).
alter policy "interest visible to you and the build owner" on public.role_interests
  using (((user_id = (select auth.uid())) OR private.is_role_owner(role_id)));
alter policy "say you are interested" on public.role_interests

  with check (((user_id = (select auth.uid())) AND (NOT private.is_suspended((select auth.uid()))) AND (EXISTS ( SELECT 1 FROM open_roles r WHERE ((r.id = role_interests.role_id) AND (r.status = 'open'::text) AND private.project_is_public(r.project_id) AND (NOT private.is_project_member(r.project_id)))))));
alter policy "withdraw interest" on public.role_interests
  using (((user_id = (select auth.uid())) OR private.is_role_owner(role_id)));
