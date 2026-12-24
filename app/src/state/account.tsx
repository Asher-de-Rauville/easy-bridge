import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { levelForXp } from '@easy-bridge/engine';
import { supabase, linkBase } from '@/lib/supabase';
import { callFunction } from '@/lib/api';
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
  email: string | null;
  profile: Profile;
  /** Local mode only: add a finished hand to the stats. */
  record: (xp: number, won: boolean) => { levelUp: boolean; level: number };
  /** Server mode: the profile the server sent back after scoring a hand. */
  setServerProfile: (row: ProfileRow) => void;
  refreshProfile: () => Promise<void>;
  signUp: (f: { name: string; surname: string; email: string; password: string }) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  resendConfirmation: (email: string) => Promise<AuthResult>;
  sendPasswordReset: (email: string) => Promise<AuthResult>;
  setNewPassword: (password: string) => Promise<AuthResult>;
  changePassword: (current: string, next: string) => Promise<AuthResult>;
  updateName: (name: string, surname: string) => Promise<AuthResult>;
  updateEmail: (email: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<AuthResult>;
  /** Local mode only. */
  resetLocal: () => void;
}

const Ctx = createContext<AccountContext | null>(null);

/** Turn Supabase's messages into plain words. */
function friendly(message: string | undefined, fallback: string): string {
  const m = (message ?? '').toLowerCase();
  if (m.includes('invalid login credentials')) return 'That e-mail and password don’t match. Check them and try again.';
  if (m.includes('email not confirmed')) return 'Please confirm your e-mail first: tap the link we sent you.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'There is already an account with that e-mail. Log in instead.';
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
  const loadProfile = useCallback(async (s: Session | null) => {
    if (!supabase || !s) { setProfile(EMPTY); return; }
    const { data } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
    if (data) setProfile(fromRow(data as ProfileRow));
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
      email: session?.user.email ?? null,
      profile,
      record: (xp, won) => {
        const prev = ref.current;
        const next = { ...prev, xp: prev.xp + xp, played: prev.played + 1, won: prev.won + (won ? 1 : 0) };
        saveLocal(next);
        return { levelUp: levelForXp(next.xp) > levelForXp(prev.xp), level: levelForXp(next.xp) };
      },
      setServerProfile: (row) => setProfile(fromRow(row)),
      refreshProfile: () => loadProfile(session),
      signUp: async ({ name, surname, email, password }) => {
        const { data, error } = await need().auth.signUp({
          email, password,
          options: { data: { name, surname }, emailRedirectTo: linkBase() + '/' },
        });
        if (error) return { ok: false, message: friendly(error.message, 'Could not create the account.') };
        // With e-mail confirmation on, an address that is already registered comes back with no identities.
        if (data.user && data.user.identities && data.user.identities.length === 0) {
          return { ok: false, message: 'There is already an account with that e-mail. Log in instead.', code: 'exists' };
        }
        return { ok: true };
      },
      signIn: async (email, password) => {
        const { error } = await need().auth.signInWithPassword({ email, password });
        if (error) {
          const unconfirmed = (error.message ?? '').toLowerCase().includes('not confirmed');
          return { ok: false, message: friendly(error.message, 'Could not log in.'), code: unconfirmed ? 'unconfirmed' : undefined };
        }
        return { ok: true };
      },
      resendConfirmation: async (email) => {
        const { error } = await need().auth.resend({ type: 'signup', email, options: { emailRedirectTo: linkBase() + '/' } });
        return error ? { ok: false, message: friendly(error.message, 'Could not send the e-mail.') } : { ok: true, message: 'We sent the link again.' };
      },
      sendPasswordReset: async (email) => {
        const { error } = await need().auth.resetPasswordForEmail(email, { redirectTo: linkBase() + '/reset-password' });
        // Always the same answer, so nobody can find out which e-mails have accounts.
        if (error && !(error.message ?? '').toLowerCase().includes('not found')) {
          return { ok: false, message: friendly(error.message, 'Could not send the e-mail.') };
        }
        return { ok: true, message: 'If there is an account with that e-mail, a link to choose a new password is on its way.' };
      },
      setNewPassword: async (password) => {
        const { error } = await need().auth.updateUser({ password });
        return error ? { ok: false, message: friendly(error.message, 'Could not change the password.') } : { ok: true, message: 'Your new password is saved.' };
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
      updateEmail: async (email) => {
        const { error } = await need().auth.updateUser({ email }, { emailRedirectTo: linkBase() + '/' });
        return error
          ? { ok: false, message: friendly(error.message, 'Could not change your e-mail.') }
          : { ok: true, message: `We sent a link to ${email}. Your e-mail changes once you tap it.` };
      },
      signOut: async () => {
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
export const fullName = (p: Profile) => [p.name, p.surname].filter(Boolean).join(' ');
export const initialsOf = (p: Profile) => ((p.name[0] ?? '') + (p.surname[0] ?? '')).toUpperCase() || '?';
