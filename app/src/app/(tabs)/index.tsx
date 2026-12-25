import React, { useCallback } from 'react';
import { View, Text } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { levelProgress } from '@easy-bridge/engine';
import { Body, Button, H1, LinkRow, Panel, ProgressBar, Screen } from '@/components/ui';
import { PlayingCard } from '@/components/cards/PlayingCard';
import { useAccount } from '@/state/account';
import { useTables } from '@/state/tables';
import { GAME_TYPES } from '@/game/types';
import { fonts, useTheme } from '@/theme';

export default function Home() {
  const t = useTheme();
  const { profile, mode } = useAccount();
  const { tables, refresh } = useTables();
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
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
      <Button label="Play with friends" size="lg" kind="ghost"
        onPress={() => (mode === 'server' ? router.push({ pathname: '/new-game', params: { online: '1' } }) : router.navigate('/friends'))} />

      {tables.map((tb) => (
        <Panel key={tb.tableId} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderColor: t.gold }}>
          <View style={{ flex: 1 }}>
            <Body bold>{tb.status === 'playing' ? 'Your game is still on' : 'Your table is open'}</Body>
            <Body dim style={{ fontSize: 14 }}>
              {GAME_TYPES.find((g) => g.type === tb.type)?.name ?? 'Bridge'} · table {tb.code} · {tb.people} {tb.people === 1 ? 'player' : 'players'}
            </Body>
          </View>
          <Button label="Go back" size="sm" accessibilityLabel={`Go back to table ${tb.code}`}
            onPress={() => router.push({ pathname: '/table', params: { id: tb.tableId } })} />
        </Panel>
      ))}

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
