-- How many welcome emails a builder has had, so each is sent once.
alter table public.profiles add column if not exists lifecycle_step smallint not null default 0;
