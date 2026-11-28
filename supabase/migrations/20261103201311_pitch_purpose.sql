-- New connection purpose for pitch requests. Kept in its own migration because a new
-- enum value cannot be used in the same transaction that adds it.
alter type public.connection_purpose add value if not exists 'pitch';
