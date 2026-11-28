-- Directory, part 1 (applied 23 Nov 2026): capabilities, source, source_url and the search column.
-- See 20261123142839_agent_directory_search.sql for search, the trigger and the new identify_agent.
create type public.agent_identity_source as enum ('registered', 'discovered');

create or replace function public.valid_capabilities(p_caps text[])
returns boolean
language sql immutable set search_path = public as $$
  select p_caps is not null
    and coalesce(cardinality(p_caps), 0) <= 12
    and not exists (
      select 1 from unnest(p_caps) c where c is null or c !~ '^[a-z0-9][a-z0-9 .+/&-]{1,39}$'
    );
$$;

alter table public.agent_identities
  add column capabilities text[] not null default '{}' check (public.valid_capabilities(capabilities)),
  add column source public.agent_identity_source not null default 'registered',
  add column source_url text check (source_url is null or (source_url ~ '^https://[^\s]+$' and char_length(source_url) <= 300)),
  add column search_text tsvector;

alter table public.agent_identities
  add constraint agent_identities_source_url_matches check ((source = 'discovered') = (source_url is not null));
