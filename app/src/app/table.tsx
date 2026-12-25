import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { SEAT_NAMES, Seat, TableSeat, TableView } from '@easy-bridge/engine';
import { Body, Button, Felt, H1, H3, Panel, Screen } from '@/components/ui';
import { Initials } from '@/components/ui/Initials';
import { GameTable, TableController } from '@/components/table/GameTable';
import { OnlineGame, firstName, tableRequest, useOnlineGame } from '@/game/useOnlineGame';
import { GAME_TYPES } from '@/game/types';
import { useFriends } from '@/state/friends';
import { supabase } from '@/lib/supabase';
import { fonts, radius, useTheme } from '@/theme';
import { tap } from '@/sound/feedback';

const LEVEL_NAMES = { beginner: 'Beginner', normal: 'Normal', expert: 'Expert' } as const;

export default function TableScreen() {
  const params = useLocalSearchParams();
  const id = String(Array.isArray(params.id) ? params.id[0] : params.id ?? '');
  const g = useOnlineGame(id);
  const t = useTheme();

  if (g.error && !g.table) return <Message text={g.error} />;
  if (!g.table) {
    return (
      <Felt>
        <Stack.Screen options={{ headerShown: false }} />
        <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
          <ActivityIndicator color={t.gold} size="large" />
          <Text style={{ fontFamily: fonts.heading, color: '#fff', fontSize: 22 }}>Finding your table…</Text>
        </SafeAreaView>
      </Felt>
    );
  }
  if (g.error || g.table.table.status === 'closed') return <Message text={g.error ?? 'This table has closed.'} />;
  if (g.table.table.status === 'lobby' || !g.hand || !g.table.game) return <Lobby g={g} view={g.table} />;
  return <GameTable g={onlineController(g, g.table)} />;
}

function Message({ text }: { text: string }) {
  return (
    <Felt>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 30 }}>
        <Text style={{ fontFamily: fonts.bold, color: '#fff', fontSize: 18, textAlign: 'center' }}>{text}</Text>
        <Button label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </SafeAreaView>
    </Felt>
  );
}

const seatAt = (v: TableView, pos: Seat): TableSeat => v.seats.find((s) => s.pos === pos)!;

/** The table screen's view of an online game. */
function onlineController(g: OnlineGame, v: TableView): TableController {
  const game = v.game!;
  const hv = game.view;
  const who = (pos: Seat) => {
    const seat = seatAt(v, pos);
    if (seat.you) return 'You';
    if (!seat.name) return 'Computer';
    return seat.away ? `${firstName(seat.name)} (away)` : firstName(seat.name);
  };
  const leave = async () => {
    try {
      await tableRequest({ op: 'leave', tableId: v.table.id });
    } catch {}
    router.back();
  };
  return {
    hand: g.hand!,
    match: game.match,
    board: game.board,
    chicagoDeal: game.chicagoDeal,
    practice: false,
    typeName: GAME_TYPES.find((x) => x.type === v.table.options.type)?.name ?? 'Bridge',
    online: true,
    humanSeat: g.humanSeat,
    holdTrick: g.holdTrick,
    finished: g.finished,
    scoring: false,
    notice: g.notice,
    hint: g.hint,
    thinking: g.thinking,
    autopilot: false,
    canUndo: false,
    shown: new Set(hv.seen),
    controls: (pos) => hv.plays.includes(pos),
    points: (pos) => hv.points[pos],
    who,
    name: (pos) => {
      const seat = seatAt(v, pos);
      return seat.name && !seat.you ? firstName(seat.name) : SEAT_NAMES[pos];
    },
    status: g.finished ? undefined : hv.waitingFor === 'person' && g.humanSeat === null ? waitingLine(v) : undefined,
    nextLabel: 'Deal the next hand',
    leave: {
      text: 'While you are away the computer plays your cards. You can come back to this table from the PLAY tab, or with its code '
        + v.table.code + '.',
      buttons: [
        { label: 'Step away', kind: 'gold', onPress: () => router.back() },
        { label: 'Leave the table for good', kind: 'danger', onPress: leave },
      ],
    },
    play: g.play,
    call: g.call,
    choose: g.choose,
    askHint: g.askHint,
    undo: () => {},
    playOut: () => {},
    next: g.next,
    dismissNotice: g.dismissNotice,
    timings: g.timings,
  };
}

function waitingLine(v: TableView): string | undefined {
  const s = v.game!.view.hand;
  // Whose decision it is: dummy's cards are played by declarer.
  const phase = s.phase;
  let seat: Seat | null = null;
  if (phase === 'auction') seat = ((s.config.dealer + s.auction.length) % 4) as Seat;
  else if (phase === 'choose') seat = s.contract!.declarer;
  else if (phase === 'play' && s.trick) {
    seat = ((s.trick.leader + s.trick.cards.length) % 4) as Seat;
    if (s.contract && seat === (s.contract.declarer + 2) % 4) seat = s.contract.declarer;
  }
  if (seat === null) return undefined;
  const info = seatAt(v, seat);
  if (!info.name) return undefined;
  return `Waiting for ${firstName(info.name)}…`;
}

// ---------------------------------------------------------------------------------------------
// Before the game: the table code, the seats, invitations and Start
// ---------------------------------------------------------------------------------------------

