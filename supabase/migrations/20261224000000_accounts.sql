-- Easy Bridge, stage 3: accounts, profiles, settings and solo games checked by the server.
--
-- Who can do what:
--   profiles        every signed-in player can read (names, Player ID, level and stats are shown to friends);
--                   a player may change only their own name and surname; XP and stats are written by the server.
--   user_settings   private to its owner.
--   solo_sessions,
--   solo_hands      server only (they hold the deal seeds).
-- Deleting the auth user deletes every row that belongs to it.

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null default '' check (char_length(name) <= 40),
  surname     text not null default '' check (char_length(surname) <= 40),
  player_id   char(6) not null unique check (player_id ~ '^[1-9][0-9]{5}$'),
  xp          integer not null default 0 check (xp >= 0),
  level       integer not null default 1 check (level >= 1),
  played      integer not null default 0 check (played >= 0),
  won         integer not null default 0 check (won >= 0),
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Signed-in players can read profiles"
  on public.profiles for select to authenticated using (true);

create policy "Players can update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Only the name columns can be changed by the player; everything else is the server's.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (name, surname) on public.profiles to authenticated;
grant select on public.profiles to authenticated;

create table public.user_settings (
  id          uuid primary key references auth.users (id) on delete cascade,
  settings    jsonb not null default '{}'::jsonb,
  push_token  text,
  updated_at  timestamptz not null default now()
);

alter table public.user_settings enable row level security;

create policy "Players read their own settings"
  on public.user_settings for select to authenticated using (id = (select auth.uid()));
create policy "Players update their own settings"
  on public.user_settings for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "Players create their own settings"
  on public.user_settings for insert to authenticated with check (id = (select auth.uid()));

revoke all on public.user_settings from anon;
revoke delete on public.user_settings from authenticated;
grant select, insert, update on public.user_settings to authenticated;

-- A game against the computer: the match so far (scores, dealer, vulnerability).
create table public.solo_sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  options     jsonb not null,
  match       jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index solo_sessions_user on public.solo_sessions (user_id);

-- One deal of a solo game. The seed never leaves the server.
create table public.solo_hands (
  id           uuid primary key default gen_random_uuid(),
  session_id   uuid not null references public.solo_sessions (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  seed         text not null,
  ai_seed      text not null,
  config       jsonb not null,
  hands        jsonb not null,
  status       text not null default 'playing' check (status in ('playing', 'finished')),
  result       jsonb,
  created_at   timestamptz not null default now(),
  finished_at  timestamptz
);
create index solo_hands_user on public.solo_hands (user_id, created_at desc);

alter table public.solo_sessions enable row level security;
alter table public.solo_hands enable row level security;
revoke all on public.solo_sessions, public.solo_hands from anon, authenticated;
-- No policies: only the server (service role) can read or write them.

-- A new account gets a profile with a unique 6-digit Player ID, and default settings.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pid char(6);
begin
  loop
    pid := (100000 + floor(random() * 900000))::int::text;
    exit when not exists (select 1 from public.profiles where player_id = pid);
  end loop;
  insert into public.profiles (id, name, surname, player_id)
  values (
    new.id,
    left(trim(coalesce(new.raw_user_meta_data ->> 'name', '')), 40),
    left(trim(coalesce(new.raw_user_meta_data ->> 'surname', '')), 40),
    pid
  );
  insert into public.user_settings (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- XP and stats are added in one statement so two finished hands can never overwrite each other.
create or replace function public.award_hand(p_user uuid, p_xp integer, p_won boolean)
returns public.profiles
language sql
security definer
set search_path = ''
as $$
  update public.profiles
     set xp = xp + p_xp,
         level = floor(sqrt((xp + p_xp) / 40.0))::int + 1,
         played = played + 1,
         won = won + case when p_won then 1 else 0 end
   where id = p_user
  returning *;
$$;

revoke execute on function public.award_hand(uuid, integer, boolean) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
