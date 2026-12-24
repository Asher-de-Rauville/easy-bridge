import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { CardId, Seat, TrickCard } from '@easy-bridge/engine';
import { PlayingCard, CARD_RATIO } from '@/components/cards/PlayingCard';

/** How much room the trick needs, in card widths and card heights. */
export const TRICK_WIDTH = 2.92;
export const TRICK_HEIGHT = 2.12;

/** Where each seat's card sits in the middle of the table, relative to the centre (you are South). */
// West and East sit just clear of North and South, so no card hides another's rank or suit.
const POS: Record<Seat, [number, number]> = { 0: [0, -0.6], 1: [0.94, -0.08], 2: [0, 0.44], 3: [-0.94, -0.08] };
const FROM: Record<Seat, [number, number]> = { 0: [0, -1.6], 1: [1.8, 0], 2: [0, 1.9], 3: [-1.8, 0] };

function FlyingCard({ seat, card, w, duration, winner }: { seat: Seat; card: CardId; w: number; duration: number; winner: Seat | null }) {
  const h = w * CARD_RATIO;
  const [px, py] = POS[seat];
  const [fx, fy] = FROM[seat];
  const x = useSharedValue(fx * w);
  const y = useSharedValue(fy * h);
  const o = useSharedValue(0);
  useEffect(() => {
    x.value = withTiming(px * w, { duration, easing: Easing.out(Easing.cubic) });
    y.value = withTiming(py * h, { duration, easing: Easing.out(Easing.cubic) });
    o.value = withTiming(1, { duration: duration * 0.6 });
  }, []);
  useEffect(() => {
    if (winner === null) return;
    // Sweep the finished trick towards the winner.
    const [wx, wy] = FROM[winner];
    const t = setTimeout(() => {
      x.value = withTiming(wx * w * 0.9, { duration: duration * 1.2 });
      y.value = withTiming(wy * h * 0.9, { duration: duration * 1.2 });
      o.value = withTiming(0, { duration: duration * 1.2 });
    }, duration * 2.2);
    return () => clearTimeout(t);
  }, [winner]);
  const style = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateX: x.value }, { translateY: y.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: -w / 2, top: -h / 2 }, style]}>
      <PlayingCard card={card} width={w} />
    </Animated.View>
  );
}

/** The current trick in the middle of the table. Cards fly in from the player who plays them. */
export function TrickArea({ cards, cardWidth, duration, winner, trickKey }: {
  cards: TrickCard[]; cardWidth: number; duration: number; winner: Seat | null; trickKey: string;
}) {
  const h = cardWidth * CARD_RATIO;
  return (
    <View accessible accessibilityLabel={cards.length ? 'Cards on the table' : 'No cards on the table yet'}
      style={{ width: cardWidth * TRICK_WIDTH, height: h * TRICK_HEIGHT, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 0, height: 0 }}>
        {cards.map((c) => (
          <FlyingCard key={`${trickKey}-${c.card}`} seat={c.seat} card={c.card} w={cardWidth} duration={duration} winner={winner} />
        ))}
      </View>
    </View>
  );
}
