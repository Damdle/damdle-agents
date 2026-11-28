-- Evaluate auth.uid() once per query instead of once per row (database advisor: auth_rls_initplan).
alter policy "owners invite builders" on public.project_members

  with check ((private.is_project_owner(project_id) AND (status = 'invited'::member_status) AND (invited_by = (select auth.uid())) AND (user_id <> (select auth.uid())) AND (NOT private.is_suspended(user_id)) AND (private.are_connected((select auth.uid()), user_id) OR (EXISTS ( SELECT 1 FROM profiles p WHERE ((p.id = project_members.user_id) AND p.is_discoverable))))));
