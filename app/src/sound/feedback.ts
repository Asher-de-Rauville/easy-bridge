import { Platform } from 'react-native';
import { createAudioPlayer, AudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { currentSettings } from '@/state/settings';

/** Sound effects (made by scripts/make-sounds.mjs) and haptics, honouring the player's settings. */
const SOURCES = {
  card: require('../../assets/sounds/card.wav'),
  turn: require('../../assets/sounds/turn.wav'),
  trickWon: require('../../assets/sounds/trickWon.wav'),
  trickLost: require('../../assets/sounds/trickLost.wav'),
  handWon: require('../../assets/sounds/handWon.wav'),
  handLost: require('../../assets/sounds/handLost.wav'),
  invite: require('../../assets/sounds/invite.wav'),
  levelUp: require('../../assets/sounds/levelUp.wav'),
  tap: require('../../assets/sounds/tap.wav'),
};
export type SoundName = keyof typeof SOURCES;

const players: Partial<Record<SoundName, AudioPlayer>> = {};
let modeSet = false;

export function playSound(name: SoundName): void {
  const s = currentSettings.value;
  if (!s.sound || s.volume <= 0) return;
  try {
    if (!modeSet) { modeSet = true; setAudioModeAsync({ playsInSilentMode: false }).catch(() => {}); }
    let p = players[name];
    if (!p) { p = createAudioPlayer(SOURCES[name]); players[name] = p; }
    p.volume = s.volume;
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // Sound is never essential.
  }
}

type Buzz = 'light' | 'medium' | 'success' | 'warning' | 'select';

export function buzz(kind: Buzz = 'light'): void {
  if (!currentSettings.value.vibration || Platform.OS === 'web') return;
  const run = () => {
    switch (kind) {
      case 'light': return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      case 'medium': return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      case 'success': return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      case 'warning': return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      case 'select': return Haptics.selectionAsync();
    }
  };
  run().catch(() => {});
}

/** Feedback for an ordinary button tap. */
export function tap(): void {
  buzz('select');
}
