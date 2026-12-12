import { CardId, Seat, Strain, NT, rankOf, suitOf, nextSeat } from './cards';

export interface TrickCard {
  seat: Seat;
  card: CardId;
}

export interface Trick {
  leader: Seat;
  cards: TrickCard[];
  /** Set once all four cards are played. */
  winner?: Seat;
}

/** Does card a beat card b, given the suit led and the trump strain? */
export function beats(a: CardId, b: CardId, trump: Strain): boolean {
  if (suitOf(a) === suitOf(b)) return rankOf(a) > rankOf(b);
  return trump !== NT && suitOf(a) === trump;
}

/** The card currently winning a (possibly unfinished) trick. */
export function winningCard(cards: readonly TrickCard[], trump: Strain): TrickCard {
  let w = cards[0];
  for (const tc of cards.slice(1)) if (beats(tc.card, w.card, trump)) w = tc;
  return w;
}

export function trickWinner(cards: readonly TrickCard[], trump: Strain): Seat {
  if (cards.length !== 4) throw new Error('A trick has four cards');
  return winningCard(cards, trump).seat;
}

/** Cards that may legally be played from a hand: must follow suit if able. */
export function legalCards(hand: readonly CardId[], trickSoFar: readonly TrickCard[]): CardId[] {
  if (trickSoFar.length === 0) return [...hand];
  const led = suitOf(trickSoFar[0].card);
  const follow = hand.filter((c) => suitOf(c) === led);
  return follow.length ? follow : [...hand];
}

export function isLegalCard(hand: readonly CardId[], trickSoFar: readonly TrickCard[], card: CardId): boolean {
  return hand.includes(card) && legalCards(hand, trickSoFar).includes(card);
}

export const seatToPlay = (trick: Trick): Seat => nextSeat(trick.leader, trick.cards.length);
