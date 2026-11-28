-- In-app notifications (master doc sections 14, 22, 31 phase 4). Created only by the
-- database when something happens that a builder should act on, so none are missed and
-- none can be forged. Repeated replies to the same post collapse into one notification.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in (
    'connection_request', 'guidance_request', 'pitch_received', 'connection_accepted',
    'team_invite', 'team_joined', 'post_reply', 'listing_published', 'listing_rejected'
  )),
  actor_id uuid references public.profiles (id) on delete set null,
  target_type text not null,
  target_id uuid not null,
  count integer not null default 1,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
create policy "notifications own" on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy "notifications mark read" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications dismiss" on public.notifications
  for delete to authenticated using (user_id = auth.uid());

create or replace function public.notifications_guard()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.user_id is distinct from old.user_id or new.kind is distinct from old.kind
    or new.actor_id is distinct from old.actor_id or new.target_id is distinct from old.target_id
    or new.target_type is distinct from old.target_type or new.count is distinct from old.count
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'Notifications can only be marked read';
  end if;
  return new;
end;
$$;
create trigger notifications_guard before update on public.notifications
  for each row execute function public.notifications_guard();

create or replace function public.notify(recipient uuid, k text, actor uuid, ttype text, tid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if recipient is null or recipient = actor then
    return;
  end if;
  if k = 'post_reply' then
    update public.notifications
      set count = count + 1, actor_id = actor, created_at = now()
      where user_id = recipient and kind = k and target_id = tid and read_at is null;
    if found then
      return;
    end if;
  end if;
  insert into public.notifications (user_id, kind, actor_id, target_type, target_id)
    values (recipient, k, actor, ttype, tid);
end;
$$;
revoke execute on function public.notify(uuid, text, uuid, text, uuid) from public, anon, authenticated;

-- ---------- triggers ----------
create or replace function public.notify_connections()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify(
      new.recipient_id,
      case new.purpose when 'guidance' then 'guidance_request' when 'pitch' then 'pitch_received' else 'connection_request' end,
      new.requester_id, 'connection', new.id
    );
  elsif old.status = 'pending' and new.status = 'accepted' then
    perform public.notify(new.requester_id, 'connection_accepted', new.recipient_id, 'connection', new.id);
  end if;
  return null;
end;
$$;
create trigger notify_connections after insert or update of status on public.connections
  for each row execute function public.notify_connections();

create or replace function public.notify_team()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  owner uuid;
begin
  if tg_op = 'INSERT' then
    perform public.notify(new.user_id, 'team_invite', new.invited_by, 'project', new.project_id);
  elsif old.status = 'invited' and new.status = 'active' then
    select owner_id into owner from public.projects where id = new.project_id;
    perform public.notify(owner, 'team_joined', new.user_id, 'project', new.project_id);
  end if;
  return null;
end;
$$;
create trigger notify_team after insert or update of status on public.project_members
  for each row execute function public.notify_team();

create or replace function public.notify_replies()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  author uuid;
begin
  select author_id into author from public.posts where id = new.post_id;
  perform public.notify(author, 'post_reply', new.author_id, 'post', new.post_id);
  return null;
end;
$$;
create trigger notify_replies after insert on public.replies
  for each row execute function public.notify_replies();

create or replace function public.notify_listing_review()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'pending' and new.status in ('published', 'rejected') then
    perform public.notify(
      new.submitted_by,
      case new.status when 'published' then 'listing_published' else 'listing_rejected' end,
      null,
      case tg_table_name when 'resources' then 'resource' else 'opportunity' end,
      new.id
    );
  end if;
  return null;
end;
$$;
create trigger notify_resource_review after update of status on public.resources
  for each row execute function public.notify_listing_review();
create trigger notify_opportunity_review after update of status on public.opportunities
  for each row execute function public.notify_listing_review();
