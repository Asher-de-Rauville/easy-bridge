-- Easy Bridge, stage 4: friends.
--
-- A friendship starts as a request from one player to another (by Player ID) and becomes a
-- friendship when the other player accepts. Players never write the table directly: every change
-- goes through the functions below, which check the rules. Players can read the rows they are in.
--
-- Profiles become private: you can read your own, your friends', and those of players you have
-- a request with. Looking a player up by Player ID happens inside send_friend_request.

create table public.friendships (
  requester    uuid not null references public.profiles (id) on delete cascade,
  addressee    uuid not null references public.profiles (id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  primary key (requester, addressee),
  check (requester <> addressee)
);

-- One row per pair of players, whichever of them asked.
create unique index friendships_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index friendships_addressee on public.friendships (addressee);

alter table public.friendships enable row level security;

create policy "Players can see their own friendships and requests"
  on public.friendships for select to authenticated
  using ((select auth.uid()) in (requester, addressee));

revoke all on public.friendships from anon;
revoke insert, update, delete, truncate on public.friendships from authenticated;
grant select on public.friendships to authenticated;

-- Profiles: no longer readable by every signed-in player.
drop policy "Signed-in players can read profiles" on public.profiles;
create policy "Players can read their own, their friends' and their requests' profiles"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.friendships f
      where (f.requester = (select auth.uid()) and f.addressee = profiles.id)
         or (f.addressee = (select auth.uid()) and f.requester = profiles.id)
    )
  );

-- ---- Functions the app calls ---------------------------------------------------------------
-- Each raises an exception whose message is a short code the app turns into words.

-- Ask the player with this Player ID to be friends. If they had already asked you, you become
-- friends straight away. Returns {status: 'sent' | 'friends', name, surname}.
create function public.send_friend_request(p_player_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  them public.profiles;
  existing public.friendships;
begin
  if me is null then raise exception 'signed-out'; end if;
  select * into them from public.profiles where player_id = trim(p_player_id);
  if not found then raise exception 'no-player'; end if;
  if them.id = me then raise exception 'own-id'; end if;

  select * into existing from public.friendships
   where (requester = me and addressee = them.id) or (requester = them.id and addressee = me);
  if found then
    if existing.status = 'accepted' then raise exception 'already-friends'; end if;
    if existing.requester = me then raise exception 'already-requested'; end if;
    -- They asked you first: accepting is what you meant.
    update public.friendships set status = 'accepted', accepted_at = now()
     where requester = them.id and addressee = me;
    return jsonb_build_object('status', 'friends', 'name', them.name, 'surname', them.surname);
  end if;

  if (select count(*) from public.friendships where requester = me and status = 'pending') >= 50 then
    raise exception 'too-many-requests';
  end if;
  if (select count(*) from public.friendships where me in (requester, addressee) and status = 'accepted') >= 200 then
    raise exception 'too-many-friends';
  end if;

  insert into public.friendships (requester, addressee) values (me, them.id);
  return jsonb_build_object('status', 'sent', 'name', them.name, 'surname', them.surname);
end;
$$;

-- Accept or decline a request someone sent you.
create function public.answer_friend_request(p_requester uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'signed-out'; end if;
  if p_accept then
    update public.friendships set status = 'accepted', accepted_at = now()
     where requester = p_requester and addressee = me and status = 'pending';
  else
    delete from public.friendships where requester = p_requester and addressee = me and status = 'pending';
  end if;
  if not found then raise exception 'no-request'; end if;
end;
$$;

-- Remove a friend, or cancel a request you sent. Either player may do it.
create function public.remove_friend(p_other uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'signed-out'; end if;
  delete from public.friendships
   where (requester = me and addressee = p_other) or (requester = p_other and addressee = me);
end;
$$;

-- Everything the FRIENDS tab shows, in one call: friends with their stats, and the requests
-- you have received and sent.
create function public.friends_overview()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select f.*, case when f.requester = auth.uid() then f.addressee else f.requester end as other
      from public.friendships f
     where auth.uid() in (f.requester, f.addressee)
  )
  select jsonb_build_object(
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'surname', p.surname, 'playerId', p.player_id,
        'xp', p.xp, 'level', p.level, 'played', p.played, 'won', p.won, 'since', m.accepted_at)
        order by p.name)
        from mine m join public.profiles p on p.id = m.other where m.status = 'accepted'), '[]'::jsonb),
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'surname', p.surname, 'playerId', p.player_id, 'at', m.created_at)
        order by m.created_at desc)
        from mine m join public.profiles p on p.id = m.other
       where m.status = 'pending' and m.addressee = auth.uid()), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'surname', p.surname, 'playerId', p.player_id, 'at', m.created_at)
        order by m.created_at desc)
        from mine m join public.profiles p on p.id = m.other
       where m.status = 'pending' and m.requester = auth.uid()), '[]'::jsonb)
  );
$$;

revoke execute on function public.send_friend_request(text) from public, anon;
revoke execute on function public.answer_friend_request(uuid, boolean) from public, anon;
revoke execute on function public.remove_friend(uuid) from public, anon;
revoke execute on function public.friends_overview() from public, anon;
grant execute on function public.send_friend_request(text) to authenticated;
grant execute on function public.answer_friend_request(uuid, boolean) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.friends_overview() to authenticated;

-- Let the app hear about new requests and answers straight away (Supabase Realtime).
-- Realtime respects the select policy above, so players only hear about their own rows.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.friendships;
  end if;
end;
$$;
