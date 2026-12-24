import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  Call, Difficulty, GameType, HandState, suitOf, SEAT_NAMES, STRAIN_NAMES, STRAIN_SYMBOLS, Seat, Strain, contractLabel, dummyOf, hcp,
  gameLevel, isDummyVisible, legalCallsNow, legalCardsNow, seatToAct, sideOf, trumpOf,
} from '@easy-bridge/engine';
import { Felt, Button, H3 } from '@/components/ui';
import { HandFan, HiddenHand, SeatTag, SuitColumns, useTableSize } from '@/components/table/Hands';
import { TRICK_HEIGHT, TRICK_WIDTH, TrickArea } from '@/components/table/Trick';
import { CARD_RATIO } from '@/components/cards/PlayingCard';
import { AuctionTable, BiddingBox, CallText } from '@/components/table/Bidding';
import { AllHandsSheet, LastTrickSheet, LevelUpBurst, ResultSheet, ScoreSheet, Sheet } from '@/components/table/Modals';
import { Game, GameOptions, HUMAN, PARTNER, humanControls, shownSeats } from '@/game/session';
import { GameController, useGame } from '@/game/useGame';
import { GAME_TYPES } from '@/game/types';
import { fonts, radius, useTheme } from '@/theme';
import { tap } from '@/sound/feedback';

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
  return <Table g={g as Ready} options={options} />;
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

