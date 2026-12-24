import React from 'react';
import { View, Text } from 'react-native';
import { router } from 'expo-router';
import { levelProgress } from '@easy-bridge/engine';
import { Body, Button, H1, LinkRow, Panel, ProgressBar, Screen } from '@/components/ui';
import { PlayingCard } from '@/components/cards/PlayingCard';
import { useProfile } from '@/state/profile';
import { fonts, useTheme } from '@/theme';

export default function Home() {
  const t = useTheme();
  const { profile } = useProfile();
  const p = levelProgress(profile.xp);
  const first = profile.name.trim().split(/\s+/)[0];
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
        <View style={{ flex: 1 }}>
          <H1>{first ? `Hi ${first}!` : 'Hi there!'}</H1>
          <Body dim>Ready for a hand of bridge?</Body>
        </View>
        <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <View style={{ transform: [{ rotate: '-12deg' }], marginRight: -26 }}><PlayingCard card={51} width={50} /></View>
          <View style={{ transform: [{ rotate: '10deg' }], marginTop: 6 }}><PlayingCard card={38} width={50} /></View>
        </View>
      </View>

      <Panel>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 24, color: t.gold }}>Level {p.level}</Text>
          <Body dim>{profile.xp - p.from} / {p.to - p.from} XP to level {p.level + 1}</Body>
        </View>
        <ProgressBar fraction={p.fraction} label={`Level ${p.level} progress`} height={14} />
      </Panel>

      <Button label="Play vs computer" size="lg" onPress={() => router.push('/new-game')} />
      <Button label="Play with friends" size="lg" kind="ghost" onPress={() => router.navigate('/friends')} />

      <View style={{ gap: 10, marginTop: 6 }}>
        <LinkRow label="How to play" onPress={() => router.push('/how-to-play')} />
        <LinkRow label="The cards" onPress={() => router.push('/cards')} />
      </View>
      {!first && (
        <Body dim style={{ textAlign: 'center' }}>Tip: add your name on the YOU tab.</Body>
      )}
    </Screen>
  );
}
