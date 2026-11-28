-- One read policy instead of two: your own reports, or all of them for moderators.
alter policy "reports read own" on public.reports
  using ((reporter_id = (select auth.uid())) or private.is_moderator());
drop policy "reports readable by moderators" on public.reports;
