import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  AuctionEntry, Call, SEAT_LETTERS, SEAT_NAMES, STRAIN_SYMBOLS, Seat, Strain, auctionGrid, callLabel, callName, callsEqual,
} from '@easy-bridge/engine';
import { fonts, useTheme } from '@/theme';
import { tap } from '@/sound/feedback';

const STRAIN_COLOUR = (s: Strain, t: ReturnType<typeof useTheme>) => (s === 1 || s === 2 ? t.cardRed : t.cardInk);

/** One call, coloured like the suit (for the auction table and messages). */
export function CallText({ call, size = 15, onFelt = true }: { call: Call; size?: number; onFelt?: boolean }) {
  const t = useTheme();
  if (call.type !== 'bid') {
    const label = call.type === 'pass' ? 'Pass' : callLabel(call);
    const colour = call.type === 'pass' ? (onFelt ? t.textDim : '#555') : call.type === 'double' ? '#ff6b6b' : '#7fb3ff';
    return <Text style={{ fontFamily: fonts.bold, fontSize: size, color: colour }}>{label}</Text>;
  }
  const red = call.strain === 1 || call.strain === 2;
  return (
    <Text style={{ fontFamily: fonts.bold, fontSize: size, color: onFelt ? '#fff' : t.cardInk }}>
      {call.level}
      <Text style={{ color: red ? (onFelt ? t.red : t.cardRed) : onFelt ? '#fff' : t.cardInk }}>{STRAIN_SYMBOLS[call.strain]}</Text>
    </Text>
  );
}

/** The auction as a four-column table: West, North, East, South. */
export function AuctionTable({ dealer, auction, vulnerable, compact }: {
  dealer: Seat; auction: AuctionEntry[]; vulnerable: [boolean, boolean]; compact?: boolean;
}) {
  const t = useTheme();
  const columns: Seat[] = [3, 0, 1, 2];
  const grid = auctionGrid(dealer, auction, columns);
  const cell = compact ? 26 : 30;
  return (
    <View accessibilityLabel={'Auction: ' + (auction.length ? auction.map((e) => `${SEAT_NAMES[e.seat]} ${callName(e.call)}`).join(', ') : 'no calls yet')}
      style={{ backgroundColor: 'rgba(0,0,0,0.28)', borderRadius: 14, padding: 8, minWidth: 220 }}>
      <View style={{ flexDirection: 'row' }}>
        {columns.map((s) => {
          const vul = vulnerable[s % 2];
          return (
            <View key={s} style={{ flex: 1, alignItems: 'center', paddingVertical: 3, borderRadius: 6, backgroundColor: vul ? 'rgba(255,90,90,0.45)' : 'rgba(255,255,255,0.1)', marginHorizontal: 2 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: '#fff' }}>{SEAT_LETTERS[s]}{s === dealer ? ' ·D' : ''}</Text>
            </View>
          );
        })}
      </View>
      {grid.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', height: cell }}>
          {row.map((e, i) => (
            <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              {e ? <CallText call={e.call} size={compact ? 14 : 16} /> : null}
            </View>
          ))}
        </View>
      ))}
      {grid.length === 0 && <Text style={{ fontFamily: fonts.body, color: t.textDim, textAlign: 'center', paddingTop: 6 }}>No calls yet</Text>}
    </View>
  );
}

/** Bidding box: choose a level, then a suit or NT. Pass, Double and Redouble are always to hand. */
export function BiddingBox({ legal, onCall, hint, doubles = true }: { legal: Call[]; onCall: (c: Call) => void; hint?: Call | null; doubles?: boolean }) {
  const t = useTheme();
  const [level, setLevel] = useState<number | null>(null);
  const can = (c: Call) => legal.some((l) => callsEqual(l, c));
  const levelsOk = useMemo(() => [1, 2, 3, 4, 5, 6, 7].map((l) => legal.some((c) => c.type === 'bid' && c.level === l)), [legal]);
  const press = (c: Call) => { tap(); setLevel(null); onCall(c); };
  const isHint = (c: Call) => !!hint && callsEqual(hint, c);
  const hintLevel = hint && hint.type === 'bid' ? hint.level : null;
  const chip = (on: boolean, highlighted: boolean) => ({
    flex: 1, minHeight: 46, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const,
    backgroundColor: on ? '#fffdf8' : 'rgba(255,255,255,0.12)', opacity: on ? 1 : 0.4,
    borderWidth: highlighted ? 3 : 0, borderColor: t.gold,
  });
  return (
    <View style={{ gap: 8, padding: 10, backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 18 }}>
      <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel="Bid level">
        {[1, 2, 3, 4, 5, 6, 7].map((l, i) => {
          const on = levelsOk[i];
          const sel = level === l;
          return (
            <Pressable key={l} disabled={!on} accessibilityRole="radio" accessibilityState={{ checked: sel, disabled: !on }} accessibilityLabel={`Level ${l}`}
              onPress={() => { tap(); setLevel(sel ? null : l); }}
              style={[chip(on, hintLevel === l && level === null), sel && { backgroundColor: t.gold }]}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 22, color: sel ? t.goldInk : t.cardInk }}>{l}</Text>
            </Pressable>
          );
        })}
      </View>
      {level !== null && (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {([0, 1, 2, 3, 4] as Strain[]).map((s) => {
            const c: Call = { type: 'bid', level, strain: s };
            const on = can(c);
            return (
              <Pressable key={s} disabled={!on} accessibilityRole="button" accessibilityLabel={callName(c)} onPress={() => press(c)} style={chip(on, isHint(c))}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: STRAIN_COLOUR(s, t) }}>
                  <Text style={{ color: t.cardInk }}>{level}</Text>{STRAIN_SYMBOLS[s]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Pass" onPress={() => press({ type: 'pass' })}
          style={[chip(true, isHint({ type: 'pass' })), { flex: 2, backgroundColor: '#5cc27a' }]}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 19, color: '#06311a' }}>Pass</Text>
        </Pressable>
        {doubles && (
          <>
        <Pressable disabled={!can({ type: 'double' })} accessibilityRole="button" accessibilityLabel="Double" accessibilityState={{ disabled: !can({ type: 'double' }) }}
          onPress={() => press({ type: 'double' })} style={[chip(can({ type: 'double' }), isHint({ type: 'double' })), can({ type: 'double' }) && { backgroundColor: '#e2504a' }]}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 19, color: '#fff' }}>X</Text>
        </Pressable>
        <Pressable disabled={!can({ type: 'redouble' })} accessibilityRole="button" accessibilityLabel="Redouble" accessibilityState={{ disabled: !can({ type: 'redouble' }) }}
          onPress={() => press({ type: 'redouble' })} style={[chip(can({ type: 'redouble' }), isHint({ type: 'redouble' })), can({ type: 'redouble' }) && { backgroundColor: '#3d7fe0' }]}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 19, color: '#fff' }}>XX</Text>
        </Pressable>
          </>
        )}
      </View>
    </View>
  );
}