function Lobby({ g, view }: { g: OnlineGame; view: TableView }) {
  const t = useTheme();
  const { friends: allFriends, refresh: refreshFriends } = useFriends();
  React.useEffect(() => { refreshFriends(); }, []);
  const [copied, setCopied] = useState(false);
  const [invited, setInvited] = useState<Record<string, 'sending' | 'sent' | string>>({});
  const [busy, setBusy] = useState(false);
  const type = GAME_TYPES.find((x) => x.type === view.table.options.type);
  const people = view.seats.filter((s) => s.name).length;
  const host = view.seats.find((s) => s.host) ?? null;
  const seatedIds = new Set(view.seats.map((s) => s.playerId).filter(Boolean));
  const friends = useMemo(() => allFriends.filter((f) => !seatedIds.has(f.playerId)), [allFriends, view.table.version]);
  const freeSeats = view.seats.filter((s) => s.open && !s.name).length;

  const copy = async () => {
    await Clipboard.setStringAsync(view.table.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const invite = async (friendId: string) => {
    if (!supabase) return;
    setInvited((m) => ({ ...m, [friendId]: 'sending' }));
    const { error } = await supabase.rpc('invite_to_table', { p_table: view.table.id, p_friend: friendId });
    setInvited((m) => ({ ...m, [friendId]: error ? 'Could not send' : 'sent' }));
  };
  const start = async () => {
    setBusy(true);
    await g.request({ op: 'start' });
    setBusy(false);
  };
  const leave = async () => {
    setBusy(true);
    try {
      await tableRequest({ op: 'leave', tableId: view.table.id });
    } catch {}
    router.back();
  };

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.panel, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: '#fff' }}>‹</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <H1>Your table</H1>
          <Body dim style={{ fontSize: 14 }}>{type?.name ?? 'Bridge'} · Computers: {LEVEL_NAMES[view.table.options.difficulty]}</Body>
        </View>
      </View>

      <Panel style={{ alignItems: 'center', gap: 6 }}>
        <Body dim>Table code</Body>
        <Text accessibilityLabel={`Table code ${view.table.code.split('').join(' ')}`} selectable
          style={{ fontFamily: fonts.heading, fontSize: 54, letterSpacing: 10, color: t.gold }}>{view.table.code}</Text>
        <Button label={copied ? 'Copied!' : 'Copy code'} size="sm" onPress={copy} />
        <Body dim style={{ textAlign: 'center', fontSize: 14 }}>Friends type it in FRIENDS › Join a table. Or invite them below.</Body>
      </Panel>

      <Panel>
        <H3>Seats</H3>
        <SeatsCross view={view} onSit={(seat) => g.request({ op: 'seat', seat })} />
        <Body dim style={{ fontSize: 14, textAlign: 'center' }}>
          {view.table.options.type === 'honeymoon'
            ? 'Bridge for two: you and your partner against two computers.'
            : 'The player opposite you is your partner. Empty seats are played by the computer.'}
        </Body>
      </Panel>

      {freeSeats > 0 && (
        <Panel>
          <H3>Invite friends</H3>
          {friends.length === 0 && <Body dim>Add friends on the FRIENDS tab to invite them here, or send them the code.</Body>}
          {friends.map((f) => {
            const state = invited[f.id];
            const name = [f.name, f.surname].filter(Boolean).join(' ');
            return (
              <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 }}>
                <Initials name={name} size={40} />
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.bold, color: '#fff', fontSize: 16 }}>{name}</Text>
                <Button size="sm" kind={state === 'sent' ? 'ghost' : 'gold'} label={state === 'sending' ? '…' : state === 'sent' ? 'Invited ✓' : state ? 'Try again' : 'Invite'}
                  accessibilityLabel={`Invite ${name}`} disabled={state === 'sending'} onPress={() => invite(f.id)} />
              </View>
            );
          })}
        </Panel>
      )}

      {view.table.host ? (
        <Button label={busy ? 'Starting…' : people > 1 ? 'Start the game' : 'Start with computers'} size="lg" disabled={busy} onPress={start} />
      ) : (
        <Panel style={{ alignItems: 'center' }}>
          <Body bold style={{ textAlign: 'center' }}>Waiting for {host ? firstName(host.name) : 'the host'} to start the game…</Body>
        </Panel>
      )}
      <Button label="Leave the table" kind="ghost" disabled={busy} onPress={leave} />
    </Screen>
  );
}

function SeatsCross({ view, onSit }: { view: TableView; onSit: (seat: Seat) => void }) {
  const box = (pos: Seat) => <SeatBox seat={seatAt(view, pos)} partner={pos === 0} onSit={onSit} />;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ alignItems: 'center' }}>{box(0)}</View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        {box(3)}
        {box(1)}
      </View>
      <View style={{ alignItems: 'center' }}>{box(2)}</View>
    </View>
  );
}

function SeatBox({ seat, partner, onSit }: { seat: TableSeat; partner: boolean; onSit: (seat: Seat) => void }) {
  const t = useTheme();
  const label = seat.you ? 'You' : seat.name ? seat.name : 'Computer';
  const role = partner ? 'Your partner' : seat.pos === 2 ? 'You' : 'Opponent';
  return (
    <View accessible={!(!seat.name && seat.open)} accessibilityLabel={`${SEAT_NAMES[seat.pos]}, ${role}: ${label}`}
      style={{ width: '47%', maxWidth: 200, minHeight: 84, borderRadius: radius.md, padding: 10, gap: 4, alignItems: 'center', justifyContent: 'center',
        backgroundColor: seat.you ? 'rgba(255,201,74,0.16)' : t.panelStrong, borderWidth: 2, borderColor: seat.you ? t.gold : 'transparent' }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 12, color: t.textDim, textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {SEAT_NAMES[seat.pos]} · {role}
      </Text>
      <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 16, color: seat.name ? '#fff' : t.textDim }}>{label}</Text>
      {!seat.name && seat.open && (
        <Button size="sm" kind="ghost" label="Sit here" accessibilityLabel={`Sit ${SEAT_NAMES[seat.pos]}${partner ? ', as your partner' : ''}`}
          onPress={() => { tap(); onSit(seat.seat); }} />
      )}
    </View>
  );
}
