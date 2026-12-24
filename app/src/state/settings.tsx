import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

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

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) {
          const s = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
          currentSettings.value = s;
          setSettings(s);
        }
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);
  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      currentSettings.value = next;
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);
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
