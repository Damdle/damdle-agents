-- Every builder gets a personal agent. This adds its kind; it lives in its own migration because
-- Postgres cannot use a new enum value in the same transaction that adds it.
alter type public.agent_kind add value if not exists 'personal';
