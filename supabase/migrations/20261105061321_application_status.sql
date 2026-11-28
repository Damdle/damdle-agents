-- Applications you track: where each one stands, with a private note.
alter table public.applications
  add column if not exists status text not null default 'applied'
    check (status in ('applied', 'interview', 'accepted', 'declined', 'withdrawn')),
  add column if not exists note text check (note is null or char_length(note) <= 300);
