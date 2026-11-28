-- It only checks a role and raises an error, so it doesn't need the owner's rights.
alter function public.require_moderator() security invoker;
