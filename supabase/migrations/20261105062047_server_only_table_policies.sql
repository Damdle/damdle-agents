-- Tables only the server touches (it uses the secret key, which skips row level security). An explicit
-- policy that matches nothing says so, and keeps the database advisor quiet.
create policy "server only" on public.api_hits
  for all to anon, authenticated using (false) with check (false);
create policy "server only" on public.email_throttle
  for all to anon, authenticated using (false) with check (false);
create policy "server only" on public.work_email_verifications
  for all to anon, authenticated using (false) with check (false);
