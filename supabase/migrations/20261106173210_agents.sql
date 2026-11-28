-- The Crew: agents people can rent, run in chat, and publish.
-- Everything an agent does goes through the signed-in builder's own permissions (row level security
-- still applies), writes are proposals the builder must approve, and every call is logged.

create type public.agent_kind as enum ('first_party', 'third_party');
create type public.agent_status as enum ('draft', 'in_review', 'published', 'rejected', 'suspended');
create type public.rental_status as enum ('pending_approval', 'active', 'paused', 'ended');
create type public.agent_action_status as enum ('proposed', 'declined', 'executed', 'failed', 'expired');

-- ---------------------------------------------------------------------------------------------
-- Agents. Instructions live in agent_specs so renters can never read what a creator wrote.
-- ---------------------------------------------------------------------------------------------
create table public.agents (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  tagline text not null check (char_length(btrim(tagline)) between 5 and 140),
  description text check (description is null or char_length(description) <= 2000),
  kind public.agent_kind not null default 'third_party',
  creator_id uuid references public.profiles (id) on delete set null,
  status public.agent_status not null default 'draft',
  use_cases text[] not null default '{}'
    check (use_cases <@ array['general', 'toolbox', 'opportunities', 'people', 'guidance', 'planning', 'pitch']::text[] and cardinality(use_cases) <= 4),
  scopes text[] not null default '{}'
    check (scopes <@ array['read:toolbox', 'read:opportunities', 'read:people', 'read:builds', 'read:my_build', 'read:collection',
                           'draft:message', 'write:save', 'write:milestone', 'write:connection', 'write:post']::text[]),
  starter_prompts text[] not null default '{}'
    check (cardinality(starter_prompts) <= 4 and char_length(array_to_string(starter_prompts, '')) <= 560),
  avatar text check (avatar is null or avatar ~ '^/brand/[a-z0-9-]+\.webp$'),
  version integer not null default 1,
  review_note text check (review_note is null or char_length(review_note) <= 500),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index agents_status_idx on public.agents (status, created_at desc);
create index agents_creator_idx on public.agents (creator_id);
create index agents_reviewed_by_idx on public.agents (reviewed_by);
alter table public.agents enable row level security;

create policy "published agents are public; creators and moderators see more" on public.agents
  for select to anon, authenticated using (
    status = 'published' or creator_id = (select auth.uid()) or (select private.is_moderator())
  );
create policy "builders create their own agents" on public.agents
  for insert to authenticated with check (
    creator_id = (select auth.uid()) and kind = 'third_party' and status in ('draft', 'in_review')
    and not private.is_suspended((select auth.uid()))
  );
create policy "creators edit their own agents" on public.agents
  for update to authenticated using (creator_id = (select auth.uid())) with check (creator_id = (select auth.uid()));
create policy "creators delete drafts" on public.agents
  for delete to authenticated using (creator_id = (select auth.uid()) and status in ('draft', 'rejected'));

create or replace function public.agents_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then
    new.updated_at := now();
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.avatar is not null then raise exception 'Creators cannot set an avatar'; end if;
    new.review_note := null; new.reviewed_by := null; new.reviewed_at := null; new.version := 1;
    if (select count(*) from public.agents where creator_id = new.creator_id) >= 10 then
      raise exception 'You can have up to 10 agents' using errcode = 'P0429';
    end if;
    return new;
  end if;
  if new.kind is distinct from old.kind or new.creator_id is distinct from old.creator_id
     or new.slug is distinct from old.slug or new.created_at is distinct from old.created_at
     or new.avatar is distinct from old.avatar or new.reviewed_by is distinct from old.reviewed_by
     or new.reviewed_at is distinct from old.reviewed_at or new.review_note is distinct from old.review_note
     or new.version is distinct from old.version then
    raise exception 'That cannot be changed here';
  end if;
  if new.status is distinct from old.status and not (
    (old.status = 'draft' and new.status = 'in_review') or (old.status = 'in_review' and new.status = 'draft')
    or (old.status = 'rejected' and new.status in ('draft', 'in_review'))
    or (old.status = 'published' and new.status in ('draft', 'in_review'))
  ) then
    raise exception 'That status change is not allowed';
  end if;
  -- Changing what a published agent does or asks for sends it back for review.
  if old.status = 'published' and new.status = 'published' and (
    new.name is distinct from old.name or new.tagline is distinct from old.tagline
    or new.description is distinct from old.description or new.use_cases is distinct from old.use_cases
    or new.scopes is distinct from old.scopes or new.starter_prompts is distinct from old.starter_prompts
  ) then
    new.status := 'in_review';
  end if;
  if new.status = 'in_review' and old.status is distinct from 'in_review' then
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger agents_guard before insert or update on public.agents
  for each row execute function public.agents_guard();

create table public.agent_specs (
  agent_id uuid primary key references public.agents (id) on delete cascade,
  instructions text not null check (char_length(btrim(instructions)) between 20 and 6000),
  updated_at timestamptz not null default now()
);
alter table public.agent_specs enable row level security;
create policy "creators and moderators read instructions" on public.agent_specs
  for select to authenticated using (
    (select private.is_moderator())
    or exists (select 1 from public.agents a where a.id = agent_id and a.creator_id = (select auth.uid()))
  );
create policy "creators write instructions" on public.agent_specs
  for insert to authenticated with check (
    exists (select 1 from public.agents a where a.id = agent_id and a.creator_id = (select auth.uid()))
  );
create policy "creators change instructions" on public.agent_specs
  for update to authenticated using (
    exists (select 1 from public.agents a where a.id = agent_id and a.creator_id = (select auth.uid()))
  ) with check (
    exists (select 1 from public.agents a where a.id = agent_id and a.creator_id = (select auth.uid()))
  );

-- Changing instructions on a published agent sends it back for review, so review cannot be skipped.
create or replace function public.agent_specs_review()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.instructions is distinct from old.instructions then
    update public.agents set status = 'in_review' where id = new.agent_id and status = 'published';
  end if;
  return new;
end;
$$;
create trigger agent_specs_review before update on public.agent_specs
  for each row execute function public.agent_specs_review();

-- ---------------------------------------------------------------------------------------------
-- Rentals: a builder (or their own agent, pending approval) brings an agent on, and grants scopes.
-- ---------------------------------------------------------------------------------------------
create table public.rentals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  status public.rental_status not null default 'active',
  granted_scopes text[] not null default '{}',
  daily_token_limit integer not null default 200000 check (daily_token_limit between 1000 and 2000000),
  requested_via text not null default 'web' check (requested_via in ('web', 'agent')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index rentals_one_live_idx on public.rentals (user_id, agent_id) where status <> 'ended';
create index rentals_agent_idx on public.rentals (agent_id);
alter table public.rentals enable row level security;

create policy "builders see their own rentals" on public.rentals
  for select to authenticated using (user_id = (select auth.uid()));
create policy "builders bring agents on" on public.rentals
  for insert to authenticated with check (
    user_id = (select auth.uid()) and status = 'active' and requested_via = 'web'
    and not private.is_suspended((select auth.uid()))
  );
create policy "builders manage their rentals" on public.rentals
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.rentals_guard()
returns trigger language plpgsql set search_path = public as $$
declare
  a public.agents;
begin
  if current_user not in ('authenticated', 'anon') then
    new.updated_at := now();
    return new;
  end if;
  select * into a from public.agents where id = new.agent_id;
  if a.id is null then raise exception 'No such agent'; end if;
  if not (new.granted_scopes <@ a.scopes) then
    raise exception 'An agent can only be given scopes it asks for';
  end if;
  if tg_op = 'INSERT' then
    if not (a.status = 'published' or a.creator_id = new.user_id) then
      raise exception 'That agent is not available';
    end if;
    if (select count(*) from public.rentals where user_id = new.user_id and status <> 'ended') >= 20 then
      raise exception 'You have a lot of agents on. End one first.' using errcode = 'P0429';
    end if;
    return new;
  end if;
  if new.user_id is distinct from old.user_id or new.agent_id is distinct from old.agent_id
     or new.created_at is distinct from old.created_at or new.requested_via is distinct from old.requested_via then
    raise exception 'That cannot be changed';
  end if;
  if new.status is distinct from old.status and not (
    (old.status = 'pending_approval' and new.status in ('active', 'ended'))
    or (old.status = 'active' and new.status in ('paused', 'ended'))
    or (old.status = 'paused' and new.status in ('active', 'ended'))
  ) then
    raise exception 'That status change is not allowed';
  end if;
  if new.status = 'ended' and old.status <> 'ended' then new.ended_at := now(); end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger rentals_guard before insert or update on public.rentals
  for each row execute function public.rentals_guard();

-- ---------------------------------------------------------------------------------------------
-- Conversations and messages. Builders write their own messages; the server writes the agent's.
-- ---------------------------------------------------------------------------------------------
create table public.agent_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  title text check (title is null or char_length(title) <= 120),
  page_context jsonb not null default '{}'::jsonb check (octet_length(page_context::text) <= 2000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index agent_conversations_user_idx on public.agent_conversations (user_id, updated_at desc);
create index agent_conversations_agent_idx on public.agent_conversations (agent_id);
alter table public.agent_conversations enable row level security;
create policy "builders see their conversations" on public.agent_conversations
  for select to authenticated using (user_id = (select auth.uid()));
create policy "builders start conversations with agents they have on" on public.agent_conversations
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.rentals r where r.user_id = (select auth.uid()) and r.agent_id = agent_conversations.agent_id and r.status = 'active')
  );
create policy "builders rename or archive conversations" on public.agent_conversations
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "builders delete conversations" on public.agent_conversations
  for delete to authenticated using (user_id = (select auth.uid()));

create table public.agent_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.agent_conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'tool')),
  parts jsonb not null check (octet_length(parts::text) <= 100000),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  created_at timestamptz not null default now()
);
create index agent_messages_conversation_idx on public.agent_messages (conversation_id, created_at);
alter table public.agent_messages enable row level security;
create policy "builders read their messages" on public.agent_messages
  for select to authenticated using (
    exists (select 1 from public.agent_conversations c where c.id = conversation_id and c.user_id = (select auth.uid()))
  );
