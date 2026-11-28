-- One read policy instead of two. Moderators see everything, as before.
alter policy "resources published are public" on public.resources
  using ((status = 'published'::listing_status) or (submitted_by = (select auth.uid())) or private.is_moderator());
drop policy "resources readable by moderators" on public.resources;
