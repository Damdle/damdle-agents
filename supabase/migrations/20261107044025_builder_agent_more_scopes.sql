update public.agents
set scopes = (select array_agg(distinct s) from unnest(scopes || array['write:connection', 'write:post']) s)
where slug = 'builder' and kind = 'first_party';
