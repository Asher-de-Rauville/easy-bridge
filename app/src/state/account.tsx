import { forgetPush } from '@/lib/push';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { levelForXp, phoneToEmail, tidyName } from '@easy-bridge/engine';
import { supabase } from '@/lib/supabase';
import { ApiError, callFunction } from '@/lib/api';
import { serverConfigured } from '@/config';

/** What the app shows about the player. With an account it comes from the server. */
export interface Profile {
  name: string;
  surname: string;
  playerId: string | null;
  xp: number;
  played: number;
  won: number;
}

/** A row of the profiles table. */
export interface ProfileRow {
  id: string;
  name: string;
  surname: string;
  player_id: string;
  xp: number;
  level: number;
  played: number;
  won: number;
}

const EMPTY: Profile = { name: '', surname: '', playerId: null, xp: 0, played: 0, won: 0 };
const LOCAL_KEY = 'eb.profile.v1';

const fromRow = (r: ProfileRow): Profile => ({ name: r.name, surname: r.surname, playerId: r.player_id, xp: r.xp, played: r.played, won: r.won });

export type AuthResult = { ok: true; message?: string } | { ok: false; message: string; code?: string };

interface AccountContext {
  /** True once the saved session (or local profile) has been loaded. */
  ready: boolean;
  /** 'server' when accounts are switched on, 'local' when progress is kept on the phone only. */
  mode: 'server' | 'local';
  session: Session | null;
  signedIn: boolean;
  /** Your phone number in international form, with an account. Only you can see it. */
  phone: string | null;
  profile: Profile;
  /** Local mode only: add a finished hand to the stats. */
  record: (xp: number, won: boolean) => { levelUp: boolean; level: number };
  /** Server mode: the profile the server sent back after scoring a hand. */
  setServerProfile: (row: ProfileRow) => void;
  /** Fetch the profile again (after XP was awarded); resolves to it, or null. */
  refreshProfile: () => Promise<Profile | null>;
  /** Make an account, then log in. `phone` is in international form ("+27821234567"). */
  signUp: (name: string, phone: string, password: string) => Promise<AuthResult>;
  signIn: (phone: string, password: string) => Promise<AuthResult>;
  changePassword: (current: string, next: string) => Promise<AuthResult>;
  updateName: (name: string, surname: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<AuthResult>;
  /** Local mode only. */
  resetLocal: () => void;
}

const Ctx = createContext<AccountContext | null>(null);

/** Turn Supabase's messages into plain words. */
function friendly(message: string | undefined, fallback: string): string {
  const m = (message ?? '').toLowerCase();
  if (m.includes('invalid login credentials')) return 'That phone number and password don’t match. Check them and try again.';
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes')) return 'Too many tries. Please wait a few minutes and try again.';
  if (m.includes('password') && m.includes('weak')) return 'That password is too easy to guess. Try a longer one.';
  if (m.includes('should be different')) return 'The new password must be different from the old one.';
  if (m.includes('network') || m.includes('fetch')) return 'Could not reach the server. Check your connection.';
  return message ? fallback + ' (' + message + ')' : fallback;
}

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const mode: 'server' | 'local' = serverConfigured && supabase ? 'server' : 'local';
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfileState] = useState<Profile>(EMPTY);
  const ref = useRef<Profile>(EMPTY);
  const setProfile = (p: Profile) => { ref.current = p; setProfileState(p); };

  // ---- Local mode: the stage 2 behaviour, kept for when no server is set up -------------------
  useEffect(() => {
    if (mode !== 'local') return;
    AsyncStorage.getItem(LOCAL_KEY)
      .then((raw) => raw && setProfile({ ...EMPTY, ...JSON.parse(raw) }))
      .catch(() => {})
      .finally(() => setReady(true));
  }, [mode]);
  const saveLocal = (p: Profile) => { setProfile(p); AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(p)).catch(() => {}); };

  // ---- Server mode ------------------------------------------------------------------------------
  const loadProfile = useCallback(async (s: Session | null): Promise<Profile | null> => {
    if (!supabase || !s) { setProfile(EMPTY); return null; }
    const { data } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
    if (!data) return null;
    const p = fromRow(data as ProfileRow);
    setProfile(p);
    return p;
  }, []);

  useEffect(() => {
    if (mode !== 'server' || !supabase) return;
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      await loadProfile(data.session).catch(() => {});
      if (alive) setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'SIGNED_OUT') loadProfile(s).catch(() => {});
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [mode, loadProfile]);

  const value = useMemo<AccountContext>(() => {
    const sb = supabase;
    const need = (): NonNullable<typeof sb> => {
      if (!sb) throw new Error('Accounts are not switched on');
      return sb;
    };
    return {
      ready,
      mode,
      session,
      signedIn: mode === 'local' || !!session,
      phone: typeof session?.user.user_metadata?.phone === 'string' ? session.user.user_metadata.phone : null,
      profile,
      record: (xp, won) => {
        const prev = ref.current;
        const next = { ...prev, xp: prev.xp + xp, played: prev.played + 1, won: prev.won + (won ? 1 : 0) };
        saveLocal(next);
        return { levelUp: levelForXp(next.xp) > levelForXp(prev.xp), level: levelForXp(next.xp) };
      },
      setServerProfile: (row) => setProfile(fromRow(row)),
      refreshProfile: () => loadProfile(session),
      signUp: async (name, phone, password) => {
        try {
          await callFunction('sign-up', { name: tidyName(name), phone, password });
        } catch (e) {
          return { ok: false, message: (e as Error).message, code: e instanceof ApiError ? e.code : undefined };
        }
        const { error } = await need().auth.signInWithPassword({ email: phoneToEmail(phone), password });
        return error ? { ok: false, message: friendly(error.message, 'Your account was made, but logging in failed. Try logging in.') } : { ok: true };
      },
      signIn: async (phone, password) => {
        const { error } = await need().auth.signInWithPassword({ email: phoneToEmail(phone), password });
        return error ? { ok: false, message: friendly(error.message, 'Could not log in.') } : { ok: true };
      },
      changePassword: async (current, next) => {
        const s = need();
        const email = session?.user.email;
        if (!email) return { ok: false, message: 'Please log in again.' };
        const check = await s.auth.signInWithPassword({ email, password: current });
        if (check.error) return { ok: false, message: 'Your current password is not right.' };
        const { error } = await s.auth.updateUser({ password: next });
        return error ? { ok: false, message: friendly(error.message, 'Could not change the password.') } : { ok: true, message: 'Your password has been changed.' };
      },
      updateName: async (name, surname) => {
        if (mode === 'local') { saveLocal({ ...ref.current, name, surname }); return { ok: true, message: 'Saved.' }; }
        const s = need();
        if (!session) return { ok: false, message: 'Please log in again.' };
        const { error } = await s.from('profiles').update({ name, surname }).eq('id', session.user.id);
        if (error) return { ok: false, message: friendly(error.message, 'Could not save your name.') };
        setProfile({ ...ref.current, name, surname });
        return { ok: true, message: 'Saved.' };
      },
      signOut: async () => {
        await forgetPush().catch(() => {});
        if (sb) await sb.auth.signOut().catch(() => {});
        setProfile(EMPTY);
      },
      deleteAccount: async () => {
        try {
          await callFunction('delete-account', { confirm: 'DELETE' });
        } catch (e) {
          return { ok: false, message: (e as Error).message };
        }
        if (sb) await sb.auth.signOut({ scope: 'local' }).catch(() => {});
        setProfile(EMPTY);
        return { ok: true };
      },
      resetLocal: () => saveLocal({ ...EMPTY, name: ref.current.name }),
    };
  }, [ready, mode, session, profile, loadProfile]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAccount(): AccountContext {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAccount needs AccountProvider');
  return c;
}

/** Display name helpers. */
export const fullName = (p: { name: string; surname: string }) => [p.name, p.surname].filter(Boolean).join(' ');
export function initialsOf(p: { name: string; surname: string }): string {
  const words = fullName(p).split(/[\s_-]+/).filter(Boolean);
  if (!words.length) return '?';
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
}
