import React, { useEffect } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import {
  Contract, HandResult, HandState, MatchState, SCORE_KIND_LABELS, SEAT_NAMES, STRAIN_NAMES, Seat, Trick, XpAward,
  contractLabel, hcp, levelProgress, sideOf, handColumns, rankLabel, rankOf, SUIT_NAMES, SUIT_SYMBOLS,
} from '@easy-bridge/engine';
import { Button, H2, H3, ProgressBar } from '@/components/ui';
import { PlayingCard } from '@/components/cards/PlayingCard';
import { AuctionTable, CallText } from './Bidding';
import { fonts, radius, useTheme } from '@/theme';
import { useAccount } from '@/state/account';

/** A sheet that rises from the bottom. */
export function Sheet({ visible, onClose, children, title, wide }: {
  visible: boolean; onClose: () => void; children: React.ReactNode; title?: string; wide?: boolean;
}) {
  const t = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        <View style={{ backgroundColor: t.felt2, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '90%', paddingTop: 10,
          borderTopWidth: 2, borderColor: 'rgba(255,255,255,0.12)', width: '100%', maxWidth: wide ? 900 : 640, alignSelf: 'center' }}>
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)', marginBottom: 8 }} />
          <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 6, gap: 14, paddingBottom: 36 }}>
            {title && <H2>{title}</H2>}
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const who = (side: 0 | 1) => (side === 0 ? 'You' : 'They');

export function contractSentence(c: Contract | null, tricks: number): string {
  if (!c) return 'Passed out';
  const need = c.level + 6;
  const diff = tricks - need;
  const by = `${contractLabel(c)} by ${SEAT_NAMES[c.declarer]}`;
  if (diff === 0) return `${by}: made exactly`;
  if (diff > 0) return `${by}: made with ${diff} overtrick${diff > 1 ? 's' : ''}`;
  return `${by}: down ${-diff}`;
}

function ScoreLines({ result }: { result: HandResult }) {
  const t = useTheme();
  if (!result.entries.length) return <Text style={{ fontFamily: fonts.body, color: t.textDim }}>No score on this hand.</Text>;
  return (
    <View style={{ gap: 4, backgroundColor: t.panel, borderRadius: radius.md, padding: 14 }}>
      {result.entries.map((e, i) => (
        <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: fonts.body, fontSize: 15, color: '#fff' }}>
            {SCORE_KIND_LABELS[e.kind]}{e.line === 'below' ? '  (below the line)' : ''}
          </Text>
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: e.side === 0 ? t.good : t.danger }}>
            {who(e.side)} +{e.points}
          </Text>
        </View>
      ))}
      <View style={{ height: 1, backgroundColor: t.line, marginVertical: 4 }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: fonts.bold, color: '#fff' }}>This hand</Text>
        <Text style={{ fontFamily: fonts.bold, color: '#fff' }}>You {result.handPoints[0]} · They {result.handPoints[1]}</Text>
      </View>
    </View>
  );
}

/** "+25 XP" with the parts, and the XP bar moving on. */
function XpPanel({ xp, levelUp }: { xp: XpAward; levelUp: number | null }) {
  const t = useTheme();
  const { profile } = useAccount();
  const p = levelProgress(profile.xp);
  const scale = useSharedValue(0.4);
  useEffect(() => { scale.value = withSequence(withSpring(1.15, { damping: 8 }), withSpring(1)); }, []);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const names = { played: 'Hand played', won: 'Hand won', contract: 'Contract made', slam: 'Slam made' } as const;
  return (
    <View style={{ backgroundColor: 'rgba(255,201,74,0.14)', borderRadius: radius.md, padding: 14, gap: 8, borderWidth: 1, borderColor: 'rgba(255,201,74,0.5)' }}>
      <Animated.Text style={[{ fontFamily: fonts.heading, fontSize: 30, color: t.gold, alignSelf: 'center' }, pop]}>+{xp.total} XP</Animated.Text>
      <Text style={{ fontFamily: fonts.body, color: t.textDim, textAlign: 'center' }}>{xp.parts.map((x) => `${names[x.reason]} +${x.xp}`).join(' · ')}</Text>
      <ProgressBar fraction={p.fraction} label={`Level ${p.level}, ${profile.xp - p.from} of ${p.to - p.from} XP`} />
      <Text style={{ fontFamily: fonts.bold, color: '#fff', textAlign: 'center' }}>Level {p.level} · {profile.xp} XP</Text>
      {levelUp && <Text style={{ fontFamily: fonts.heading, color: t.gold, fontSize: 22, textAlign: 'center' }}>Level up! You reached level {levelUp}</Text>}
    </View>
  );
}

