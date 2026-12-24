import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { levelForXp } from '@easy-bridge/engine';

/**
 * The player's progress. In this stage it is kept on the phone; from stage 3 the
 * server calculates XP and stats and this becomes a read-only copy of the account.
 */
export interface Profile {
  name: string;
  xp: number;
  played: number;
  won: number;
}

const KEY = 'eb.profile.v1';
const EMPTY: Profile = { name: '', xp: 0, played: 0, won: 0 };

const Ctx = createContext<{
  profile: Profile;
  record: (xp: number, won: boolean) => { levelUp: boolean; level: number };
  setName: (name: string) => void;
  reset: () => void;
}>({ profile: EMPTY, record: () => ({ levelUp: false, level: 1 }), setName: () => {}, reset: () => {} });

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfileState] = useState<Profile>(EMPTY);
  const ref = useRef<Profile>(EMPTY);
  const setProfile = (p: Profile) => { ref.current = p; setProfileState(p); AsyncStorage.setItem(KEY, JSON.stringify(p)).catch(() => {}); };
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => {
      if (raw) { const p = { ...EMPTY, ...JSON.parse(raw) }; ref.current = p; setProfileState(p); }
    }).catch(() => {});
  }, []);
  const record = useCallback((xp: number, won: boolean) => {
    const prev = ref.current;
    const next = { ...prev, xp: prev.xp + xp, played: prev.played + 1, won: prev.won + (won ? 1 : 0) };
    setProfile(next);
    return { levelUp: levelForXp(next.xp) > levelForXp(prev.xp), level: levelForXp(next.xp) };
  }, []);
  const setName = useCallback((name: string) => setProfile({ ...ref.current, name }), []);
  const reset = useCallback(() => setProfile(EMPTY), []);
  return <Ctx.Provider value={{ profile, record, setName, reset }}>{children}</Ctx.Provider>;
}

export const useProfile = () => useContext(Ctx);
