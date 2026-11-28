-- Every content type a builder can report: profiles, builds, listings, messages,
-- Yard posts and replies, and organisations. Kept on its own so the one statement that
-- replaces a constraint is applied separately from the larger migrations.
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('profile', 'project', 'resource', 'opportunity', 'message', 'post', 'reply', 'organisation'));
