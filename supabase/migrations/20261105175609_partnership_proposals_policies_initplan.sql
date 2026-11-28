-- Evaluate auth.uid() once per query instead of once per row (database advisor: auth_rls_initplan).
alter policy "owners propose" on public.partnership_proposals

  with check ((private.is_project_owner(project_id) AND private.project_is_public(project_id) AND (proposed_by = (select auth.uid())) AND (status = 'sent'::text) AND (NOT private.is_suspended((select auth.uid()))) AND (NOT private.is_organisation_admin(organisation_id)) AND (EXISTS ( SELECT 1 FROM organisations o WHERE ((o.id = partnership_proposals.organisation_id) AND (o.hidden_at IS NULL))))));
