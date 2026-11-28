-- Evaluate auth.uid() once per query instead of once per row (database advisor: auth_rls_initplan).
alter policy "author or owner removes a message" on public.team_messages
  using (((author_id = (select auth.uid())) OR private.is_project_owner(project_id)));
alter policy "team posts to the thread" on public.team_messages

  with check ((private.is_project_member(project_id) AND (author_id = (select auth.uid())) AND (NOT private.is_suspended((select auth.uid())))));
