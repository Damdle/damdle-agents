-- When the recipient was last reminded about a pending request (at most once).
alter table public.connections add column reminded_at timestamptz;
