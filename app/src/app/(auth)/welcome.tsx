import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Body, Button, H1, Screen } from '@/components/ui';
import { PlayingCard } from '@/components/cards/PlayingCard';
import { Logo } from '@/components/ui/icons';

export default function Welcome() {
  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} contentStyle={{ flexGrow: 1, justifyContent: 'center', gap: 22 }}>
      <View style={{ alignItems: 'center', gap: 14 }}>
        <Logo size={96} />
        <H1 style={{ fontSize: 44, lineHeight: 48, textAlign: 'center' }}>Easy Bridge</H1>
        <Body dim style={{ textAlign: 'center', fontSize: 18 }}>Play bridge against the computer or with your friends.</Body>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', marginVertical: 8 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[51, 38, 25, 12].map((c, i) => (
          <View key={c} style={{ marginLeft: i ? -22 : 0, transform: [{ rotate: `${(i - 1.5) * 9}deg` }, { translateY: Math.abs(i - 1.5) * 6 }] }}>
            <PlayingCard card={c} width={64} />
          </View>
        ))}
      </View>
      <View style={{ gap: 12 }}>
        <Button label="Create account" size="lg" onPress={() => router.push('/sign-up')} />
        <Button label="Log in" size="lg" kind="ghost" onPress={() => router.push('/log-in')} />
      </View>
    </Screen>
  );
}