export function ResultSheet({ visible, result, match, xp, levelUp, practice, note, onNext, onAllHands, onScoreSheet, onLeave, nextLabel }: {
  visible: boolean; result: HandResult; match: MatchState; xp: XpAward | null; levelUp: number | null; practice: boolean; note?: string;
  onNext: () => void; onAllHands: () => void; onScoreSheet: () => void; onLeave: () => void; nextLabel?: string;
}) {
  const t = useTheme();
  const headline = result.winner === 0 ? 'You won the hand!' : result.winner === 1 ? 'They won this one' : 'A level hand';
  return (
    <Sheet visible={visible} onClose={onNext}>
      <H2 style={{ color: result.winner === 0 ? t.gold : '#fff' }}>{headline}</H2>
      <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: '#fff' }}>{contractSentence(result.contract, result.tricks)}</Text>
      <ScoreLines result={result} />
      {match.scoring === 'duplicate' && result.otherTable && (
        <View style={{ backgroundColor: t.panel, borderRadius: radius.md, padding: 14, gap: 4 }}>
          <H3>Board {result.board} at the other table</H3>
          <Text style={{ fontFamily: fonts.body, color: '#fff' }}>{contractSentence(result.otherTable.contract, result.otherTable.tricks)}</Text>
          <Text style={{ fontFamily: fonts.body, color: t.textDim }}>
            Your table {fmt(result.nsScore)} · Other table {fmt(result.otherTable.nsScore)} (North–South)
          </Text>
          <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: (result.imps ?? 0) >= 0 ? t.good : t.danger }}>
            {(result.imps ?? 0) === 0 ? 'No IMPs either way' : (result.imps ?? 0) > 0 ? `You win ${result.imps} IMPs` : `They win ${-(result.imps ?? 0)} IMPs`}
          </Text>
          <Text style={{ fontFamily: fonts.body, color: t.textDim }}>Match: You {match.imps[0]} – They {match.imps[1]} IMPs</Text>
        </View>
      )}
      {result.completed && (
        <View style={{ backgroundColor: 'rgba(255,201,74,0.16)', borderRadius: radius.md, padding: 14 }}>
          <H3 style={{ color: t.gold }}>
            {result.completed.kind === 'rubber' ? `Rubber ${result.completed.number} complete` : `Round ${result.completed.number} complete`}
          </H3>
          <Text style={{ fontFamily: fonts.bold, color: '#fff' }}>You {result.completed.totals[0]} · They {result.completed.totals[1]}</Text>
        </View>
      )}
      {note && <Text style={{ fontFamily: fonts.body, color: t.gold }}>{note}</Text>}
      {xp ? <XpPanel xp={xp} levelUp={levelUp} /> : practice ? (
        <Text style={{ fontFamily: fonts.body, color: t.textDim }}>Practice hand: no XP, and it does not count in your stats.</Text>
      ) : null}
      <Button label={nextLabel ?? 'Next hand'} size="lg" onPress={onNext} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="See all hands" kind="ghost" style={{ flex: 1 }} onPress={onAllHands} />
        <Button label="Score sheet" kind="ghost" style={{ flex: 1 }} onPress={onScoreSheet} />
      </View>
      <Button label="Leave the table" kind="ghost" size="sm" onPress={onLeave} />
    </Sheet>
  );
}

const fmt = (n: number) => (n > 0 ? `+${n}` : String(n));

