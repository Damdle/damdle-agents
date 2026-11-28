-- Trigger functions run when their table changes; nobody should be able to call them directly.
revoke execute on function public.api_keys_limit() from public, anon, authenticated;
revoke execute on function public.build_updates_limit() from public, anon, authenticated;
revoke execute on function public.fundraising_leads_limit() from public, anon, authenticated;
revoke execute on function public.notify_partnerships() from public, anon, authenticated;
revoke execute on function public.notify_role_interest() from public, anon, authenticated;
revoke execute on function public.open_roles_limit() from public, anon, authenticated;
revoke execute on function public.partnership_proposals_limit() from public, anon, authenticated;
revoke execute on function public.pitch_materials_limit() from public, anon, authenticated;
revoke execute on function public.portfolio_limit() from public, anon, authenticated;
revoke execute on function public.project_invites_limit() from public, anon, authenticated;
revoke execute on function public.saved_searches_limit() from public, anon, authenticated;
revoke execute on function public.team_messages_limit() from public, anon, authenticated;
revoke execute on function public.webhooks_limit() from public, anon, authenticated;