create policy "builders write their own messages" on public.agent_messages
  for insert to authenticated with check (
    role = 'user' and exists (select 1 from public.agent_conversations c where c.id = conversation_id and c.user_id = (select auth.uid()))
  );

create or replace function public.agent_messages_limit()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and
     (select count(*) from public.agent_messages where conversation_id = new.conversation_id) >= 400 then
    raise exception 'This conversation is full. Start a new one.' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
create trigger agent_messages_limit before insert on public.agent_messages
  for each row execute function public.agent_messages_limit();

-- ---------------------------------------------------------------------------------------------
-- Actions: every tool call is logged. Writes are proposals that wait for the builder's approval.
-- Only the server inserts; a builder can read their own and decline a proposal.
-- ---------------------------------------------------------------------------------------------
create table public.agent_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  conversation_id uuid references public.agent_conversations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  tool text not null check (char_length(tool) between 1 and 60),
  risk text not null check (risk in ('read', 'draft', 'write')),
  summary text not null check (char_length(summary) <= 300),
  input jsonb not null default '{}'::jsonb check (octet_length(input::text) <= 20000),
  status public.agent_action_status not null default 'executed',
  result jsonb check (result is null or octet_length(result::text) <= 20000),
  error text check (error is null or char_length(error) <= 500),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  executed_at timestamptz,
  expires_at timestamptz not null default (now() + interval '1 day')
);
create index agent_actions_user_idx on public.agent_actions (user_id, created_at desc);
create index agent_actions_conversation_idx on public.agent_actions (conversation_id);
create index agent_actions_agent_idx on public.agent_actions (agent_id);
alter table public.agent_actions enable row level security;
create policy "builders read their agents' actions" on public.agent_actions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "builders decline proposals" on public.agent_actions
  for update to authenticated using (user_id = (select auth.uid()) and status = 'proposed')
  with check (user_id = (select auth.uid()) and status = 'declined');