function Table({ g, options }: { g: Ready; options: GameOptions }) {
  const t = useTheme();
  const { width, height: winHeight, small } = useTableSize();
  const [sheet, setSheet] = useState<null | 'all' | 'last' | 'score' | 'leave' | 'auction'>(null);
  const [burstSeen, setBurstSeen] = useState<number | null>(null);
  const [choice, setChoice] = useState<{ strain: Strain | null; game: boolean }>({ strain: null, game: false });

  const s = g.hand;
  const shown = shownSeats(g.game);
  const trump = trumpOf(s);
  const dummy = dummyOf(s);
  const dummyUp = dummy !== null && isDummyVisible(s);
  const toAct = seatToAct(s);
  const legalCards = g.humanSeat !== null && s.phase === 'play' ? legalCardsNow(s) : null;
  const hintCard = g.hint && g.hint.action.type === 'card' ? g.hint.action.card : null;
  const hintCall = g.hint && g.hint.action.type === 'call' ? g.hint.action.call : null;
  const typeInfo = GAME_TYPES.find((x) => x.type === options.type)!;
  const mini = s.config.minibridge;

  // Sizes
  const pad = 12;
  // The middle row holds West, the trick and East. A face-up side hand (dummy, or open hands)
  // needs a column per suit; a hidden one needs only its name tag. Share the width out so the
  // cards in the middle are as big as the space allows.
  const SIDE_RATIO = 0.74; // side dummy card width, relative to the trick cards
  const HIDDEN_SIDE = 76; // width of a hidden hand's name tag
  const colsOf = (seat: Seat) => (shown.has(seat) ? Math.max(1, new Set(s.hands[seat].map(suitOf)).size) : 0);
  const sideCols = colsOf(1) + colsOf(3);
  const hiddenSides = (shown.has(1) ? 0 : 1) + (shown.has(3) ? 0 : 1);
  const rowWidth = width - 2 * pad - 16 - hiddenSides * HIDDEN_SIDE;
  const byWidth = rowWidth / (TRICK_WIDTH + sideCols * 1.1 * SIDE_RATIO);
  const byHeight = (winHeight - (small ? 470 : 520)) / (TRICK_HEIGHT * CARD_RATIO);
  const trickW = Math.max(40, Math.min(small ? 70 : 86, byWidth, byHeight));
  const sideCardW = Math.max(28, Math.min(58, trickW * SIDE_RATIO));
  const northW = Math.min(64, Math.max(36, (width - 2 * pad) / 4.6)) * (small ? 0.88 : 1);

  const whoLabel = (seat: Seat) => {
    const pts = `${hcp(s.original[seat])} pts`;
    if (seat === HUMAN) return mini ? `You · ${pts}` : 'You';
    if (seat === PARTNER) return mini ? `Partner · ${pts}` : 'Partner';
    // East and West: keep the tag short so the middle of the table has room.
    return mini ? pts : 'Computer';
  };
  const tag = (seat: Seat) => (
    <SeatTag seat={seat} who={whoLabel(seat)} short={seat === 1 || seat === 3}
      active={toAct === seat && s.phase !== 'done'} dealer={s.config.dealer === seat} vulnerable={s.config.vulnerable[seat % 2]} />
  );

  const playFor = (seat: Seat) => (g.humanSeat === seat ? g.play : undefined);

  /** A hand away from the bottom of the screen: North at the top, East and West at the sides. */
  const otherHand = (seat: Seat, side: boolean) => {
    const cards = s.hands[seat];
    if (!shown.has(seat)) {
      return <HiddenHand count={cards.length} vertical={side} cardWidth={side ? 30 : 30} label={`${SEAT_NAMES[seat]}'s hand`} />;
    }
    const active = g.humanSeat === seat;
    if (!side && humanControls(s, seat) && seat !== dummy) {
      // You are declarer from North's seat: North's hand as a fan you can play from.
      return <HandFan cards={cards} trump={trump} legal={active ? legalCards : null} active={active} onPlay={playFor(seat)} avail={width - 2 * pad} hint={active ? hintCard : null} label="North's hand (you play it)" />;
    }
    return (
      <SuitColumns cards={cards} trump={trump} legal={active ? legalCards : null} active={active} onPlay={playFor(seat)}
        cardWidth={side ? sideCardW : northW} overlap={side ? 0.3 : 0.27} hint={active ? hintCard : null}
        label={`${SEAT_NAMES[seat]}'s hand${seat === dummy && dummyUp ? ' (dummy)' : ''}`} />
    );
  };

  // What the middle of the table shows.
  const shownTrick = g.holdTrick !== null ? s.tricks[g.holdTrick] : s.trick;
  let middle: React.ReactNode;
  if (s.phase === 'auction' || (s.phase === 'done' && s.noPlay === 'passed-out')) {
    middle = <AuctionTable dealer={s.config.dealer} auction={s.auction} vulnerable={s.config.vulnerable} compact={small} />;
  } else if (s.phase === 'choose') {
    middle = null; // shown across the whole table, below
  } else {
    middle = (
      <TrickArea cards={shownTrick?.cards ?? []} cardWidth={trickW} duration={g.timings.anim}
        winner={g.holdTrick !== null ? (s.tricks[g.holdTrick].winner ?? null) : null}
        trickKey={String(g.holdTrick !== null ? g.holdTrick : s.tricks.length)} />
    );
  }

  const showBurst = !!g.finished?.levelUp && burstSeen !== g.finished.result.handNumber;
  const status = statusLine(s, g.humanSeat, g.scoring, g.autopilot);

  return (
    <Felt>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom', 'left', 'right']}>
        {/* Top bar */}
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: pad, gap: 8, paddingTop: 4 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Leave the table" onPress={() => { tap(); setSheet('leave'); }}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.panel, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: '#fff' }}>‹</Text>
          </Pressable>
          <InfoBar g={g} typeName={typeInfo.name} onAuction={() => setSheet('auction')} />
        </View>

        {/* The table */}
        <View style={{ flex: 1, paddingHorizontal: pad, justifyContent: 'space-between', paddingTop: 6 }}>
          <View style={{ alignItems: 'center', gap: 4 }}>
            {tag(0)}
            {otherHand(0, false)}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flex: 1 }}>
            {s.phase === 'choose' && (
              <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 5 }}>
                <MiniChoice s={s} mine={g.humanSeat !== null} choice={choice} setChoice={setChoice}
                  onPlay={() => { if (choice.strain !== null) g.choose(choice.strain, choice.game); }} hint={g.hint?.why} />
              </View>
            )}
            <View style={{ alignItems: 'center', gap: 4, minWidth: 44 }}>
              {tag(3)}
              {otherHand(3, true)}
            </View>
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{middle}</View>
            <View style={{ alignItems: 'center', gap: 4, minWidth: 44 }}>
              {tag(1)}
              {otherHand(1, true)}
            </View>
          </View>
          <View style={{ alignItems: 'center', gap: 4 }}>
            <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.bold, color: g.humanSeat !== null ? t.gold : t.textDim, fontSize: 15, textAlign: 'center' }}>{status}</Text>
            {g.hint && s.phase !== 'choose' && (
              <View accessibilityLiveRegion="polite" style={{ backgroundColor: 'rgba(255,201,74,0.18)', borderColor: t.gold, borderWidth: 1, borderRadius: radius.md, padding: 10, maxWidth: 520 }}>
                <Text style={{ fontFamily: fonts.bold, color: '#fff', textAlign: 'center' }}>
                  Hint: {hintCall ? <CallText call={hintCall} /> : g.hint.action.type === 'card' ? 'play the lifted card' : 'see the suggestion'}
                </Text>
                <Text style={{ fontFamily: fonts.body, color: t.textDim, textAlign: 'center', fontSize: 14 }}>{g.hint.why}</Text>
              </View>
            )}
            {tag(2)}
          </View>
        </View>

        {s.phase === 'auction' && g.humanSeat === HUMAN && (
          <View style={{ paddingHorizontal: pad, paddingBottom: 6 }}>
            <BiddingBox legal={legalCallsNow(s)} onCall={(c: Call) => g.call({ type: 'call', seat: HUMAN, call: c })} hint={hintCall} doubles={s.config.allowDoubles} />
          </View>
        )}

        {/* Your hand */}
        <View style={{ paddingHorizontal: pad }}>
          <HandFan cards={s.hands[HUMAN]} trump={trump} legal={g.humanSeat === HUMAN ? legalCards : null}
            active={g.humanSeat === HUMAN && s.phase === 'play'} onPlay={playFor(HUMAN)} avail={width - 2 * pad}
            hint={g.humanSeat === HUMAN ? hintCard : null} label={`Your hand${dummy === HUMAN && dummyUp ? ' (dummy)' : ''}`} />
        </View>

        {/* Tools */}
        <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: pad, paddingBottom: 6, paddingTop: 2 }}>
          <Tool label={g.thinking ? '…' : 'Hint'} a11y="Hint" disabled={g.humanSeat === null || g.thinking} onPress={g.askHint} />
          <Tool label="Last trick" disabled={s.tricks.length === 0} onPress={() => setSheet('last')} />
          <Tool label="Undo" disabled={!g.canUndo} onPress={g.undo} />
          <Tool label="Play out" a11y="Play out the rest" disabled={s.phase !== 'play' || g.autopilot} onPress={g.playOut} />
          <Tool label="Score" a11y="Score sheet" onPress={() => setSheet('score')} />
        </View>
      </SafeAreaView>

      {g.notice && <Toast key={g.notice.id} text={g.notice.text} onDone={g.dismissNotice} />}

      {g.finished && (
        <ResultSheet visible={sheet === null && !showBurst} result={g.finished.result} match={g.finished.match} xp={g.finished.xp}
          levelUp={g.finished.levelUp} practice={g.finished.practice} note={g.finished.note}
          onNext={() => { setChoice({ strain: null, game: false }); g.next(); }}
          onAllHands={() => setSheet('all')} onScoreSheet={() => setSheet('score')} onLeave={() => router.back()} />
      )}
      {showBurst && <LevelUpBurst level={g.finished!.levelUp!} onDone={() => setBurstSeen(g.finished!.result.handNumber)} />}

      <AllHandsSheet visible={sheet === 'all'} onClose={() => setSheet(null)} hand={s} />
      <LastTrickSheet visible={sheet === 'last'} onClose={() => setSheet(null)} trick={s.tricks[s.tricks.length - 1] ?? null} />
      <ScoreSheet visible={sheet === 'score'} onClose={() => setSheet(null)} match={g.finished?.match ?? g.game.match} />
      <Sheet visible={sheet === 'auction'} onClose={() => setSheet(null)} title="The auction">
        <AuctionTable dealer={s.config.dealer} auction={s.auction} vulnerable={s.config.vulnerable} />
        <Button label="Close" kind="ghost" onPress={() => setSheet(null)} />
      </Sheet>
      <Sheet visible={sheet === 'leave'} onClose={() => setSheet(null)} title="Leave the table?">
        <Text style={{ fontFamily: fonts.body, color: t.textDim, fontSize: 16 }}>The hand in progress will not count. Hands you finished are already saved.</Text>
        <Button label="Leave" kind="danger" onPress={() => { setSheet(null); router.back(); }} />
        <Button label="Keep playing" kind="ghost" onPress={() => setSheet(null)} />
      </Sheet>
    </Felt>
  );
}

