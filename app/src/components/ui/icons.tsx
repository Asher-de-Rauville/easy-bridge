import React from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { SUIT_PATH } from '@/components/cards/art';

/** Tab bar icons, drawn in the app's own style. */
export function PlayIcon({ color, size = 26 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Path d={SUIT_PATH[3]} fill={color} />
    </Svg>
  );
}

export function FriendsIcon({ color, size = 26 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx={36} cy={34} r={15} fill={color} />
      <Path d="M8 86c0-18 12-30 28-30s28 12 28 30Z" fill={color} />
      <Circle cx={68} cy={30} r={12} fill={color} opacity={0.75} />
      <Path d="M58 52c4-2 7-3 10-3 14 0 24 11 24 27H70c-1-9-5-17-12-24Z" fill={color} opacity={0.75} />
    </Svg>
  );
}

export function YouIcon({ color, size = 26 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx={50} cy={33} r={18} fill={color} />
      <Path d="M16 90c0-21 15-35 34-35s34 14 34 35Z" fill={color} />
    </Svg>
  );
}

/** The Easy Bridge logo: a gold spade with a red heart, on green felt. */
export function Logo({ size = 64 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Easy Bridge">
      <Defs>
        <RadialGradient id="logoFelt" cx="50" cy="20" r="85" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#1f8a5b" />
          <Stop offset="1" stopColor="#0a4a2f" />
        </RadialGradient>
        <LinearGradient id="logoGold" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#ffd86b" />
          <Stop offset="1" stopColor="#e9a923" />
        </LinearGradient>
      </Defs>
      <Rect width={100} height={100} rx={22} fill="url(#logoFelt)" />
      <Path d={SUIT_PATH[3]} fill="url(#logoGold)" transform="translate(20.7 19.6) scale(0.586)" />
      <Path d={SUIT_PATH[2]} fill="#d22b3a" transform="translate(41.7 37.6) scale(0.166)" />
    </Svg>
  );
}
