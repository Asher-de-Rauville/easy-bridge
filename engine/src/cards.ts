/**
 * Cards, suits, seats and hands.
 *
 * A card is stored as a number 0–51: suit * 13 + (rank - 2).
 *   suit: 0 = clubs, 1 = diamonds, 2 = hearts, 3 = spades  (bidding rank order)
 *   rank: 2–14, where 11 = J, 12 = Q, 13 = K, 14 = A
 * Seats: 0 = North, 1 = East, 2 = South, 3 = West (clockwise).
 * Sides: 0 = North–South, 1 = East–West (seat % 2).
 */

export type Suit = 0 | 1 | 2 | 3;
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
export type CardId = number;
export type Seat = 0 | 1 | 2 | 3;
export type Side = 0 | 1;
/** 0–3 are the suits, 4 is no-trumps. */
export type Strain = 0 | 1 | 2 | 3 | 4;

export const CLUBS: Suit = 0;
export const DIAMONDS: Suit = 1;
export const HEARTS: Suit = 2;
export const SPADES: Suit = 3;
export const NT: Strain = 4;

export const NORTH: Seat = 0;
export const EAST: Seat = 1;
export const SOUTH: Seat = 2;
export const WEST: Seat = 3;

export const SUITS: readonly Suit[] = [0, 1, 2, 3];
export const SEATS: readonly Seat[] = [0, 1, 2, 3];

export const SUIT_SYMBOLS = ['♣', '♦', '♥', '♠'] as const;
export const STRAIN_SYMBOLS = ['♣', '♦', '♥', '♠', 'NT'] as const;
export const SUIT_NAMES = ['clubs', 'diamonds', 'hearts', 'spades'] as const;
export const SUIT_NAMES_SINGULAR = ['club', 'diamond', 'heart', 'spade'] as const;
export const STRAIN_NAMES = ['clubs', 'diamonds', 'hearts', 'spades', 'no trumps'] as const;
export const SEAT_NAMES = ['North', 'East', 'South', 'West'] as const;
export const SEAT_LETTERS = ['N', 'E', 'S', 'W'] as const;

const RANK_LABELS: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const RANK_WORDS: Record<number, string> = {
  2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight',
  9: 'Nine', 10: 'Ten', 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace',
};

export const makeCard = (suit: Suit, rank: Rank): CardId => suit * 13 + (rank - 2);
export const suitOf = (c: CardId): Suit => Math.floor(c / 13) as Suit;
export const rankOf = (c: CardId): Rank => ((c % 13) + 2) as Rank;

export const isRed = (s: Suit): boolean => s === DIAMONDS || s === HEARTS;
export const isMajor = (s: Strain): boolean => s === HEARTS || s === SPADES;
export const isMinor = (s: Strain): boolean => s === CLUBS || s === DIAMONDS;

export const sideOf = (seat: Seat): Side => (seat % 2) as Side;
export const partnerOf = (seat: Seat): Seat => ((seat + 2) % 4) as Seat;
export const nextSeat = (seat: Seat, n = 1): Seat => ((((seat + n) % 4) + 4) % 4) as Seat;
export const lhoOf = (seat: Seat): Seat => nextSeat(seat, 1);
export const rhoOf = (seat: Seat): Seat => nextSeat(seat, 3);

export const rankLabel = (r: Rank): string => RANK_LABELS[r] ?? String(r);
/** "A♠", "10♥" */
export const cardLabel = (c: CardId): string => rankLabel(rankOf(c)) + SUIT_SYMBOLS[suitOf(c)];
/** "Ace of spades" — for accessibility labels. */
export const cardName = (c: CardId): string => `${RANK_WORDS[rankOf(c)]} of ${SUIT_NAMES[suitOf(c)]}`;

