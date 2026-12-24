import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { useAccount } from './account';

export type GameSpeed = 'relaxed' | 'normal' | 'quick';
export type CardBack = 'red' | 'blue' | 'green';

export interface Settings {
  sound: boolean;
  volume: number; // 0–1
  vibration: boolean;
  speed: GameSpeed;
  cardBack: CardBack;
  bigCards: boolean;
  autoPlay: boolean;
  notifications: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  volume: 0.75,
  vibration: true,
  speed: 'normal',
  cardBack: 'red',
  bigCards: false,
  autoPlay: true,
  notifications: true,
};

const KEY = 'eb.settings.v1';

/** Current settings, readable outside React (sound and haptics helpers use it). */
export const currentSettings: { value: Settings } = { value: DEFAULT_SETTINGS };

const Ctx = createContext<{ settings: Settings; update: (patch: Partial<Settings>) => void; ready: boolean }>({
  settings: DEFAULT_SETTINGS, update: () => {}, ready: false,
});

/** Keep only known settings with the right types (settings from the server are not trusted blindly). */
function clean(raw: unknown): Partial<Settings> {
  const r = (raw ?? {}) as Record<string, unknown>;
  const out: Partial<Settings> = {};
  for (const k of ['sound', 'vibration', 'bigCards', 'autoPlay', 'notifications'] as const) if (typeof r[k] === 'boolean') out[k] = r[k] as boolean;
  if (typeof r.volume === 'number' && r.volume >= 0 && r.volume <= 1) out.volume = r.volume;
  if (r.speed === 'relaxed' || r.speed === 'normal' || r.speed === 'quick') out.speed = r.speed;
  if (r.cardBack === 'red' || r.cardBack === 'blue' || r.cardBack === 'green') out.cardBack = r.cardBack;
  return out;
}

/**
 * Settings are kept on the phone (so the app starts instantly) and, with an account,
 * saved to it: log in on another phone and your settings come with you.
 */
export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { session, mode } = useAccount();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);
  const userId = mode === 'server' ? session?.user.id ?? null : null;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const apply = (s: Settings) => {
    currentSettings.value = s;
    setSettings(s);
    AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {});
  };

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) {
          const s = { ...DEFAULT_SETTINGS, ...clean(JSON.parse(raw)) };
          currentSettings.value = s;
          setSettings(s);
        }
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  // After logging in, the account's settings win.
  useEffect(() => {
    if (!userId || !supabase) return;
    supabase.from('user_settings').select('settings').eq('id', userId).maybeSingle().then(({ data }) => {
      const saved = clean(data?.settings);
      if (Object.keys(saved).length) apply({ ...DEFAULT_SETTINGS, ...saved });
    }, () => {});
  }, [userId]);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      currentSettings.value = next;
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      if (userId && supabase) {
        const sb = supabase;
        if (saveTimer.current) clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(() => {
          sb.from('user_settings').upsert({ id: userId, settings: next, updated_at: new Date().toISOString() }).then(() => {}, () => {});
        }, 700);
      }
      return next;
    });
  }, [userId]);

  return <Ctx.Provider value={{ settings, update, ready }}>{children}</Ctx.Provider>;
}

export const useSettings = () => useContext(Ctx);

/** Delays for the computer players and for showing a finished trick. */
export function speedTimings(speed: GameSpeed) {
  switch (speed) {
    case 'relaxed': return { ai: 950, trick: 1500, anim: 380 };
    case 'quick': return { ai: 260, trick: 600, anim: 180 };
    default: return { ai: 600, trick: 1000, anim: 280 };
  }
}
