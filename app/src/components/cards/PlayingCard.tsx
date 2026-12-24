import React, { memo } from 'react';
import { Pressable, View, StyleProp, ViewStyle } from 'react-native';
import Svg, { Defs, Pattern, Path, Rect, Circle, G } from 'react-native-svg';
import { CardId, cardName, isRed, rankOf, suitOf } from '@easy-bridge/engine';
import { CardFace, CompactFace, Pip } from './art';
import { CardBack as BackColour } from '@/state/settings';
import { useTheme } from '@/theme';

export const CARD_RATIO = 1.42;

const BACKS: Record<BackColour, [string, string]> = {
  red: ['#c23444', '#a32634'],
  blue: ['#2f5fb3', '#203f80'],
  green: ['#1f8a5b', '#126241'],
};

/** Card back: a white border round a lattice in the chosen colour, with a small gold emblem. */
export const CardBackArt = memo(function CardBackArt({ colour, id }: { colour: BackColour; id: string }) {
  const [a, b] = BACKS[colour];
  return (
    <Svg viewBox="0 0 100 142" width="100%" height="100%">
      <Defs>
        <Pattern id={`lat-${id}`} patternUnits="userSpaceOnUse" width={10} height={10} patternTransform="rotate(45)">
          <Rect width={10} height={10} fill={b} />
          <Rect width={5} height={10} fill={a} />
          <Rect width={10} height={1} fill="rgba(255,255,255,0.22)" />
        </Pattern>
      </Defs>
      <Rect x={7} y={7} width={86} height={128} rx={7} fill={`url(#lat-${id})`} />
      <Rect x={7} y={7} width={86} height={128} rx={7} fill="none" stroke={b} strokeWidth={1.5} />
      <Circle cx={50} cy={71} r={15} fill={b} stroke="#ffc94a" strokeWidth={2} />
      <G>
        <Pip suit={3} x={45} y={68} size={11} fill="#ffc94a" />
        <Pip suit={2} x={55} y={74} size={11} fill="#ffc94a" />
      </G>
      <Path d="M30 71 L35 71 M65 71 L70 71" stroke="#ffc94a" strokeWidth={1.5} />
    </Svg>
  );
});

export interface PlayingCardProps {
  card?: CardId;
  width: number;
  faceDown?: boolean;
  back?: BackColour;
  dimmed?: boolean;
  highlighted?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
  /**
   * How to draw the face. 'auto' (the default) uses the big, simple 'row' face on small cards.
   * Hands fanned sideways pass 'stack' or 'full'.
   */
  face?: 'auto' | 'full' | 'row' | 'stack';
}

/** Below this width the full pip layout gets hard to read. */
export const COMPACT_BELOW = 72;

/** A playing card (face or back), optionally tappable. */
export const PlayingCard = memo(function PlayingCard({
  card, width, faceDown, back = 'red', dimmed, highlighted, onPress, disabled, style, accessibilityHint, face = 'auto',
}: PlayingCardProps) {
  const layout = face === 'auto' ? (width < COMPACT_BELOW ? 'row' : 'full') : face;
  const t = useTheme();
  const height = width * CARD_RATIO;
  const showFace = !faceDown && card !== undefined;
  const suit = card !== undefined ? suitOf(card) : 0;
  const ink = isRed(suit) ? t.cardRed : t.cardInk;
  const body = (
    <View
      style={[
        {
          width, height, borderRadius: width * 0.1, backgroundColor: showFace ? t.card : '#ffffff', overflow: 'hidden',
          shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 4,
          borderWidth: highlighted ? 3 : 0.5, borderColor: highlighted ? t.gold : 'rgba(0,0,0,0.18)',
        },
        style,
      ]}
    >
      {showFace ? (
        <Svg viewBox="0 0 100 142" width="100%" height="100%">
          {layout === 'full'
            ? <CardFace suit={suit} rank={rankOf(card!)} ink={ink} />
            : <CompactFace suit={suit} rank={rankOf(card!)} ink={ink} layout={layout} />}
        </Svg>
      ) : (
        <CardBackArt colour={back} id={back} />
      )}
      {dimmed && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.38)' }} />}
    </View>
  );
  const label = showFace ? cardName(card!) : 'Card, face down';
  if (!onPress) {
    return <View accessible accessibilityRole="image" accessibilityLabel={label}>{body}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
    >
      {body}
    </Pressable>
  );
});
