import { CardId, Suit, SUITS, cardsInSuit, hcp, rankOf, suitLength, suitLengths, isBalanced } from '../cards';

/** +1 for every card over four in a suit. */
export const lengthPoints = (hand: readonly CardId[]): number =>
  suitLengths(hand).reduce((t, n) => t + Math.max(0, n - 4), 0);

/** Points used when opening or bidding your own suit: HCP + length points. */
export const totalPoints = (hand: readonly CardId[]): number => hcp(hand) + lengthPoints(hand);

/**
 * Points when supporting partner's suit (or with an agreed trump suit): HCP plus
 * shortness in the other suits. With 4+ trumps: void 5, singleton 3, doubleton 1.
 * With 3 trumps: void 3, singleton 2, doubleton 1.
 */
export function supportPoints(hand: readonly CardId[], trump: Suit): number {
  const tl = suitLength(hand, trump);
  let pts = hcp(hand);
  for (const s of SUITS) {
    if (s === trump) continue;
    const n = suitLength(hand, s);
    if (n === 0) pts += tl >= 4 ? 5 : 3;
    else if (n === 1) pts += tl >= 4 ? 3 : 2;
    else if (n === 2) pts += 1;
  }
  return pts;
}

/** A, Kx, Qxx or Jxxx is a stopper. */
export function hasStopper(hand: readonly CardId[], s: Suit): boolean {
  const c = cardsInSuit(hand, s).map(rankOf);
  const n = c.length;
  return c.includes(14) || (c.includes(13) && n >= 2) || (c.includes(12) && n >= 3) || (c.includes(11) && n >= 4);
}

/** Number of the top five honours (A K Q J 10) held in a suit. */
export const honourCount = (hand: readonly CardId[], s: Suit): number =>
  cardsInSuit(hand, s).filter((c) => rankOf(c) >= 10).length;

/** Top three honours (A K Q). */
export const topHonours = (hand: readonly CardId[], s: Suit): number =>
  cardsInSuit(hand, s).filter((c) => rankOf(c) >= 12).length;

/** A "good" suit: at least two of the top three honours, or three of the top five. */
export const goodSuit = (hand: readonly CardId[], s: Suit): boolean =>
  topHonours(hand, s) >= 2 || honourCount(hand, s) >= 3;

export const aces = (hand: readonly CardId[]): number => hand.filter((c) => rankOf(c) === 14).length;
export const kings = (hand: readonly CardId[]): number => hand.filter((c) => rankOf(c) === 13).length;

export { isBalanced };

/** Longest suit; ties go to the higher-ranking suit. */
export function longestSuit(hand: readonly CardId[], among: readonly Suit[] = SUITS): Suit {
  const l = suitLengths(hand);
  return [...among].sort((a, b) => l[b] - l[a] || b - a)[0];
}
