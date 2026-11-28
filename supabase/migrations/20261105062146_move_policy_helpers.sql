-- Helpers that only row level security policies call. Policies follow a moved function automatically.
alter function public.is_role_owner(uuid) set schema private;
alter function public.is_suspended(uuid) set schema private;
alter function public.are_connected(uuid, uuid) set schema private;
alter function public.is_connection_participant(uuid, boolean) set schema private;
alter function public.is_project_invitee(uuid) set schema private;
alter function public.project_is_public(uuid) set schema private;
alter function public.project_pitched_to_me(uuid) set schema private;
alter function public.accepts_guidance(uuid) set schema private;
alter function public.accepts_pitches(uuid) set schema private;
alter function public.is_project_member(uuid) set schema private;
