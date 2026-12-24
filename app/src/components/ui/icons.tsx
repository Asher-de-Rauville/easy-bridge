import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';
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
