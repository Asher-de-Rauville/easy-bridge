import React, { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Difficulty, GameType } from '@easy-bridge/engine';
import { Body, Button, H1, H3, Panel, Screen, Segmented } from '@/components/ui';
import { GAME_TYPES } from '@/game/types';
import { GameOptions } from '@/game/session';
import { fonts, radius, useTheme } from '@/theme';
import { tap } from '@/sound/feedback';

const KEY = 'eb.lastGame.v1';

export default function NewGame() {
  const t = useTheme();
  const [o, setO] = useState<GameOptions>({ type: 'easy', difficulty: 'normal', openHands: false, stronger: false, honeymoonScoring: 'easy' });
  React.useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => raw && setO((prev) => ({ ...prev, ...JSON.parse(raw) }))).catch(() => {});
  }, []);
  const set = (patch: Partial<GameOptions>) => setO((p) => ({ ...p, ...patch }));
  const start = () => {
    AsyncStorage.setItem(KEY, JSON.stringify(o)).catch(() => {});
    router.push({
      pathname: '/game',
      params: { type: o.type, difficulty: o.difficulty, open: o.openHands ? '1' : '0', strong: o.stronger ? '1' : '0', hs: o.type === 'honeymoon' ? o.honeymoonScoring ?? 'easy' : '' },
    });
  };
  const practice = o.openHands || o.stronger;

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.panel, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: '#fff' }}>‹</Text>
        </Pressable>
        <H1>Play vs computer</H1>
      </View>

      <H3>Choose the type of bridge</H3>
      <View style={{ gap: 10 }} accessibilityRole="radiogroup" accessibilityLabel="Type of bridge">
        {GAME_TYPES.map((g) => {
          const on = o.type === g.type;
          return (
            <Pressable key={g.type} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${g.name}. ${g.description}`}
              onPress={() => { tap(); set({ type: g.type as GameType }); }}
              style={{ borderRadius: radius.md, padding: 14, backgroundColor: on ? 'rgba(255,201,74,0.16)' : t.panel, borderWidth: 2, borderColor: on ? t.gold : 'transparent' }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 20, color: on ? t.gold : '#fff' }}>{g.name}</Text>
              <Body dim style={{ fontSize: 14, lineHeight: 20 }}>{g.description}</Body>
            </Pressable>
          );
        })}
      </View>

      {o.type === 'honeymoon' && (
        <Panel>
          <Body bold>Scoring for Bridge for two</Body>
          <Segmented label="Scoring" value={o.honeymoonScoring ?? 'easy'} onChange={(v) => set({ honeymoonScoring: v as GameOptions['honeymoonScoring'] })}
            options={[{ value: 'easy', label: 'Easy' }, { value: 'rubber', label: 'Rubber' }, { value: 'chicago', label: 'Chicago' }, { value: 'duplicate', label: 'Dupl.' }]} />
          <Body dim style={{ fontSize: 14 }}>Against the computer your partner is a computer too. Play it with a friend from the Friends tab.</Body>
        </Panel>
      )}

      <Panel>
        <Body bold>Computer players</Body>
        <Segmented<Difficulty> label="Computer level" value={o.difficulty} onChange={(v) => set({ difficulty: v })}
          options={[{ value: 'beginner', label: 'Beginner' }, { value: 'normal', label: 'Normal' }, { value: 'expert', label: 'Expert' }]} />
      </Panel>

      <Panel>
        <H3>Practice</H3>
        <PracticeRow label="Open hands" hint="See all four hands while you play" value={o.openHands} onChange={(v) => set({ openHands: v })} />
        <PracticeRow label="Give my team the stronger cards" hint="Your side gets more points" value={o.stronger} onChange={(v) => set({ stronger: v })} />
        <Body dim style={{ fontSize: 14 }}>
          {practice ? 'Practice games earn no XP and do not count in your stats.' : 'Using Undo also turns a hand into practice.'}
        </Body>
      </Panel>

      <Button label={practice ? 'Start practice' : 'Deal the cards'} size="lg" onPress={start} />
    </Screen>
  );
}

function PracticeRow({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
      <View style={{ flex: 1 }}>
        <Body bold>{label}</Body>
        <Body dim style={{ fontSize: 14, lineHeight: 19 }}>{hint}</Body>
      </View>
      <Switch value={value} onValueChange={(v) => { tap(); onChange(v); }} accessibilityLabel={label}
        trackColor={{ true: t.gold, false: 'rgba(255,255,255,0.25)' }} thumbColor="#fff" />
    </View>
  );
}
