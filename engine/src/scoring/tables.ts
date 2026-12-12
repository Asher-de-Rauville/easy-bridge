import { CardId, NT, Seat, Side, Strain, rankOf, sideOf, suitOf } from '../cards';

/** Standard IMP scale: the lower bound of each IMP step from 1 to 24. */
export const IMP_TABLE = [20, 50, 90, 130, 170, 220, 270, 320, 370, 430, 500, 600, 750, 900, 1100, 1300, 1500, 1750, 2000, 2250, 2500, 3000, 3500, 4000] as const;

/** Convert a points difference into IMPs (keeps the sign). */
export function toImps(diff: number): number {
  const a = Math.abs(diff);
  let i = 0;
  while (i < IMP_TABLE.length && a >= IMP_TABLE[i]) i++;
  return diff < 0 ? -i : i;
}

/**
 * Standard duplicate board cycle (repeats every 16 boards).
 * Dealer: board 1 North, 2 East, 3 South, 4 West, …
 * Vulnerability [NS, EW].
 */
const DUP_VUL: [boolean, boolean][] = [
  [false, false], [true, false], [false, true], [true, true],
  [true, false], [false, true], [true, true], [false, false],
  [false, true], [true, true], [false, false], [true, false],
  [true, true], [false, false], [true, false], [false, true],
];

export function boardDealer(board: number): Seat {
  return ((board - 1) % 4) as Seat;
}

export function boardVulnerability(board: number): [boolean, boolean] {
  return [...DUP_VUL[(board - 1) % 16]] as [boolean, boolean];
}

/**
 * Chicago: deal 1 nobody vulnerable, deals 2 and 3 the dealer's side vulnerable, deal 4 both.
 * `dealInRound` is 1–4.
 */
export function chicagoVulnerability(dealInRound: number, dealer: Seat): [boolean, boolean] {
  if (dealInRound === 1) return [false, false];
  if (dealInRound === 4) return [true, true];
  const v: [boolean, boolean] = [false, false];
  v[sideOf(dealer)] = true;
  return v;
}

export interface HonoursClaim {
  seat: Seat;
  side: Side;
  points: 100 | 150;
  kind: 'four-trump-honours' | 'five-trump-honours' | 'four-aces';
}

/**
 * Rubber bridge honours, from the hands as dealt. Any player may hold them,
 * defenders included: 4 of the 5 trump honours (A K Q J 10) = 100, all 5 = 150,
 * all four aces in a no-trump contract = 150.
 */
export function honours(strain: Strain, original: readonly (readonly CardId[])[]): HonoursClaim | null {
  for (let seat = 0 as Seat; seat < 4; seat = (seat + 1) as Seat) {
    const h = original[seat];
    if (strain === NT) {
      if (h.filter((c) => rankOf(c) === 14).length === 4) return { seat, side: sideOf(seat), points: 150, kind: 'four-aces' };
    } else {
      const n = h.filter((c) => suitOf(c) === strain && rankOf(c) >= 10).length;
      if (n === 5) return { seat, side: sideOf(seat), points: 150, kind: 'five-trump-honours' };
      if (n === 4) return { seat, side: sideOf(seat), points: 100, kind: 'four-trump-honours' };
    }
  }
  return null;
}