function statusLine(s: HandState, mine: Seat | null, scoring: boolean, autopilot: boolean): string {
  if (scoring) return 'Scoring…';
  if (s.phase === 'done') return s.noPlay ? 'New deal coming…' : 'Hand over';
  if (autopilot) return 'The computer is playing out the hand…';
  const seat = seatToAct(s);
  if (mine !== null) {
    if (s.phase === 'auction') return 'Your call';
    if (s.phase === 'choose') return 'Choose the contract';
    if (mine === PARTNER) return 'Play a card from North';
    if (s.contract && dummyOf(s) === HUMAN) return 'Play a card from dummy';
    return s.trick && s.trick.cards.length === 0 ? 'Your lead' : 'Your turn to play';
  }
  if (seat === null) return '';
  return `${SEAT_NAMES[seat]} is thinking…`;
}

function Tool({ label, onPress, disabled, a11y }: { label: string; onPress: () => void; disabled?: boolean; a11y?: string }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y ?? label} accessibilityState={{ disabled: !!disabled }} disabled={disabled}
      onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ flex: 1, minHeight: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? t.panelStrong : t.panel, opacity: disabled ? 0.4 : 1 })}>
      <Text numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 14, lineHeight: 16, color: '#fff', textAlign: 'center', paddingHorizontal: 2 }}>{label}</Text>
    </Pressable>
  );
}