/** The four hands as dealt, with their points, and the auction. */
export function AllHandsSheet({ visible, onClose, hand }: { visible: boolean; onClose: () => void; hand: HandState }) {
  const t = useTheme();
  const trump = hand.contract ? hand.contract.strain : null;
  const box = (seat: Seat) => (
    <View accessible accessibilityLabel={`${SEAT_NAMES[seat]}: ${handColumns(hand.original[seat], trump).map((c) => `${c.cards.length ? c.cards.map((x) => rankLabel(rankOf(x))).join(' ') : 'none'} in ${SUIT_NAMES[c.suit]}`).join(', ')}`}
      style={{ backgroundColor: '#fffdf8', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, minWidth: 140, gap: 1 }}>
      <Text style={{ fontFamily: fonts.bold, color: t.cardInk, fontSize: 14 }}>{SEAT_NAMES[seat]}{seat === 2 ? ' (you)' : ''} · {hcp(hand.original[seat])} pts</Text>
      {handColumns(hand.original[seat], trump).map(({ suit, cards }) => (
        <Text key={suit} style={{ fontFamily: fonts.bold, fontSize: 16, color: t.cardInk }}>
          <Text style={{ color: suit === 1 || suit === 2 ? t.cardRed : t.cardInk }}>{SUIT_SYMBOLS[suit]} </Text>
          {cards.length ? cards.map((x) => rankLabel(rankOf(x))).join(' ') : '—'}
        </Text>
      ))}
    </View>
  );
  return (
    <Sheet visible={visible} onClose={onClose} title="All four hands" wide>
      <View style={{ alignItems: 'center', gap: 14 }}>
        {box(0)}
        <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
          {box(3)}
          {box(1)}
        </View>
        {box(2)}
      </View>
      {!hand.config.minibridge && (
        <>
          <H3>The auction</H3>
          <AuctionTable dealer={hand.config.dealer} auction={hand.auction} vulnerable={hand.config.vulnerable} />
        </>
      )}
      <Text style={{ fontFamily: fonts.bold, color: '#fff' }}>
        {hand.contract && hand.contract.level > 0 ? contractSentence(hand.contract, hand.tricksWon[sideOf(hand.contract.declarer)]) : contractLabel(hand.contract)}
      </Text>
      <Button label="Close" kind="ghost" onPress={onClose} />
    </Sheet>
  );
}

