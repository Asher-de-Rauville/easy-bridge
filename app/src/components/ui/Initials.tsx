import React from 'react';
import { Text, View } from 'react-native';
import { initialsOf } from '@/state/account';
import { fonts, useTheme } from '@/theme';

/** A round badge with a player's initials. */
export function Initials({ name, size = 44 }: { name: string; size?: number }) {
  const t = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.heading, fontSize: size * 0.4, color: t.text }}>{initialsOf({ name, surname: '' })}</Text>
    </View>
  );
}
