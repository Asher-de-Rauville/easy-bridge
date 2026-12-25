import React, { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Difficulty } from '@easy-bridge/engine';
import { Body, Button, H1, H3, Panel, Screen, Segmented } from '@/components/ui';
import { Message } from '@/components/ui/Form';
import { tableRequest } from '@/game/useOnlineGame';
import { supabase } from '@/lib/supabase';
import { ApiError } from '@/lib/api';
import { GAME_TYPES } from '@/game/types';
import { GameOptions } from '@/game/session';
import { fonts, useTheme } from '@/theme';
import { tap } from '@/sound/feedback';

const KEY = 'eb.lastGame.v1';

export default function GameOptionsScreen() {
  const t = useTheme();
  const params = useLocalSearchParams<{ type?: string; online?: string; invite?: string }>();
  const online = params.online === '1';
  const chosen = (GAME_TYPES.find((g) => g.type === params.type) ?? GAME_TYPES[0]);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [o, setO] = useState<GameOptions>(() => ({ type: chosen.type, difficulty: 'normal', openHands: false, stronger: false, honeymoonScoring: 'easy' }));
  React.useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => raw && setO((prev) => ({ ...prev, ...JSON.parse(raw), type: chosen.type }))).catch(() => {});
  }, []);
  const set = (patch: Partial<GameOptions>) => setO((p) => ({ ...p, ...patch }));
  const start = () => {
    AsyncStorage.setItem(KEY, JSON.stringify(o)).catch(() => {});
    router.push({
      pathname: '/game',
      params: { type: o.type, difficulty: o.difficulty, open: o.openHands ? '1' : '0', strong: o.stronger ? '1' : '0', hs: o.type === 'honeymoon' ? o.honeymoonScoring ?? 'easy' : '' },
    });
  };
  const practice = !online && (o.openHands || o.stronger);

  /** Play with friends: open a table (and invite the friend you came from). */
  const openTable = async () => {
    AsyncStorage.setItem(KEY, JSON.stringify({ type: o.type, difficulty: o.difficulty, honeymoonScoring: o.honeymoonScoring })).catch(() => {});
    setOpening(true);
    setError(null);
    try {
      const v = await tableRequest({ op: 'create', options: { type: o.type, difficulty: o.difficulty, honeymoonScoring: o.honeymoonScoring } });
      if (params.invite && supabase) await supabase.rpc('invite_to_table', { p_table: v.table.id, p_friend: params.invite });
      router.replace({ pathname: '/table', params: { id: v.table.id } });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not reach the server. Check your connection and try again.');
      setOpening(false);
    }
  };

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.panel, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: '#fff' }}>‹</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Body dim style={{ fontSize: 14 }}>{online ? 'Play with friends' : 'Play vs computer'}</Body>
          <H1>{chosen.name}</H1>
        </View>
      </View>

      <Panel>
        <Body dim style={{ fontSize: 15, lineHeight: 21 }}>{chosen.description}</Body>
        {online && <Body dim style={{ fontSize: 15, lineHeight: 21 }}>Open a table, then invite friends or give them its 4-letter code. The computer plays any empty seat.</Body>}
      </Panel>

      {o.type === 'honeymoon' && (
        <Panel>
          <Body bold>Scoring for Bridge for two</Body>
          <Segmented label="Scoring" value={o.honeymoonScoring ?? 'easy'} onChange={(v) => set({ honeymoonScoring: v as GameOptions['honeymoonScoring'] })}
            options={[{ value: 'easy', label: 'Easy' }, { value: 'rubber', label: 'Rubber' }, { value: 'chicago', label: 'Chicago' }, { value: 'duplicate', label: 'Dupl.' }]} />
          <Body dim style={{ fontSize: 14 }}>
            {online ? 'You and a friend play as partners against two computers.' : 'Against the computer your partner is a computer too. Play it with a friend: PLAY › Play with friends.'}
          </Body>
        </Panel>
      )}

      <Panel>
        <Body bold>{online ? 'Computers in empty seats' : 'Computer players'}</Body>
        <Segmented<Difficulty> label="Computer level" value={o.difficulty} onChange={(v) => set({ difficulty: v })}
          options={[{ value: 'beginner', label: 'Beginner' }, { value: 'normal', label: 'Normal' }, { value: 'expert', label: 'Expert' }]} />
      </Panel>

      {!online && <Panel>
        <H3>Practice</H3>
        <PracticeRow label="Open hands" hint="See all four hands while you play" value={o.openHands} onChange={(v) => set({ openHands: v })} />
        <PracticeRow label="Give my team the stronger cards" hint="Your side gets more points" value={o.stronger} onChange={(v) => set({ stronger: v })} />
        <Body dim style={{ fontSize: 14 }}>
          {practice ? 'Practice games earn no XP and do not count in your stats.' : 'Using Undo also turns a hand into practice.'}
        </Body>
      </Panel>}

      {online ? (
        <>
          <Message text={error} />
          <Button label={opening ? 'Opening…' : 'Open a table'} size="lg" disabled={opening} onPress={openTable} />
        </>
      ) : (
        <Button label={practice ? 'Start practice' : 'Deal the cards'} size="lg" onPress={start} />
      )}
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