function Chip({ label, value, accent }: { label: string; value: React.ReactNode; accent?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: accent ? 'rgba(255,201,74,0.2)' : t.panel }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 10, color: t.textDim, textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</Text>
      <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: '#fff' }}>{value}</Text>
    </View>
  );
}

/** Contract, declarer, tricks, vulnerability, dealer and the score, at a glance. */
function InfoBar({ g, typeName, onAuction }: { g: Ready; typeName: string; onAuction: () => void }) {
  const s = g.hand;
  const c = s.contract;
  const m = g.finished?.match ?? g.game.match;
  const cur = g.game.match;
  const vul = s.config.vulnerable;
  const vulText = vul[0] && vul[1] ? 'Both' : vul[0] ? 'N–S' : vul[1] ? 'E–W' : 'None';
  const title = g.game.board ? `Board ${g.game.board}` : cur.scoring === 'chicago' ? `Deal ${g.game.chicagoDeal ?? cur.chicago.deal} of 4` : `Hand ${cur.handsPlayed + 1}`;
  const contract = c && c.level > 0 ? `${contractLabel(c)} ${SEAT_NAMES[c.declarer][0]}` : s.phase === 'choose' ? 'Choosing' : '—';
  const declSide = c ? sideOf(c.declarer) : 0;
  const tricks = c && c.level > 0 ? `${s.tricksWon[declSide]}/${c.level + 6}` : `${s.tricksWon[0]}–${s.tricksWon[1]}`;
  const score = m.scoring === 'duplicate' ? `${m.imps[0]}–${m.imps[1]}` : `${m.totals[0]}–${m.totals[1]}`;
  return (
    <Pressable onPress={s.auction.length ? onAuction : undefined} accessibilityRole="button" accessibilityHint="Shows the auction"
      accessibilityLabel={`${typeName}, ${title}. Contract ${contract}. Tricks ${tricks}. Vulnerable ${vulText}. Dealer ${SEAT_NAMES[s.config.dealer]}. Score ${score}`}
      style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
      <Chip label={typeName} value={title} />
      <Chip label="Contract" value={contract} accent={!!c && c.level > 0} />
      <Chip label={c && c.level > 0 ? 'Tricks' : 'Tricks N–S/E–W'} value={tricks} />
      <Chip label="Vul" value={vulText} />
      <Chip label="Dealer" value={SEAT_NAMES[s.config.dealer][0]} />
      <Chip label={m.scoring === 'duplicate' ? 'IMPs' : 'You–They'} value={score} />
      {g.game.practice && <Chip label="Mode" value="Practice" />}
    </Pressable>
  );
}

