-- Stage 5: online tables.
--
-- A table has a 4-letter code and four seats. People sit in some seats; the computer
-- plays the rest. The game itself (every hand, including the cards nobody may see yet)
-- is kept in table_games, which players can never read: the `table` server function
-- sends each player only what they may see.

create table public.tables (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[A-HJKMNP-Z]{4}$'),
  host uuid references public.profiles (id) on delete set null,
  options jsonb not null,
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'closed')),
  -- Goes up on every change, so the app knows to fetch its view again.
  version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A code is used by one open table at a time.
create unique index tables_open_code on public.tables (code) where status <> 'closed';

create table public.table_seats (
  table_id uuid not null references public.tables (id) on delete cascade,
  seat smallint not null check (seat between 0 and 3),
  user_id uuid references public.profiles (id) on delete set null,
  last_seen timestamptz,
  primary key (table_id, seat)
);
create unique index table_seats_one_per_player on public.table_seats (table_id, user_id) where user_id is not null;
create index table_seats_user on public.table_seats (user_id) where user_id is not null;

-- The hidden part: only the server function reads and writes it.
create table public.table_games (
  table_id uuid primary key references public.tables (id) on delete cascade,
  game jsonb not null,
  version integer not null default 0
);

create table public.table_invites (
  table_id uuid not null references public.tables (id) on delete cascade,
  to_user uuid not null references public.profiles (id) on delete cascade,
  from_user uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (table_id, to_user)
);
create index table_invites_to on public.table_invites (to_user);

alter table public.tables enable row level security;
alter table public.table_seats enable row level security;
alter table public.table_games enable row level security;
alter table public.table_invites enable row level security;

-- Who is at a table (checked without going through the policies again).
create or replace function public.is_at_table(p_table uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.table_seats where table_id = p_table and user_id = auth.uid());
$$;

create or replace function public.is_invited_to(p_table uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.table_invites where table_id = p_table and to_user = auth.uid());
$$;

create policy "Players see their tables and tables they are invited to" on public.tables
  for select to authenticated using (public.is_at_table(id) or public.is_invited_to(id));

create policy "Players see the seats of their tables" on public.table_seats
  for select to authenticated using (public.is_at_table(table_id));

create policy "Players see their invitations" on public.table_invites
  for select to authenticated using (to_user = auth.uid() or from_user = auth.uid());

-- Nothing is changed directly: the server function and the functions below do it.
revoke all on public.tables, public.table_seats, public.table_games, public.table_invites from anon, authenticated;
grant select on public.tables, public.table_seats, public.table_invites to authenticated;

-- People at a table can see each other's names, even if they are not friends.
drop policy if exists "Players can read their own, their friends' and their requests' profiles" on public.profiles;
create policy "Players can read their own, their friends', their requests' and their tables' profiles"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.friendships f
      where (f.requester = (select auth.uid()) and f.addressee = profiles.id)
         or (f.addressee = (select auth.uid()) and f.requester = profiles.id)
    )
    or exists (
      select 1 from public.table_seats a join public.table_seats b on a.table_id = b.table_id
      where a.user_id = (select auth.uid()) and b.user_id = profiles.id
    )
  );

-- "I'm still here": the app calls this every few seconds while you are at the table.
-- Someone not seen for 15 seconds has their seat played by the computer until they return.
create or replace function public.table_ping(p_table uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.table_seats set last_seen = now() where table_id = p_table and user_id = auth.uid();
$$;

-- Invite a friend to a table you are sitting at.
create or replace function public.invite_to_table(p_table uuid, p_friend uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'signed-out'; end if;
  if not exists (select 1 from public.table_seats s join public.tables t on t.id = s.table_id
                  where s.table_id = p_table and s.user_id = me and t.status <> 'closed') then
    raise exception 'not-at-table';
  end if;
  if not exists (select 1 from public.friendships
                  where status = 'accepted'
                    and ((requester = me and addressee = p_friend) or (requester = p_friend and addressee = me))) then
    raise exception 'not-friends';
  end if;
  if exists (select 1 from public.table_seats where table_id = p_table and user_id = p_friend) then
    raise exception 'already-at-table';
  end if;
  insert into public.table_invites (table_id, to_user, from_user) values (p_table, p_friend, me)
  on conflict (table_id, to_user) do update set from_user = excluded.from_user, created_at = now();
end;
$$;

-- "Not now": forget an invitation.
create or replace function public.dismiss_table_invite(p_table uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.table_invites where table_id = p_table and to_user = auth.uid();
$$;

-- Invitations from the last 15 minutes to tables that are still open.
create or replace function public.my_table_invites()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'tableId', i.table_id, 'code', t.code, 'type', t.options ->> 'type', 'status', t.status,
           'from', jsonb_build_object('id', p.id, 'name', p.name, 'surname', p.surname),
           'at', i.created_at) order by i.created_at desc), '[]'::jsonb)
    from public.table_invites i
    join public.tables t on t.id = i.table_id
    join public.profiles p on p.id = i.from_user
   where i.to_user = auth.uid()
     and t.status <> 'closed'
     and i.created_at > now() - interval '15 minutes'
     and not exists (select 1 from public.table_seats s where s.table_id = i.table_id and s.user_id = auth.uid());
$$;

-- Tables you are sitting at that are still open (to go back to one).
create or replace function public.my_tables()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'tableId', t.id, 'code', t.code, 'type', t.options ->> 'type', 'status', t.status,
           'people', (select count(*) from public.table_seats x where x.table_id = t.id and x.user_id is not null))
           order by t.updated_at desc), '[]'::jsonb)
    from public.tables t
    join public.table_seats s on s.table_id = t.id and s.user_id = auth.uid()
   where t.status <> 'closed'
     and t.updated_at > now() - interval '2 days';
$$;

-- Save a new state of the game, but only if nobody else saved one first.
-- Returns false if the game moved on in the meantime (the server then tries again).
create or replace function public.save_table_game(p_table uuid, p_version integer, p_game jsonb, p_status text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.table_games set game = p_game, version = version + 1 where table_id = p_table and version = p_version;
  if not found then
    if p_version = 0 and not exists (select 1 from public.table_games where table_id = p_table) then
      insert into public.table_games (table_id, game, version) values (p_table, p_game, 1);
    else
      return false;
    end if;
  end if;
  update public.tables set version = version + 1, updated_at = now(), status = coalesce(p_status, status) where id = p_table;
  return true;
end;
$$;

-- Tell everyone at the table that something changed (seats, host, status).
create or replace function public.touch_table(p_table uuid, p_status text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.tables set version = version + 1, updated_at = now(), status = coalesce(p_status, status) where id = p_table;
$$;

revoke execute on function public.is_at_table(uuid), public.is_invited_to(uuid) from public, anon;
grant execute on function public.is_at_table(uuid), public.is_invited_to(uuid) to authenticated;
revoke execute on function public.table_ping(uuid), public.invite_to_table(uuid, uuid), public.dismiss_table_invite(uuid),
  public.my_table_invites(), public.my_tables() from public, anon;
grant execute on function public.table_ping(uuid), public.invite_to_table(uuid, uuid), public.dismiss_table_invite(uuid),
  public.my_table_invites(), public.my_tables() to authenticated;
-- Only the server function saves games.
revoke execute on function public.save_table_game(uuid, integer, jsonb, text), public.touch_table(uuid, text) from public, anon, authenticated;

-- Live updates for tables (to know when to fetch again) and invitations.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.tables, public.table_invites;
  end if;
end;
$$;