create or replace function public.agent_actions_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.user_id is distinct from old.user_id or new.agent_id is distinct from old.agent_id
    or new.tool is distinct from old.tool or new.risk is distinct from old.risk
    or new.summary is distinct from old.summary or new.input is distinct from old.input
    or new.result is distinct from old.result or new.executed_at is distinct from old.executed_at
  ) then
    raise exception 'A proposal can only be declined';
  end if;
  if new.status = 'declined' and old.status = 'proposed' then new.decided_at := now(); end if;
  return new;
end;
$$;
create trigger agent_actions_guard before update on public.agent_actions
  for each row execute function public.agent_actions_guard();

-- ---------------------------------------------------------------------------------------------
-- Usage: tokens per call, for budgets. Builders can read their own; only the server writes.
-- ---------------------------------------------------------------------------------------------
create table public.agent_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  conversation_id uuid references public.agent_conversations (id) on delete set null,
  model text not null check (char_length(model) <= 80),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  created_at timestamptz not null default now()
);
create index agent_usage_user_idx on public.agent_usage (user_id, created_at desc);
create index agent_usage_agent_idx on public.agent_usage (agent_id);
create index agent_usage_conversation_idx on public.agent_usage (conversation_id);
alter table public.agent_usage enable row level security;
create policy "builders read their usage" on public.agent_usage
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------
-- Agent tokens: let a builder's own agent (software) browse the Crew and ask to bring agents on.
-- Stored only as hashes. A token can never act inside a builder's account: rental requests wait for approval.
-- ---------------------------------------------------------------------------------------------
create table public.agent_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  prefix text not null check (char_length(prefix) between 6 and 16),
  token_hash text not null unique check (char_length(token_hash) = 64),
  scopes text[] not null default '{}' check (scopes <@ array['catalogue:read', 'rental:request']::text[]),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index agent_tokens_user_idx on public.agent_tokens (user_id, created_at desc);