/** Minibridge: the declarer picks trumps (or no trumps) and part-score or game. */
function MiniChoice({ s, mine, choice, setChoice, onPlay, hint }: {
  s: HandState; mine: boolean; choice: { strain: Strain | null; game: boolean };
  setChoice: (c: { strain: Strain | null; game: boolean }) => void; onPlay: () => void; hint?: string;
}) {
  const t = useTheme();
  const d = s.contract!.declarer;
  const pts = hcp(s.original[d]) + hcp(s.original[(d + 2) % 4]);
  if (!mine) {
    return (
      <View style={{ alignItems: 'center', gap: 6, padding: 14, backgroundColor: t.felt2, borderRadius: radius.md, maxWidth: 320 }}>
        <H3>{SEAT_NAMES[d]} declares</H3>
        <Text style={{ fontFamily: fonts.body, color: t.textDim, textAlign: 'center' }}>{SEAT_NAMES[d]} and partner have {pts} points. Choosing the contract…</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: 8, padding: 14, backgroundColor: t.felt2, borderRadius: radius.md, maxWidth: 360, width: '100%', borderWidth: 2, borderColor: t.gold }}>
      <H3 style={{ textAlign: 'center' }}>You declare ({SEAT_NAMES[d]})</H3>
      <Text style={{ fontFamily: fonts.body, color: t.textDim, textAlign: 'center', fontSize: 14 }}>Your side has {pts} of the 40 points. Pick trumps or no trumps.</Text>
      <View style={{ flexDirection: 'row', gap: 5 }}>
        {([0, 1, 2, 3, 4] as Strain[]).map((x) => {
          const on = choice.strain === x;
          return (
            <Pressable key={x} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={STRAIN_NAMES[x]}
              onPress={() => { tap(); setChoice({ ...choice, strain: x }); }}
              style={{ flex: 1, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.gold : '#fffdf8' }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 20, color: x === 1 || x === 2 ? t.cardRed : t.cardInk }}>{STRAIN_SYMBOLS[x]}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[false, true].map((gm) => {
          const on = choice.game === gm;
          const lvl = choice.strain === null ? null : gm ? gameLevel(choice.strain) : 1;
          return (
            <Pressable key={String(gm)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={gm ? 'Game' : 'Part-score'}
              onPress={() => { tap(); setChoice({ ...choice, game: gm }); }}
              style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.gold : 'rgba(255,255,255,0.14)' }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: on ? t.goldInk : '#fff' }}>
                {gm ? 'Game' : 'Part-score'}{lvl !== null && choice.strain !== null ? ` (${lvl}${STRAIN_SYMBOLS[choice.strain]})` : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {hint && <Text style={{ fontFamily: fonts.body, color: t.gold, textAlign: 'center', fontSize: 14 }}>Hint: {hint}</Text>}
      <Button label="Play this contract" disabled={choice.strain === null} onPress={onPlay} />
    </View>
  );
}

function Toast({ text, onDone }: { text: string; onDone: () => void }) {
  const t = useTheme();
  React.useEffect(() => {
    const timer = setTimeout(onDone, 2600);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View pointerEvents="none" accessibilityLiveRegion="assertive" style={{ position: 'absolute', top: 90, left: 20, right: 20, alignItems: 'center' }}>
      <View style={{ backgroundColor: 'rgba(0,0,0,0.8)', paddingHorizontal: 18, paddingVertical: 12, borderRadius: radius.pill }}>
        <Text style={{ fontFamily: fonts.bold, color: '#fff', fontSize: 15, textAlign: 'center' }}>{text}</Text>
      </View>
    </View>
  );
}
