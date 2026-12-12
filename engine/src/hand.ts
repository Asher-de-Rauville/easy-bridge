import { CardId, Seat, Side, Strain, NT, hcp, isMajor, nextSeat, partnerOf, sideOf, SEATS } from './cards';
import { AuctionEntry, Call, CallError, Contract, checkCall, finalContract, isAuctionComplete, legalCalls, seatToCall } from './auction';
import { Trick, legalCards, trickWinner } from './play';
import { Hands } from './deal';

/** Rules settings for one hand. */
export interface HandConfig {
  dealer: Seat;
  /** Vulnerability by side: [North–South, East–West]. */
  vulnerable: [boolean, boolean];
  /** False in Easy bridge and Minibridge. */
  allowDoubles: boolean;
  /** Minibridge: no auction; the stronger side's stronger hand chooses the contract. */
  minibridge: boolean;
}

export type HandAction =
  | { type: 'call'; seat: Seat; call: Call }
  | { type: 'card'; seat: Seat; card: CardId }
  | { type: 'choose'; seat: Seat; strain: Strain; game: boolean };

export type Phase = 'auction' | 'choose' | 'play' | 'done';

export interface HandState {
  config: HandConfig;
  /** The four hands as dealt (never changes). */
  original: Hands;
  /** Cards still held. */
  hands: Hands;
  auction: AuctionEntry[];
  phase: Phase;
  contract: Contract | null;
  /** Completed tricks. */
  tricks: Trick[];
  /** Trick in progress (null before play and after the last trick). */
  trick: Trick | null;
  /** Tricks won by side: [North–South, East–West]. */
  tricksWon: [number, number];
  /** Set when the hand ends with no play: four passes, or a 20–20 Minibridge deal. */
  noPlay: null | 'passed-out' | 'minibridge-tie';
  /** Every action so far, in order (used for undo, replays and server checks). */
  actions: HandAction[];
}

export class IllegalAction extends Error {
  constructor(public code: CallError | 'not-your-turn' | 'wrong-phase' | 'not-in-hand' | 'must-follow-suit' | 'bad-choice', message?: string) {
    super(message ?? code);
    this.name = 'IllegalAction';
  }
}

export function newHand(config: HandConfig, hands: Hands): HandState {
  const state: HandState = {
    config: { ...config, vulnerable: [...config.vulnerable] as [boolean, boolean] },
    original: hands.map((h) => [...h]) as Hands,
    hands: hands.map((h) => [...h]) as Hands,
    auction: [],
    phase: 'auction',
    contract: null,
    tricks: [],
    trick: null,
    tricksWon: [0, 0],
    noPlay: null,
    actions: [],
  };
  if (config.minibridge) startMinibridge(state);
  return state;
}

/** Minibridge: work out which hand declares (or a redeal at 20–20). */
function startMinibridge(s: HandState): void {
  const pts = s.hands.map(hcp);
  const ns = pts[0] + pts[2];
  const ew = pts[1] + pts[3];
  if (ns === ew) {
    s.phase = 'done';
    s.noPlay = 'minibridge-tie';
    return;
  }
  const side: Side = ns > ew ? 0 : 1;
  const a = side as Seat;
  const b = (side + 2) as Seat;
  // Stronger hand declares; if equal, the one who would speak first after the dealer.
  let declarer: Seat;
  if (pts[a] !== pts[b]) declarer = pts[a] > pts[b] ? a : b;
  else declarer = [1, 2, 3, 4].map((n) => nextSeat(s.config.dealer, n)).find((x) => x === a || x === b)!;
  s.contract = { level: 0, strain: NT, declarer, doubled: 0 };
  s.phase = 'choose';
}

export const dummyOf = (s: HandState): Seat | null => (s.contract ? partnerOf(s.contract.declarer) : null);
export const trumpOf = (s: HandState): Strain | null => (s.contract && s.phase !== 'choose' ? s.contract.strain : null);
export const tricksPlayed = (s: HandState): number => s.tricks.length;

/** Whose cards (or call) are next — null when the hand is over. */
export function seatToAct(s: HandState): Seat | null {
  switch (s.phase) {
    case 'auction': return seatToCall(s.config.dealer, s.auction);
    case 'choose': return s.contract!.declarer;
    case 'play': return nextSeat(s.trick!.leader, s.trick!.cards.length);
    case 'done': return null;
  }
}

/** The seat that makes the decision for a seat: declarer plays dummy's cards. */
export function controllerOf(s: HandState, seat: Seat): Seat {
  if (s.contract && (s.phase === 'play' || s.phase === 'done') && seat === dummyOf(s)) return s.contract.declarer;
  return seat;
}

/** Who must decide now (the seat to act, or declarer when dummy is to play). */
export function deciderNow(s: HandState): Seat | null {
  const seat = seatToAct(s);
  return seat === null ? null : controllerOf(s, seat);
}

/** Dummy is face up once the opening lead has been made (Minibridge: from the start). */
export function isDummyVisible(s: HandState): boolean {
  if (!s.contract) return false;
  if (s.config.minibridge) return true;
  return s.tricks.length > 0 || (s.trick !== null && s.trick.cards.length > 0);
}

