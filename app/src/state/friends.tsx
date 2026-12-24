import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useAccount } from './account';

export interface Friend {
  id: string;
  name: string;
  surname: string;
  playerId: string;
  xp: number;
  level: number;
  played: number;
  won: number;
}

export interface FriendRequest {
  id: string;
  name: string;
  surname: string;
  playerId: string;
  at: string;
}

interface Overview {
  friends: Friend[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}

export type FriendResult = { ok: true; message: string } | { ok: false; message: string };

interface FriendsContext extends Overview {
  /** True once the first load has finished (or failed). */
  loaded: boolean;
  /** Set when the last load failed, e.g. no connection. */
  error: string | null;
  refresh: () => Promise<void>;
  add: (playerId: string) => Promise<FriendResult>;
  answer: (requesterId: string, accept: boolean) => Promise<FriendResult>;
  /** Remove a friend, or cancel a request you sent. */
  remove: (otherId: string) => Promise<FriendResult>;
}

const EMPTY: Overview = { friends: [], incoming: [], outgoing: [] };
const Ctx = createContext<FriendsContext | null>(null);

const nameOf = (p: { name: string; surname: string }) => [p.name, p.surname].filter(Boolean).join(' ') || 'That player';

/** The database answers with short codes (see supabase/migrations/…_friends.sql); these are the words for them. */
function sentence(code: string | undefined): string {
  switch (code) {
    case 'no-player': return 'No player has that ID.';
    case 'own-id': return 'That’s your own ID.';
    case 'already-friends': return 'Already friends.';
    case 'already-requested': return 'You’ve already sent that player a request.';
    case 'too-many-requests': return 'You have a lot of requests waiting. Wait for some answers first.';
    case 'too-many-friends': return 'You’ve reached the most friends you can have.';
    case 'no-request': return 'That request isn’t there any more.';
    case 'signed-out': return 'Please log in again.';
    default: return 'Could not reach the server. Check your connection and try again.';
  }
}

export function FriendsProvider({ children }: { children: React.ReactNode }) {
  const { session, mode } = useAccount();
  const userId = mode === 'server' ? session?.user.id ?? null : null;
  const [data, setData] = useState<Overview>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (!userId || !supabase || busy.current) return;
    busy.current = true;
    try {
      const { data: d, error: e } = await supabase.rpc('friends_overview');
      if (e) throw e;
      const o = (d ?? EMPTY) as Overview;
      setData({ friends: o.friends ?? [], incoming: o.incoming ?? [], outgoing: o.outgoing ?? [] });
      setError(null);
    } catch {
      setError('Could not load your friends. Check your connection.');
    } finally {
      busy.current = false;
      setLoaded(true);
    }
  }, [userId]);

  // Load on log in; clear on log out.
  useEffect(() => {
    setData(EMPTY);
    setLoaded(false);
    setError(null);
    if (!userId) return;
    refresh();
  }, [userId, refresh]);

  // Hear about new requests and answers straight away, and catch up whenever the app comes back.
  useEffect(() => {
    if (!userId || !supabase) return;
    const sb = supabase;
    const channel = sb
      .channel('friendships:' + userId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () => { refresh(); })
      .subscribe();
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    const timer = setInterval(() => { if (AppState.currentState === 'active') refresh(); }, 60_000);
    return () => {
      sb.removeChannel(channel);
      app.remove();
      clearInterval(timer);
    };
  }, [userId, refresh]);

  const value = useMemo<FriendsContext>(() => ({
    ...data,
    loaded,
    error,
    refresh,
    add: async (playerId) => {
      const id = playerId.replace(/\D/g, '');
      if (!/^[1-9][0-9]{5}$/.test(id)) return { ok: false, message: 'A Player ID has 6 digits.' };
      if (!supabase) return { ok: false, message: sentence(undefined) };
      const { data: r, error: e } = await supabase.rpc('send_friend_request', { p_player_id: id });
      if (e) return { ok: false, message: sentence(e.message) };
      await refresh();
      const res = r as { status: 'sent' | 'friends'; name: string; surname: string };
      return res.status === 'friends'
        ? { ok: true, message: `You and ${nameOf(res)} are now friends!` }
        : { ok: true, message: `Request sent to ${nameOf(res)}. They’ll join your leaderboard when they accept.` };
    },
    answer: async (requesterId, accept) => {
      if (!supabase) return { ok: false, message: sentence(undefined) };
      const who = data.incoming.find((x) => x.id === requesterId);
      const { error: e } = await supabase.rpc('answer_friend_request', { p_requester: requesterId, p_accept: accept });
      await refresh();
      if (e) return { ok: false, message: sentence(e.message) };
      return { ok: true, message: accept ? `You and ${who ? nameOf(who) : 'your new friend'} are now friends!` : 'Request declined.' };
    },
    remove: async (otherId) => {
      if (!supabase) return { ok: false, message: sentence(undefined) };
      const { error: e } = await supabase.rpc('remove_friend', { p_other: otherId });
      await refresh();
      return e ? { ok: false, message: sentence(e.message) } : { ok: true, message: 'Done.' };
    },
  }), [data, loaded, error, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFriends(): FriendsContext {
  const c = useContext(Ctx);
  if (!c) throw new Error('useFriends needs FriendsProvider');
  return c;
}
