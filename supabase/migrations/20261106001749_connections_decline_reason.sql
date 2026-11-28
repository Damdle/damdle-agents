-- Why a request was declined. Optional; 'expired' is set by the daily job.
alter table public.connections
  add column decline_reason text
  check (decline_reason in ('not_a_fit', 'no_capacity', 'not_now', 'expired'));
