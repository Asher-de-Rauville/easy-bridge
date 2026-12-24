/**
 * Card artwork, drawn with SVG in a 100 × 142 box. All shapes are our own designs.
 */
import React from 'react';
import { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { Suit, Rank, rankLabel } from '@easy-bridge/engine';

/** Suit shapes in a 100 × 100 box. */
export const SUIT_PATH: Record<Suit, string> = {
  // ♣ three round leaves and a flared stem
  0: 'M50 6a19 19 0 1 1-0.1 0Z M26 38a19 19 0 1 1-0.1 0Z M74 38a19 19 0 1 1-0.1 0Z M40 46L60 46L58 64L42 64Z M46 58C46 76 42 86 30 96L70 96C58 86 54 76 54 58Z',
  // ♦ a diamond with slightly curved sides
  1: 'M50 2Q64 30 88 50Q64 70 50 98Q36 70 12 50Q36 30 50 2Z',
  // ♥
  2: 'M50 90C20 66 4 50 4 31C4 15 16 5 29.5 5C39 5 46 11 50 19C54 11 61 5 70.5 5C84 5 96 15 96 31C96 50 80 66 50 90Z',
  // ♠ an upside-down heart with a flared stem
  3: 'M50 4C60 22 96 40 96 62C96 76 85 84 73 84C64 84 57 79 54 73C55 82 58 90 68 97L32 97C42 90 45 82 46 73C43 79 36 84 27 84C15 84 4 76 4 62C4 40 40 22 50 4Z',
};

export function Pip({ suit, x, y, size, fill, flip }: { suit: Suit; x: number; y: number; size: number; fill: string; flip?: boolean }) {
  const t = `translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})`;
  return (
    <G transform={flip ? `rotate(180 ${x} ${y})` : undefined}>
      <Path d={SUIT_PATH[suit]} fill={fill} transform={t} />
    </G>
  );
}

/** Pip positions for 2–10 (x, y). Pips below the middle are drawn upside down. */
const L = 32, C = 50, R = 68;
const PIPS: Record<number, [number, number][]> = {
  2: [[C, 26], [C, 116]],
  3: [[C, 26], [C, 71], [C, 116]],
  4: [[L, 26], [R, 26], [L, 116], [R, 116]],
  5: [[L, 26], [R, 26], [C, 71], [L, 116], [R, 116]],
  6: [[L, 26], [R, 26], [L, 71], [R, 71], [L, 116], [R, 116]],
  7: [[L, 26], [R, 26], [C, 48.5], [L, 71], [R, 71], [L, 116], [R, 116]],
  8: [[L, 26], [R, 26], [C, 48.5], [L, 71], [R, 71], [C, 93.5], [L, 116], [R, 116]],
  9: [[L, 26], [R, 26], [L, 56], [R, 56], [C, 71], [L, 86], [R, 86], [L, 116], [R, 116]],
  10: [[L, 26], [R, 26], [C, 41], [L, 56], [R, 56], [L, 86], [R, 86], [C, 101], [L, 116], [R, 116]],
};

export const INDEX_FONT = 'Nunito_800ExtraBold';

/** Rank and suit in the top-left corner (repeated upside down bottom-right). */
function Index({ rank, suit, ink }: { rank: Rank; suit: Suit; ink: string }) {
  const label = rankLabel(rank);
  const ten = label === '10';
  return (
    <G>
      <SvgText x={12} y={24} textAnchor="middle" fontFamily={INDEX_FONT} fontWeight="800" fontSize={ten ? 19 : 23} letterSpacing={ten ? -1.5 : 0} fill={ink}>
        {label}
      </SvgText>
      <Pip suit={suit} x={12} y={35} size={13} fill={ink} />
    </G>
  );
}

const GOLD = '#e2a72e';
const SKIN = '#f5d3a8';
const LINE = '#15171c';

/** Upper half of a court figure (King 13, Queen 12, Jack 11); drawn twice for a double-ended card. */
function CourtHalf({ rank, suit }: { rank: 11 | 12 | 13; suit: Suit }) {
  const red = suit === 1 || suit === 2;
  const robe = red ? '#c8283a' : '#27489a';
  const trim = red ? '#27489a' : '#c8283a';
  const hair = rank === 12 ? '#8a4a1b' : rank === 13 ? '#e8e4dc' : '#5a3a1e';
  const ink = red ? '#d22b3a' : LINE;
  return (
    <G>
      {/* item held: King a sceptre, Queen a flower, Jack a halberd */}
      {rank === 13 && (
        <G>
          <Line x1={67} y1={70} x2={69} y2={30} stroke={GOLD} strokeWidth={2.4} />
          <Circle cx={69.2} cy={28} r={3.4} fill={GOLD} stroke={LINE} strokeWidth={0.6} />
          <Path d="M66.5 36 L72 36" stroke={GOLD} strokeWidth={1.6} />
        </G>
      )}
      {rank === 12 && (
        <G>
          <Path d="M32 70 C31 62 33 54 34 47" stroke="#3c8d4f" strokeWidth={1.6} fill="none" />
          <Path d="M33 58 C29 56 28 53 29 51 C31 52 33 54 33 58 Z" fill="#3c8d4f" />
          {[0, 72, 144, 216, 288].map((a) => (
            <Circle key={a} cx={34 + 3.2 * Math.cos((a * Math.PI) / 180)} cy={45 + 3.2 * Math.sin((a * Math.PI) / 180)} r={2.4} fill={trim} />
          ))}
          <Circle cx={34} cy={45} r={1.8} fill={GOLD} />
        </G>
      )}
      {rank === 11 && (
        <G>
          <Line x1={70} y1={70} x2={67} y2={26} stroke="#7a5a2e" strokeWidth={2} />
          <Path d="M67.4 27 C73 28 75 32 74 36 C71 34 69 33 67.8 33 Z" fill="#c9ced6" stroke={LINE} strokeWidth={0.6} />
          <Path d="M67.2 24 L66.2 19 L68.6 23.6 Z" fill="#c9ced6" stroke={LINE} strokeWidth={0.5} />
        </G>
      )}
      {/* body */}
      <Path d="M26 71 C26 58 36 51 50 51 C64 51 74 58 74 71 Z" fill={robe} stroke={LINE} strokeWidth={0.8} />
      <Path d="M33 63 L38 71 M67 63 L62 71" stroke="#fff" strokeWidth={1.6} opacity={0.7} />
      <Path d="M43 51 L50 62 L57 51 Z" fill={GOLD} stroke={LINE} strokeWidth={0.6} />
      <Path d="M47 62 L53 62 L52 71 L48 71 Z" fill={trim} />
      {/* head */}
      {rank === 12 && <Path d="M39 47 C37 35 42 30 50 30 C58 30 63 35 61 47 C60 55 58 59 56 61 L56 46 C56 41 54 38 50 38 C46 38 44 41 44 46 L44 61 C42 59 40 55 39 47 Z" fill={hair} />}
      <Circle cx={50} cy={42} r={8.5} fill={SKIN} stroke={LINE} strokeWidth={0.7} />
      <Circle cx={47} cy={41} r={0.9} fill={LINE} />
      <Circle cx={53} cy={41} r={0.9} fill={LINE} />
      <Path d="M47.5 45.5 Q50 47.2 52.5 45.5" stroke="#a5503a" strokeWidth={0.9} fill="none" />
      {rank === 13 && (
        <G>
          <Path d="M42 45 C42 53 46 56 50 56 C54 56 58 53 58 45 C55.5 48 53 49 50 49 C47 49 44.5 48 42 45 Z" fill={hair} stroke={LINE} strokeWidth={0.5} />
          <Path d="M40 34 L40 24 L44.5 29 L50 21.5 L55.5 29 L60 24 L60 34 Z" fill={GOLD} stroke={LINE} strokeWidth={0.8} />
          <Circle cx={50} cy={30.5} r={1.5} fill={trim} />
        </G>
      )}
      {rank === 12 && <Path d="M42.5 34 L44 28.5 L47 31.5 L50 26.5 L53 31.5 L56 28.5 L57.5 34 Z" fill={GOLD} stroke={LINE} strokeWidth={0.7} />}
      {rank === 11 && (
        <G>
          <Path d="M41.5 40 C41 35 44 33.5 50 33.5 C56 33.5 59 35 58.5 40 C57 37.5 54 37 50 37 C46 37 43 37.5 41.5 40 Z" fill={hair} />
          <Path d="M39 36 C40 27 60 27 61 36 Z" fill={trim} stroke={LINE} strokeWidth={0.8} />
          <Path d="M59.5 33 C65 26 69 22 74 20.5 C71 26 67 30.5 61.5 35 Z" fill={GOLD} stroke={LINE} strokeWidth={0.5} />
        </G>
      )}
      {/* suit badge in the frame's corner */}
      <Pip suit={suit} x={27.5} y={25.5} size={9} fill={ink} />
    </G>
  );
}

export function CourtArt({ rank, suit }: { rank: 11 | 12 | 13; suit: Suit }) {
  return (
    <G>
      <Rect x={20} y={18} width={60} height={106} rx={3} fill="#fff7e6" stroke={GOLD} strokeWidth={1.4} />
      <CourtHalf rank={rank} suit={suit} />
      <G transform="rotate(180 50 71)">
        <CourtHalf rank={rank} suit={suit} />
      </G>
      <Line x1={20} y1={71} x2={80} y2={71} stroke={GOLD} strokeWidth={1} />
    </G>
  );
}

/** The decorated Ace of Spades. */
function AceOfSpades({ ink }: { ink: string }) {
  return (
    <G>
      <Circle cx={50} cy={71} r={34} fill="none" stroke={GOLD} strokeWidth={1.6} />
      <Circle cx={50} cy={71} r={30} fill="none" stroke={ink} strokeWidth={0.8} strokeDasharray="2 2.5" />
      {[0, 90, 180, 270].map((a) => (
        <G key={a} transform={`rotate(${a} 50 71)`}>
          <Path d="M50 33 L52.5 37 L50 41 L47.5 37 Z" fill={GOLD} />
          <Path d="M58 36 C63 38 66 42 67 46" stroke={GOLD} strokeWidth={1} fill="none" />
          <Path d="M42 36 C37 38 34 42 33 46" stroke={GOLD} strokeWidth={1} fill="none" />
        </G>
      ))}
      <Pip suit={3} x={50} y={71} size={46} fill={ink} />
      <Circle cx={50} cy={64} r={2} fill={GOLD} />
    </G>
  );
}

/** Everything drawn on a card face except the white card itself. */
export function CardFace({ suit, rank, ink }: { suit: Suit; rank: Rank; ink: string }) {
  let middle: React.ReactNode;
  if (rank <= 10) {
    middle = PIPS[rank].map(([x, y], i) => <Pip key={i} suit={suit} x={x} y={y} size={17} fill={ink} flip={y > 71} />);
  } else if (rank === 14) {
    middle = suit === 3 ? <AceOfSpades ink={ink} /> : <Pip suit={suit} x={50} y={71} size={40} fill={ink} />;
  } else {
    middle = <CourtArt rank={rank as 11 | 12 | 13} suit={suit} />;
  }
  return (
    <G>
      {middle}
      <Index rank={rank} suit={suit} ink={ink} />
      <G transform="rotate(180 50 71)">
        <Index rank={rank} suit={suit} ink={ink} />
      </G>
    </G>
  );
}

/**
 * A face for small cards (the dummy, the cards in the middle of the table, small phones),
 * where a full pip layout would make the rank and suit too small to read.
 * - 'row': big rank and suit side by side along the top, readable when cards overlap downwards.
 * - 'stack': big rank above a big suit down the left, readable when cards overlap sideways.
 * One large suit sign fills the middle; picture cards get a gold frame.
 */
export function CompactFace({ suit, rank, ink, layout }: { suit: Suit; rank: Rank; ink: string; layout: 'row' | 'stack' }) {
  const label = rankLabel(rank);
  const ten = label === '10';
  const court = rank >= 11 && rank <= 13;
  const index = layout === 'row' ? (
    <G>
      <SvgText x={ten ? 3 : 7} y={38} fontFamily={INDEX_FONT} fontWeight="800" fontSize={ten ? 38 : 44} letterSpacing={ten ? -4 : 0} fill={ink}>
        {label}
      </SvgText>
      <Pip suit={suit} x={74} y={22} size={34} fill={ink} />
    </G>
  ) : (
    <G>
      <SvgText x={21} y={38} textAnchor="middle" fontFamily={INDEX_FONT} fontWeight="800" fontSize={ten ? 30 : 40} letterSpacing={ten ? -3 : 0} fill={ink}>
        {label}
      </SvgText>
      <Pip suit={suit} x={21} y={60} size={30} fill={ink} />
    </G>
  );
  const cx = layout === 'row' ? 50 : 60;
  const cy = layout === 'row' ? 94 : 100;
  return (
    <G>
      {court && <Rect x={cx - 30} y={cy - 36} width={60} height={72} rx={6} fill="#fff7e6" stroke={GOLD} strokeWidth={3} />}
      <Pip suit={suit} x={cx} y={cy} size={court ? 40 : rank === 14 ? 66 : 56} fill={ink} />
      {index}
    </G>
  );
}
