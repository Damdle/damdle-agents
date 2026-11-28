-- Evaluate auth.uid() once per query instead of once per row (database advisor: auth_rls_initplan).
alter policy "admins add webhooks" on public.webhooks

  with check ((private.is_organisation_admin(organisation_id) AND (created_by = (select auth.uid())) AND (NOT private.is_suspended((select auth.uid())))));