alter table public.agent_tokens enable row level security;
create policy "builders see their tokens" on public.agent_tokens
  for select to authenticated using (user_id = (select auth.uid()));
create policy "builders create tokens" on public.agent_tokens
  for insert to authenticated with check (
    user_id = (select auth.uid()) and revoked_at is null and not private.is_suspended((select auth.uid()))
  );
create policy "builders revoke tokens" on public.agent_tokens
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.agent_tokens_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if current_user in ('authenticated', 'anon') and
       (select count(*) from public.agent_tokens where user_id = new.user_id and revoked_at is null) >= 5 then
      raise exception 'You can have up to 5 active tokens' using errcode = 'P0429';
    end if;
    return new;
  end if;
  if current_user in ('authenticated', 'anon') and (
    new.user_id is distinct from old.user_id or new.name is distinct from old.name or new.prefix is distinct from old.prefix
    or new.token_hash is distinct from old.token_hash or new.scopes is distinct from old.scopes
    or new.created_at is distinct from old.created_at or new.last_used_at is distinct from old.last_used_at
    or (old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at)
  ) then
    raise exception 'A token can only be revoked';
  end if;
  return new;
end;
$$;
create trigger agent_tokens_guard before insert or update on public.agent_tokens
  for each row execute function public.agent_tokens_guard();

create table public.agent_token_hits (
  token_id uuid not null references public.agent_tokens (id) on delete cascade,
  minute timestamptz not null,
  hits integer not null default 0,
  primary key (token_id, minute)
);
alter table public.agent_token_hits enable row level security;
create policy "server only" on public.agent_token_hits
  for all to anon, authenticated using (false) with check (false);

