import { CardId, Seat, fullDeck, hcp, nextSeat } from './cards';
import { createRng } from './rng';

export type Hands = [CardId[], CardId[], CardId[], CardId[]];

export interface DealOptions {
  /**
   * Practice option "Give my team the stronger cards": if this side's two hands
   * hold fewer high-card points than the other side's, the hands are turned one
   * seat round so this side gets the stronger pair. 0 = North–South, 1 = East–West.
   */
  strongerFor?: 0 | 1;
}

/**
 * Shuffle with the seed and deal one card at a time, clockwise, starting with
 * the player on the dealer's left, until everyone has 13.
 */
export function dealHands(seed: string, dealer: Seat, options: DealOptions = {}): Hands {
  const deck = createRng('deal:' + seed).shuffle(fullDeck());
  const hands: Hands = [[], [], [], []];
  let seat = nextSeat(dealer);
  for (const card of deck) {
    hands[seat].push(card);
    seat = nextSeat(seat);
  }
  if (options.strongerFor !== undefined) {
    const side = options.strongerFor;
    const pts = (s: number) => hcp(hands[s]) + hcp(hands[s + 2]);
    if (pts(side) < pts(1 - side)) {
      // Rotate every hand one seat clockwise: the other side's cards come to this side.
      return [hands[3], hands[0], hands[1], hands[2]];
    }
  }
  return hands;
}

/** Random seed for a new deal. Uses crypto randomness when available. */
export function newSeed(): string {
  const g = globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } };
  const a = new Uint32Array(4);
  if (g.crypto?.getRandomValues) g.crypto.getRandomValues(a);
  else for (let i = 0; i < 4; i++) a[i] = Math.floor(Math.random() * 2 ** 32);
  return Array.from(a, (n) => n.toString(36)).join('');
}
