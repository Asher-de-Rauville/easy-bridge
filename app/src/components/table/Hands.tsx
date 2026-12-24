import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { CardId, SEAT_NAMES, Seat, Strain, SUIT_NAMES, handColumns, sortHand } from '@easy-bridge/engine';
import { CARD_RATIO, PlayingCard } from '@/components/cards/PlayingCard';
import { useSettings } from '@/state/settings';
import { fonts, useTheme } from '@/theme';

function useScreenReader() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setOn).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => sub.remove();
  }, []);
  return on;
}

/** Card width for the player's own hand, from the screen size and the "bigger cards" setting. */
export function useHandCardWidth(avail: number) {
  const { settings } = useSettings();
  const step = settings.bigCards ? 0.36 : 0.42;
  const w = avail / (1 + 12 * step);
  return { width: Math.min(settings.bigCards ? 104 : 88, Math.max(44, w)), step };
}

/**
 * A hand fanned in one row, sorted by suit with colours alternating (trumps first).
 * Tap a card to lift it, tap it again to play it (one tap with a screen reader).
 */
export function HandFan({ cards, trump, legal, active, onPlay, avail, hint, label }: {
  cards: CardId[]; trump: Strain | null; legal: CardId[] | null; active: boolean; onPlay?: (c: CardId) => void;
  avail: number; hint?: CardId | null; label: string;
}) {
  const sorted = sortHand(cards, trump);
  const { width, step } = useHandCardWidth(avail);
  const [lifted, setLifted] = useState<CardId | null>(null);
  const reader = useScreenReader();
  useEffect(() => { if (!active) setLifted(null); }, [active]);
  const n = sorted.length;
  const spacing = n > 1 ? Math.min(width * 0.66, (avail - width) / (n - 1), width * Math.max(step, 0.42) * 1.6) : 0;
  const total = n ? width + spacing * (n - 1) : width;
  return (
    <View accessibilityLabel={label} style={{ height: width * CARD_RATIO + 18, width: total, alignSelf: 'center' }}>
      {sorted.map((c, i) => {
        const ok = !legal || legal.includes(c);
        const up = lifted === c || hint === c;
        return (
          <View key={c} style={{ position: 'absolute', left: i * spacing, top: up ? 0 : 16 }}>
            <PlayingCard
              card={c}
              width={width}
              face={width < 64 ? 'stack' : 'full'}
              dimmed={active && !ok}
              highlighted={hint === c}
              disabled={!active || !ok || !onPlay}
              accessibilityHint={active && ok ? (reader ? 'Plays this card' : 'Tap to lift, tap again to play') : undefined}
              onPress={onPlay ? () => {
                if (reader || lifted === c) { setLifted(null); onPlay(c); } else setLifted(c);
              } : undefined}
            />
          </View>
        );
      })}
    </View>
  );
}

/** Dummy (or an open hand): face up, one column per suit, trumps first. */
export function SuitColumns({ cards, trump, legal, active, onPlay, cardWidth, overlap = 0.3, hint, label }: {
  cards: CardId[]; trump: Strain | null; legal: CardId[] | null; active: boolean; onPlay?: (c: CardId) => void;
  cardWidth: number; overlap?: number; hint?: CardId | null; label: string;
}) {
  const cols = handColumns(cards, trump);
  const h = cardWidth * CARD_RATIO;
  const step = h * overlap;
  return (
    <View accessibilityLabel={label} style={{ flexDirection: 'row', gap: cardWidth * 0.1, justifyContent: 'center' }}>
      {cols.map(({ suit, cards: col }) => (
        <View key={suit} accessibilityLabel={`${col.length} ${SUIT_NAMES[suit]}`} style={{ width: cardWidth, height: col.length ? h + step * (col.length - 1) : 0 }}>
          {col.map((c, i) => {
            const ok = !legal || legal.includes(c);
            return (
              <View key={c} style={{ position: 'absolute', top: i * step }}>
                <PlayingCard card={c} width={cardWidth} dimmed={active && !ok} highlighted={hint === c}
                  disabled={!active || !ok || !onPlay} onPress={onPlay ? () => onPlay(c) : undefined} />
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** A hidden hand: a small fan of card backs. */
export function HiddenHand({ count, vertical, cardWidth, label }: { count: number; vertical?: boolean; cardWidth: number; label: string }) {
  const { settings } = useSettings();
  const h = cardWidth * CARD_RATIO;
  const step = vertical ? Math.min(h * 0.16, 9) : Math.min(cardWidth * 0.22, 12);
  const n = Math.max(0, count);
  return (
    <View accessible accessibilityLabel={`${label}: ${n} cards`}
      style={{ width: vertical ? cardWidth : cardWidth + step * Math.max(0, n - 1), height: vertical ? h + step * Math.max(0, n - 1) : h }}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: vertical ? 0 : i * step, top: vertical ? i * step : 0 }}>
          <PlayingCard faceDown width={cardWidth} back={settings.cardBack} />
        </View>
      ))}
    </View>
  );
}

/** Name tag for a seat: "West · Computer", gold when that player is to act. */
export function SeatTag({ seat, who, active, dealer, vulnerable, tricks, short }: {
  seat: Seat; who: string; active: boolean; dealer: boolean; vulnerable: boolean; tricks?: number; short?: boolean;
}) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`${SEAT_NAMES[seat]}, ${who}${dealer ? ', dealer' : ''}${vulnerable ? ', vulnerable' : ''}${active ? ', to play' : ''}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 3,
        backgroundColor: active ? t.gold : 'rgba(0,0,0,0.3)', alignSelf: 'center', borderRadius: short ? 12 : 99, borderWidth: vulnerable ? 2 : 0, borderColor: '#ff6b6b' }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: active ? t.goldInk : '#fff', textAlign: 'center' }}>
        {SEAT_NAMES[seat]}
        {short ? '\n' : ' · '}
        <Text style={{ fontFamily: fonts.body, fontSize: short ? 11 : 13, color: active ? t.goldInk : t.textDim }}>{who}</Text>
      </Text>
      {dealer && (
        <View style={{ backgroundColor: '#fff', borderRadius: 99, width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: '#000' }}>D</Text>
        </View>
      )}
      {tricks !== undefined && <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: active ? t.goldInk : t.gold }}>{tricks}</Text>}
    </View>
  );
}

export function useTableSize() {
  const { width, height } = useWindowDimensions();
  const w = Math.min(width, 700);
  return { width: w, height, small: w < 360 || height < 680 };
}

export const Pressed = Pressable;