/** Parse "AS", "10h", "TD", "Q♠" into a card. */
export function parseCard(text: string): CardId {
  const t = text.trim().toUpperCase();
  const suitCh = t.slice(-1);
  const rankStr = t.slice(0, -1);
  const suitIdx = 'CDHS'.indexOf(suitCh) >= 0 ? 'CDHS'.indexOf(suitCh) : (SUIT_SYMBOLS as readonly string[]).indexOf(suitCh);
  const rankMap: Record<string, Rank> = { A: 14, K: 13, Q: 12, J: 11, T: 10 };
  const rank = rankMap[rankStr] ?? (Number(rankStr) as Rank);
  if (suitIdx < 0 || !(rank >= 2 && rank <= 14)) throw new Error(`Bad card: ${text}`);
  return makeCard(suitIdx as Suit, rank);
}

/**
 * Parse a hand written by suit: "AKQ2.J104.986.732" (spades.hearts.diamonds.clubs), "-" for a void.
 */
export function parseHand(text: string): CardId[] {
  const parts = text.split('.');
  if (parts.length !== 4) throw new Error(`Hand needs four suits: ${text}`);
  const out: CardId[] = [];
  parts.forEach((p, i) => {
    const suit = (3 - i) as Suit;
    const s = p.replace(/10/g, 'T').replace('-', '');
    for (const ch of s) out.push(parseCard(ch + 'CDHS'[suit]));
  });
  return out;
}

export function fullDeck(): CardId[] {
  return Array.from({ length: 52 }, (_, i) => i);
}

/** High-card points: A 4, K 3, Q 2, J 1. */
export const cardHcp = (c: CardId): number => Math.max(0, rankOf(c) - 10);
export const hcp = (hand: readonly CardId[]): number => hand.reduce((t, c) => t + cardHcp(c), 0);

export const cardsInSuit = (hand: readonly CardId[], s: Suit): CardId[] => hand.filter((c) => suitOf(c) === s);
export const suitLength = (hand: readonly CardId[], s: Suit): number => hand.reduce((t, c) => t + (suitOf(c) === s ? 1 : 0), 0);
export const suitLengths = (hand: readonly CardId[]): [number, number, number, number] => {
  const l: [number, number, number, number] = [0, 0, 0, 0];
  for (const c of hand) l[suitOf(c)]++;
  return l;
};

/** No void, no singleton, at most one doubleton. */
export function isBalanced(hand: readonly CardId[]): boolean {
  const l = suitLengths(hand);
  if (l.some((n) => n < 2)) return false;
  return l.filter((n) => n === 2).length <= 1 && Math.max(...l) <= 5;
}

/**
 * Order suits for display: alternating black/red (♠ ♥ ♣ ♦), and once there is a
 * trump suit it is put first while keeping the colours alternating where possible.
 */
export function displaySuitOrder(trump: Strain | null = null): Suit[] {
  if (trump === null || trump === NT) return [SPADES, HEARTS, CLUBS, DIAMONDS];
  const orders: Record<Suit, Suit[]> = {
    3: [SPADES, HEARTS, CLUBS, DIAMONDS],
    2: [HEARTS, SPADES, DIAMONDS, CLUBS],
    1: [DIAMONDS, SPADES, HEARTS, CLUBS],
    0: [CLUBS, HEARTS, SPADES, DIAMONDS],
  };
  return orders[trump as Suit];
}

/** Sort a hand for display: by suit (alternating colours, trumps first), high to low. */
export function sortHand(hand: readonly CardId[], trump: Strain | null = null): CardId[] {
  const order = displaySuitOrder(trump);
  return [...hand].sort((a, b) => {
    const sa = order.indexOf(suitOf(a));
    const sb = order.indexOf(suitOf(b));
    return sa !== sb ? sa - sb : rankOf(b) - rankOf(a);
  });
}

/** Group a hand into suit columns in display order (for dummy). */
export function handColumns(hand: readonly CardId[], trump: Strain | null = null): { suit: Suit; cards: CardId[] }[] {
  return displaySuitOrder(trump).map((suit) => ({
    suit,
    cards: cardsInSuit(hand, suit).sort((a, b) => rankOf(b) - rankOf(a)),
  }));
}
