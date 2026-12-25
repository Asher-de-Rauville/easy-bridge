import React, { useMemo } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Difficulty, GameType, HandState, SEAT_NAMES, Seat, hcp } from '@easy-bridge/engine';
import { Felt, Button } from '@/components/ui';
import { GameTable, TableController } from '@/components/table/GameTable';
import { Game, GameOptions, HUMAN, PARTNER, humanControls, shownSeats } from '@/game/session';
import { GameController, useGame } from '@/game/useGame';
import { GAME_TYPES } from '@/game/types';
import { fonts, useTheme } from '@/theme';

function parseOptions(p: Record<string, string | string[] | undefined>): GameOptions {
  const one = (k: string) => (Array.isArray(p[k]) ? p[k]![0] : (p[k] as string | undefined));
  const type = (one('type') ?? 'easy') as GameType;
  return {
    type: GAME_TYPES.some((g) => g.type === type) ? type : 'easy',
    difficulty: (['beginner', 'normal', 'expert'].includes(one('difficulty') ?? '') ? one('difficulty') : 'normal') as Difficulty,
    openHands: one('open') === '1',
    stronger: one('strong') === '1',
    honeymoonScoring: (one('hs') as GameOptions['honeymoonScoring']) || undefined,
  };
}

type Ready = GameController & { game: Game; hand: HandState };

export default function GameScreen() {
  const params = useLocalSearchParams();
  const options = useMemo(() => parseOptions(params), []);
  const g = useGame(options);
  if (!g.game || !g.hand) return <Dealing error={g.dealError} onRetry={g.retry} />;
  return <GameTable g={soloController(g as Ready, options)} />;
}

/** The table screen's view of a game against the computer. */
function soloController(g: Ready, options: GameOptions): TableController {
  const s = g.hand;
  return {
    ...g,
    match: g.game.match,
    board: g.game.board,
    chicagoDeal: g.game.chicagoDeal,
    practice: g.game.practice,
    typeName: GAME_TYPES.find((x) => x.type === options.type)!.name,
    online: false,
    shown: shownSeats(g.game),
    controls: (seat: Seat) => humanControls(s, seat),
    points: (seat: Seat) => hcp(s.original[seat]),
    who: (seat: Seat) => (seat === HUMAN ? 'You' : seat === PARTNER ? 'Partner' : 'Computer'),
    name: (seat: Seat) => SEAT_NAMES[seat],
    leave: {
      text: 'The hand in progress will not count. Hands you finished are already saved.',
      buttons: [{ label: 'Leave', kind: 'danger', onPress: () => router.back() }],
    },
  };
}

/** While the server deals the first hand. */
function Dealing({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  const t = useTheme();
  return (
    <Felt>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 30 }}>
        {error ? (
          <>
            <Text style={{ fontFamily: fonts.bold, color: '#fff', fontSize: 18, textAlign: 'center' }}>{error}</Text>
            <Button label="Try again" onPress={onRetry} />
            <Button label="Back" kind="ghost" onPress={() => router.back()} />
          </>
        ) : (
          <>
            <ActivityIndicator color={t.gold} size="large" />
            <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.heading, color: '#fff', fontSize: 24 }}>Shuffling and dealing…</Text>
          </>
        )}
      </SafeAreaView>
    </Felt>
  );
}

