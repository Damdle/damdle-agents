-- Profile links are rendered as clickable addresses, so the database only accepts http(s) links
-- under the three known keys. Stops a direct API write from storing a javascript: address.
alter table public.profiles
  add constraint profiles_links_check check (
    jsonb_typeof(links) = 'object'
    and (links - 'website' - 'linkedin' - 'github') = '{}'::jsonb
    and coalesce(links ->> 'website', '') ~* '^(https?://[^[:space:]]+)?$' and char_length(coalesce(links ->> 'website', '')) <= 300
    and coalesce(links ->> 'linkedin', '') ~* '^(https?://[^[:space:]]+)?$' and char_length(coalesce(links ->> 'linkedin', '')) <= 300
    and coalesce(links ->> 'github', '') ~* '^(https?://[^[:space:]]+)?$' and char_length(coalesce(links ->> 'github', '')) <= 300
  );
