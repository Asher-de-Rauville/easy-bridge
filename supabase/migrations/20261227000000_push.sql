-- Stage 6: push notifications.
--
-- The app saves its Expo push address in user_settings.push_token. When someone
-- invites you to a table, asks to be friends or accepts your request, the database
-- sends a notification through Expo's push service (with the pg_net extension),
-- unless you switched notifications off in YOU › Settings.
-- Anything going wrong here never stops the invitation or request itself.

do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net is not available here: push notifications are off';
end;
$$;

-- Save (or with null, forget) the push address of the phone you are using.
create or replace function public.save_push_token(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'signed-out'; end if;
  if p_token is not null and (char_length(p_token) > 200 or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$') then
    raise exception 'bad-token';
  end if;
  -- One phone gets the notifications: the address is taken off any other account.
  if p_token is not null then
    update public.user_settings set push_token = null where push_token = p_token and id <> auth.uid();
  end if;
  insert into public.user_settings (id, push_token) values (auth.uid(), p_token)
  on conflict (id) do update set push_token = excluded.push_token, updated_at = now();
end;
$$;

-- Send one notification to a player, if they have a phone and want notifications.
create or replace function public.push_to(p_user uuid, p_title text, p_body text, p_data jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text;
  wanted boolean;
begin
  select push_token, coalesce((settings ->> 'notifications')::boolean, true)
    into token, wanted
    from public.user_settings where id = p_user;
  if token is null or not wanted then return; end if;
  if to_regproc('net.http_post') is null then return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://exp.host/--/api/v2/push/send',
          jsonb_build_object('to', token, 'title', p_title, 'body', p_body, 'data', p_data, 'sound', 'default', 'channelId', 'default'),
          '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
exception when others then
  raise notice 'push failed: %', sqlerrm;
end;
$$;

create or replace function public.first_name_of(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(split_part(trim(name), ' ', 1), ''), 'A friend') from public.profiles where id = p_user;
$$;

-- "Asher invited you to play"
create or replace function public.push_table_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t record;
  kind text;
begin
  select code, options ->> 'type' as type into t from public.tables where id = new.table_id;
  kind := case t.type
    when 'easy' then 'Easy bridge' when 'rubber' then 'Rubber bridge' when 'chicago' then 'Chicago'
    when 'duplicate' then 'Duplicate' when 'mini' then 'Minibridge' when 'honeymoon' then 'Bridge for two' else 'Bridge' end;
  perform public.push_to(new.to_user, public.first_name_of(new.from_user) || ' invited you to play',
    kind || ' at table ' || t.code || '. Tap to join.',
    jsonb_build_object('kind', 'table-invite', 'tableId', new.table_id));
  return null;
end;
$$;

create trigger push_table_invite after insert or update on public.table_invites
  for each row execute function public.push_table_invite();

-- "Bea wants to be friends" and "Bea accepted your friend request"
create or replace function public.push_friendship()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform public.push_to(new.addressee, public.first_name_of(new.requester) || ' wants to be friends',
      'Open FRIENDS to accept.', jsonb_build_object('kind', 'friend-request'));
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    perform public.push_to(new.requester, public.first_name_of(new.addressee) || ' accepted your friend request',
      'You can invite them to play now.', jsonb_build_object('kind', 'friend-accepted'));
  end if;
  return null;
end;
$$;

create trigger push_friendship after insert or update on public.friendships
  for each row execute function public.push_friendship();

revoke execute on function public.save_push_token(text) from public, anon;
grant execute on function public.save_push_token(text) to authenticated;
revoke execute on function public.push_to(uuid, text, text, jsonb), public.first_name_of(uuid),
  public.push_table_invite(), public.push_friendship() from public, anon, authenticated;