create or replace function public.agent_token_hit(p_token uuid, p_max integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  insert into public.agent_token_hits (token_id, minute, hits)
  values (p_token, date_trunc('minute', now()), 1)
  on conflict (token_id, minute) do update set hits = public.agent_token_hits.hits + 1
  returning hits into n;
  return n <= greatest(p_max, 1);
end;
$$;
revoke execute on function public.agent_token_hit(uuid, integer) from public, anon, authenticated;
grant execute on function public.agent_token_hit(uuid, integer) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Reviews: renters rate the agents they have used.
-- ---------------------------------------------------------------------------------------------
create table public.agent_reviews (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text check (body is null or char_length(body) <= 600),
  created_at timestamptz not null default now(),
  unique (agent_id, user_id)
);
create index agent_reviews_user_idx on public.agent_reviews (user_id);
alter table public.agent_reviews enable row level security;
create policy "reviews of published agents are public" on public.agent_reviews
  for select to anon, authenticated using (
    exists (select 1 from public.agents a where a.id = agent_id and a.status = 'published')
  );
create policy "renters review agents they have used" on public.agent_reviews
  for insert to authenticated with check (
    user_id = (select auth.uid()) and not private.is_suspended((select auth.uid()))
    and exists (select 1 from public.rentals r where r.user_id = (select auth.uid()) and r.agent_id = agent_reviews.agent_id)
    and not exists (select 1 from public.agents a where a.id = agent_reviews.agent_id and a.creator_id = (select auth.uid()))
  );
create policy "reviewers edit their review" on public.agent_reviews
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "reviewers delete their review" on public.agent_reviews
  for delete to authenticated using (user_id = (select auth.uid()));

create view public.agent_ratings with (security_invoker = true) as
  select agent_id, round(avg(rating)::numeric, 1) as average, count(*)::integer as reviews
  from public.agent_reviews group by agent_id;

-- ---------------------------------------------------------------------------------------------
-- Moderator review of submitted agents (same shape as the other review functions).
-- ---------------------------------------------------------------------------------------------
create or replace function private.review_agent(p_agent uuid, decision text, note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.is_moderator() then
    raise exception 'Moderators only' using errcode = '42501';
  end if;
  if decision = 'publish' then
    update public.agents set status = 'published', reviewed_by = auth.uid(), reviewed_at = now(), review_note = nullif(btrim(note), '')
      where id = p_agent and status = 'in_review';
  elsif decision = 'reject' then
    if nullif(btrim(note), '') is null then raise exception 'Say why, so the creator can fix it'; end if;
    update public.agents set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), review_note = btrim(note)
      where id = p_agent and status = 'in_review';
  elsif decision = 'suspend' then
    update public.agents set status = 'suspended', reviewed_by = auth.uid(), reviewed_at = now(), review_note = nullif(btrim(note), '')
      where id = p_agent and status = 'published' and kind = 'third_party';
  elsif decision = 'restore' then
    update public.agents set status = 'published', reviewed_by = auth.uid(), reviewed_at = now(), review_note = nullif(btrim(note), '')
      where id = p_agent and status = 'suspended';
  else
    raise exception 'Unknown decision %', decision;
  end if;
  if not found then
    raise exception 'That agent is not in a state for this action';
  end if;
  insert into public.moderation_log (actor_id, action, target_type, target_id, note)
    values (auth.uid(), 'agent.' || decision, 'agent', p_agent, nullif(btrim(note), ''));
end;
$$;
grant execute on function private.review_agent(uuid, text, text) to authenticated;
create function public.review_agent(p_agent uuid, decision text, note text default null) returns void
language sql volatile security invoker set search_path = public as $$ select private.review_agent(p_agent, decision, note); $$;
revoke execute on function public.review_agent(uuid, text, text) from public, anon;
grant execute on function public.review_agent(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- The first-party Crew. Their instructions live in the app, not the database.
-- ---------------------------------------------------------------------------------------------
insert into public.agents (slug, name, tagline, description, kind, status, use_cases, scopes, starter_prompts, avatar) values
  ('builder', 'Builder', 'Your guide to Damdle: ask anything and get to the right next step.',
   'Knows your Builder Profile and Build Space, searches the Toolbox, opportunities and people for you, and helps you plan. It drafts and proposes; you approve anything that changes your account.',
   'first_party', 'published', '{general,planning}',
   '{read:toolbox,read:opportunities,read:people,read:builds,read:my_build,read:collection,draft:message,write:save,write:milestone}',
   '{"What should I do next on my build?","Find tools for my stage","Which opportunities fit me?"}', '/brand/crew-builder.webp'),
  ('rhino', 'Rhino', 'Finds the tools, learning and services that fit your stage.',
   'Carries the heavy parts: searches the Toolbox for what you need right now, compares options in plain words, and saves picks to My Collection when you say so.',
   'first_party', 'published', '{toolbox}',
   '{read:toolbox,read:my_build,read:collection,write:save}',
   '{"What tools do I need to take payments?","Free tools for my stage","Find me a lawyer or accountant"}', '/brand/crew-rhino.webp'),
  ('hornbill', 'Hornbill', 'Scouts funding, programmes, events and jobs that fit you.',
   'Sees what is open from above: searches opportunities for your stage and region, explains what each is, and saves the ones you want to follow.',
   'first_party', 'published', '{opportunities}',
   '{read:opportunities,read:my_build,read:collection,write:save}',
   '{"What programmes fit my stage?","Find events in my region","Any fellowships I could apply to?"}', '/brand/crew-hornbill.webp'),
  ('tortoise', 'Tortoise', 'Helps you think a decision through and prepare to ask for guidance.',
   'Takes the long view: asks the questions that clarify a decision, helps you shape a pitch or a milestone plan, and prepares what to ask a mentor.',
   'first_party', 'published', '{guidance,planning,pitch}',
   '{read:my_build,read:people,draft:message,write:milestone}',
   '{"Help me decide what to build first","Prepare me for a mentor call","Turn my goal into milestones"}', '/brand/crew-tortoise.webp'),
  ('meerkat', 'Meerkat', 'Spots people worth meeting and drafts the introduction.',
   'Keeps a lookout: finds builders, mentors and partners who fit what you need, and drafts the message for you to review. Nothing is sent until you approve it.',
   'first_party', 'published', '{people}',
   '{read:people,read:builds,read:my_build,draft:message,write:connection}',
   '{"Find a co-founder with product skills","Who could mentor me on fundraising?","Draft an intro to this builder"}', '/brand/crew-meerkat.webp')
on conflict (slug) do nothing;
