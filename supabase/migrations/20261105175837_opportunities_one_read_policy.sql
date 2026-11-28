-- One read policy instead of two. Moderators see everything, as before.
alter policy "opportunities published are public" on public.opportunities
  using ((status = 'published'::listing_status) or (submitted_by = (select auth.uid())) or private.is_moderator());
drop policy "opportunities readable by moderators" on public.opportunities;