export function LastTrickSheet({ visible, onClose, trick }: { visible: boolean; onClose: () => void; trick: Trick | null }) {
  const t = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title="Last trick">
      {trick ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          {trick.cards.map((c) => (
            <View key={c.card} style={{ alignItems: 'center', gap: 4 }}>
              <PlayingCard card={c.card} width={64} highlighted={c.seat === trick.winner} />
              <Text style={{ fontFamily: fonts.bold, color: c.seat === trick.winner ? t.gold : '#fff' }}>{SEAT_NAMES[c.seat]}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={{ fontFamily: fonts.body, color: t.textDim }}>No trick has been played yet.</Text>
      )}
      {trick && trick.winner !== undefined && (
        <Text style={{ fontFamily: fonts.bold, color: '#fff', textAlign: 'center' }}>Won by {SEAT_NAMES[trick.winner]} (led by {SEAT_NAMES[trick.leader]})</Text>
      )}
      <Button label="Close" kind="ghost" onPress={onClose} />
    </Sheet>
  );
}

/** Score sheet for the whole session, in the style of the game being played. */
export function ScoreSheet({ visible, onClose, match }: { visible: boolean; onClose: () => void; match: MatchState }) {
  const t = useTheme();
  const s = match.scoring;
  const cell = { fontFamily: fonts.bold, fontSize: 15, color: '#fff' } as const;
  let body: React.ReactNode;
  if (s === 'rubber' || s === 'chicago') {
    // Classic We/They sheet: bonuses above the line, trick points below, for the current rubber / round.
    // The rubber / round in progress; just after one ends, the one that has just finished.
    const h = match.history;
    let end = h.length;
    let start = end;
    while (start > 0 && !h[start - 1].completed) start--;
    if (start === end && end > 0) {
      start = end - 1;
      while (start > 0 && !h[start - 1].completed) start--;
    }
    const current = h.slice(start, end);
    const above: [number[], number[]] = [[], []];
    const below: [number[], number[]] = [[], []];
    for (const r of current) for (const e of r.entries) (e.line === 'above' ? above : below)[e.side].push(e.points);
    const col = (side: 0 | 1) => (
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text style={[cell, { color: t.gold, fontSize: 18 }]}>{side === 0 ? 'We' : 'They'}</Text>
        <View style={{ minHeight: 70, justifyContent: 'flex-end', paddingVertical: 6 }}>
          {[...above[side]].reverse().map((p, i) => <Text key={i} style={cell}>{p}</Text>)}
        </View>
        <View style={{ height: 3, backgroundColor: '#fff', alignSelf: 'stretch' }} />
        <View style={{ minHeight: 60, paddingVertical: 6 }}>
          {below[side].map((p, i) => <Text key={i} style={cell}>{p}</Text>)}
        </View>
      </View>
    );
    const info = s === 'rubber'
      ? `Rubber ${match.rubber.number} · games: you ${match.rubber.games[0]}, they ${match.rubber.games[1]}`
      : `Round ${match.chicago.round} · deal ${match.chicago.deal} of 4`;
    body = (
      <>
        <Text style={{ fontFamily: fonts.body, color: t.textDim }}>{info}</Text>
        <View style={{ flexDirection: 'row', backgroundColor: t.panel, borderRadius: radius.md, padding: 12 }}>
          {col(0)}
          <View style={{ width: 2, backgroundColor: '#fff' }} />
          {col(1)}
        </View>
        <Text style={{ fontFamily: fonts.body, color: t.textDim }}>Below the line: trick points for contracts bid and made. Above: everything else.</Text>
      </>
    );
  } else {
    body = (
      <View style={{ backgroundColor: t.panel, borderRadius: radius.md, padding: 12, gap: 6 }}>
        <View style={{ flexDirection: 'row' }}>
          <Text style={[cell, { flex: 0.6, color: t.gold }]}>#</Text>
          <Text style={[cell, { flex: 2, color: t.gold }]}>Contract</Text>
          <Text style={[cell, { flex: 1, color: t.gold, textAlign: 'right' }]}>{s === 'duplicate' ? 'IMPs' : 'You'}</Text>
          <Text style={[cell, { flex: 1, color: t.gold, textAlign: 'right' }]}>{s === 'duplicate' ? 'Score' : 'They'}</Text>
        </View>
        {match.history.map((r, i) => (
          <View key={i} style={{ flexDirection: 'row' }}>
            <Text style={[cell, { flex: 0.6 }]}>{r.board ?? r.handNumber}</Text>
            <Text style={[cell, { flex: 2, fontFamily: fonts.body }]} numberOfLines={1}>
              {r.contract ? `${contractLabel(r.contract)} ${SEAT_NAMES[r.contract.declarer][0]} ${tricksDiff(r)}` : 'Passed out'}
            </Text>
            <Text style={[cell, { flex: 1, textAlign: 'right' }]}>{s === 'duplicate' ? fmt(r.imps ?? 0) : r.handPoints[0]}</Text>
            <Text style={[cell, { flex: 1, textAlign: 'right' }]}>{s === 'duplicate' ? fmt(r.nsScore) : r.handPoints[1]}</Text>
          </View>
        ))}
        {match.history.length === 0 && <Text style={{ fontFamily: fonts.body, color: t.textDim }}>No hands scored yet.</Text>}
      </View>
    );
  }
  return (
    <Sheet visible={visible} onClose={onClose} title="Score sheet">
      {body}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', backgroundColor: t.panelStrong, borderRadius: radius.md, padding: 14 }}>
        <Text style={cell}>Total</Text>
        <Text style={cell}>
          {s === 'duplicate' ? `You ${match.imps[0]} – They ${match.imps[1]} IMPs` : `You ${match.totals[0]} · They ${match.totals[1]}`}
        </Text>
      </View>
      <Button label="Close" kind="ghost" onPress={onClose} />
    </Sheet>
  );
}

function tricksDiff(r: HandResult) {
  if (!r.contract) return '';
  const d = r.tricks - (r.contract.level + 6);
  return d === 0 ? '=' : d > 0 ? `+${d}` : String(d);
}

/** A big "Level up!" celebration with bursting suit symbols. */
export function LevelUpBurst({ level, onDone }: { level: number; onDone: () => void }) {
  const t = useTheme();
  const s = useSharedValue(0);
  const o = useSharedValue(0);
  useEffect(() => {
    s.value = withSpring(1, { damping: 7 });
    o.value = withSequence(withTiming(1, { duration: 200 }), withDelay(1800, withTiming(0, { duration: 400 })));
    const timer = setTimeout(onDone, 2500);
    return () => clearTimeout(timer);
  }, []);
  const style = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: s.value }] }));
  return (
    <Modal transparent visible animationType="none" onRequestClose={onDone}>
      <Pressable onPress={onDone} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' }} accessibilityLabel={`Level up! You are now level ${level}`}>
        <Animated.View style={[{ alignItems: 'center', backgroundColor: t.felt, padding: 30, borderRadius: 30, borderWidth: 4, borderColor: t.gold }, style]}>
          <Text style={{ fontSize: 34, color: t.gold }}>♠ ♥ ♦ ♣</Text>
          <Text style={{ fontFamily: fonts.heading, fontSize: 44, color: t.gold }}>Level up!</Text>
          <Text style={{ fontFamily: fonts.bold, fontSize: 20, color: '#fff' }}>You are now level {level}</Text>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

export { CallText, STRAIN_NAMES };