/** Which hands a player sitting in `viewer` may see. */
export function visibleSeats(s: HandState, viewer: Seat, openHands = false): Seat[] {
  if (openHands || s.phase === 'done') return [...SEATS];
  const out: Seat[] = [viewer];
  const d = dummyOf(s);
  if (d !== null && d !== viewer && isDummyVisible(s)) out.push(d);
  return out;
}

export function legalCallsNow(s: HandState): Call[] {
  return s.phase === 'auction' ? legalCalls(s.config.dealer, s.auction, s.config.allowDoubles) : [];
}

export function legalCardsNow(s: HandState): CardId[] {
  if (s.phase !== 'play') return [];
  const seat = seatToAct(s)!;
  return legalCards(s.hands[seat], s.trick!.cards);
}

/** Apply one action, returning a new state. Throws IllegalAction if it breaks the rules. */
export function applyAction(prev: HandState, action: HandAction): HandState {
  const s = cloneHand(prev);
  switch (action.type) {
    case 'call': {
      if (s.phase !== 'auction') throw new IllegalAction('wrong-phase');
      const err = checkCall(s.config.dealer, s.auction, action.seat, action.call, s.config.allowDoubles);
      if (err) throw new IllegalAction(err);
      s.auction.push({ seat: action.seat, call: action.call });
      if (isAuctionComplete(s.auction)) {
        const c = finalContract(s.auction);
        if (!c) {
          s.phase = 'done';
          s.noPlay = 'passed-out';
        } else {
          s.contract = c;
          s.phase = 'play';
          s.trick = { leader: nextSeat(c.declarer), cards: [] };
        }
      }
      break;
    }
    case 'choose': {
      if (s.phase !== 'choose') throw new IllegalAction('wrong-phase');
      if (action.seat !== s.contract!.declarer) throw new IllegalAction('not-your-turn');
      if (![0, 1, 2, 3, 4].includes(action.strain)) throw new IllegalAction('bad-choice');
      const c = s.contract!;
      c.strain = action.strain;
      c.level = action.game ? gameLevel(action.strain) : 1;
      s.phase = 'play';
      s.trick = { leader: nextSeat(c.declarer), cards: [] };
      break;
    }
    case 'card': {
      if (s.phase !== 'play') throw new IllegalAction('wrong-phase');
      const seat = seatToAct(s)!;
      if (action.seat !== seat) throw new IllegalAction('not-your-turn');
      const hand = s.hands[seat];
      if (!hand.includes(action.card)) throw new IllegalAction('not-in-hand');
      if (!legalCards(hand, s.trick!.cards).includes(action.card)) throw new IllegalAction('must-follow-suit');
      s.hands[seat] = hand.filter((c) => c !== action.card);
      s.trick!.cards.push({ seat, card: action.card });
      if (s.trick!.cards.length === 4) {
        const winner = trickWinner(s.trick!.cards, s.contract!.strain);
        s.trick!.winner = winner;
        s.tricks.push(s.trick!);
        s.tricksWon[sideOf(winner)]++;
        if (s.tricks.length === 13) {
          s.trick = null;
          s.phase = 'done';
        } else {
          s.trick = { leader: winner, cards: [] };
        }
      }
      break;
    }
  }
  s.actions.push(action);
  return s;
}

/** Lowest contract that scores a game in a strain: 3NT, 4♥/4♠, 5♣/5♦. */
export const gameLevel = (strain: Strain): number => (strain === NT ? 3 : isMajor(strain) ? 4 : 5);

/** Rebuild a hand from its deal and a list of actions (throws on any illegal action). */
export function replayHand(config: HandConfig, hands: Hands, actions: readonly HandAction[]): HandState {
  let s = newHand(config, hands);
  for (const a of actions) s = applyAction(s, a);
  return s;
}

export function cloneHand(s: HandState): HandState {
  return {
    config: { ...s.config, vulnerable: [...s.config.vulnerable] as [boolean, boolean] },
    original: s.original,
    hands: s.hands.map((h) => [...h]) as Hands,
    auction: [...s.auction],
    phase: s.phase,
    contract: s.contract ? { ...s.contract } : null,
    tricks: s.tricks.map((t) => ({ ...t, cards: [...t.cards] })),
    trick: s.trick ? { ...s.trick, cards: [...s.trick.cards] } : null,
    tricksWon: [...s.tricksWon] as [number, number],
    noPlay: s.noPlay,
    actions: [...s.actions],
  };
}

/** Tricks declarer's side has taken and still needs. */
export function declarerProgress(s: HandState): { won: number; needed: number } | null {
  if (!s.contract || s.contract.level === 0) return null;
  return { won: s.tricksWon[sideOf(s.contract.declarer)], needed: s.contract.level + 6 };
}

/** All cards already played (completed tricks and the current one). */
export function playedCards(s: HandState): CardId[] {
  const out: CardId[] = [];
  for (const t of s.tricks) for (const c of t.cards) out.push(c.card);
  if (s.trick) for (const c of s.trick.cards) out.push(c.card);
  return out;
}
