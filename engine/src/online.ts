/**
 * Online tables: up to four people, with the computer in every empty seat.
 *
 * The server keeps the real game with fixed seats (North, East, South, West).
 * Each player gets a *view* of it, turned round so that they sit South at the
 * bottom of the screen and their side is always North–South. The view holds only
 * the cards that player may see; every other hand is a row of face-down cards.
 */
import { CardId, Seat, SEATS, Side, hcp, partnerOf, sideOf } from './cards';
import { Hands } from './deal';
import { HandAction, HandConfig, HandState, controllerOf, dummyOf, isDummyVisible, seatToAct } from './hand';
import { GameType, HandResult, MatchState, OtherTableResult, ScoringMethod } from './scoring/match';
import { Difficulty } from './ai/bidding';
import { Contract } from './auction';
import { Trick } from './play';

export interface OnlineOptions {
  type: GameType;
  /** How well the computers in the empty seats play. */
  difficulty: Difficulty;
  honeymoonScoring?: Exclude<ScoringMethod, 'mini'>;
}

const TYPES: GameType[] = ['easy', 'rubber', 'chicago', 'duplicate', 'mini', 'honeymoon'];
const LEVELS: Difficulty[] = ['beginner', 'normal', 'expert'];
const HONEYMOON: Exclude<ScoringMethod, 'mini'>[] = ['easy', 'rubber', 'chicago', 'duplicate'];

/** Check options that came from outside (the server's input). */
export function parseOnlineOptions(raw: unknown): OnlineOptions {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (!TYPES.includes(o.type as GameType)) throw new Error('bad-options');
  if (!LEVELS.includes(o.difficulty as Difficulty)) throw new Error('bad-options');
  const hs = o.honeymoonScoring;
  return {
    type: o.type as GameType,
    difficulty: o.difficulty as Difficulty,
    ...(o.type === 'honeymoon' ? { honeymoonScoring: HONEYMOON.includes(hs as never) ? (hs as OnlineOptions['honeymoonScoring']) : 'easy' } : {}),
  };
}

/**
 * Seats people may take, in the order new players fill them: the host sits South,
 * the first friend opposite as partner, then East and West. Bridge for two is for
 * two partners, so only North and South.
 */
export const seatsForPeople = (type: GameType): Seat[] => (type === 'honeymoon' ? [2, 0] : [2, 0, 1, 3]);

/** Letters for table codes: no I, O, L or similar look-alikes. */
export const TABLE_CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';

export function isTableCode(code: unknown): code is string {
  return typeof code === 'string' && code.length === 4 && [...code].every((c) => TABLE_CODE_LETTERS.includes(c));
}

/** Tidy what someone typed as a table code: capitals, no spaces. */
export const tidyTableCode = (raw: string): string => raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

// ---------------------------------------------------------------------------------------------
// Who plays for each seat
// ---------------------------------------------------------------------------------------------

/** For each seat, whether a person who is at the table right now sits there. */
export type Present = readonly [boolean, boolean, boolean, boolean];

/**
 * The seat whose player decides the current call or card, or null if the computer does
 * (or the hand is over).
 *
 * Declarer plays dummy's cards. When the computer is declarer and its partner is a person,
 * that person plays both hands of their side, as in a game against the computer.
 */
export function personToAct(s: HandState, present: Present): Seat | null {
  const seat = seatToAct(s);
  if (seat === null) return null;
  return personFor(s, seat, present);
}

/** The person (if any) who decides for `seat` at this point of the hand. */
export function personFor(s: HandState, seat: Seat, present: Present): Seat | null {
  const c = controllerOf(s, seat);
  if (present[c]) return c;
  if ((s.phase === 'play' || s.phase === 'done') && s.contract && c === s.contract.declarer && present[partnerOf(c)]) return partnerOf(c);
  return null;
}

/** Seats whose cards `viewer` plays during the card play, given who is at the table. */
export function seatsPlayedBy(s: HandState, viewer: Seat, present: Present): Seat[] {
  if (s.phase === 'auction' || s.phase === 'choose' || !s.contract) return [viewer];
  return SEATS.filter((seat) => personFor(s, seat, present) === viewer);
}

/**
 * Hands `viewer` may see: their own, dummy once it is face up, hands they play for,
 * and everything once the hand is over.
 */
export function seatsSeenBy(s: HandState, viewer: Seat, present: Present): Seat[] {
  if (s.phase === 'done') return [...SEATS];
  const seen = new Set<Seat>([viewer]);
  const d = dummyOf(s);
  if (d !== null && isDummyVisible(s)) seen.add(d);
  if (s.phase === 'play') for (const seat of seatsPlayedBy(s, viewer, present)) seen.add(seat);
  return SEATS.filter((x) => seen.has(x));
}

/** A face-down card in a view. */
export const HIDDEN_CARD = -1 as CardId;

// ---------------------------------------------------------------------------------------------
// Turning the table round
// ---------------------------------------------------------------------------------------------

/** How far to turn the table so that `seat` sits South. */
export const turnFor = (seat: Seat): number => (2 - seat + 4) % 4;
export const turnSeat = (seat: Seat, r: number): Seat => ((seat + r) % 4) as Seat;
const swaps = (r: number) => r % 2 === 1;
const turnSide = (side: Side, r: number): Side => (swaps(r) ? ((1 - side) as Side) : side);
const turnPair = <T>(p: readonly [T, T], r: number): [T, T] => (swaps(r) ? [p[1], p[0]] : [p[0], p[1]]);
const turnHands = <T>(h: readonly [T, T, T, T], r: number): [T, T, T, T] => {
  const out = [] as unknown as [T, T, T, T];
  for (const seat of SEATS) out[turnSeat(seat, r)] = h[seat];
  return out;
};
const turnContract = (c: Contract | null, r: number): Contract | null => (c ? { ...c, declarer: turnSeat(c.declarer, r) } : null);
const turnTrick = (t: Trick, r: number): Trick => ({
  leader: turnSeat(t.leader, r),
  cards: t.cards.map((c) => ({ seat: turnSeat(c.seat, r), card: c.card })),
  ...(t.winner !== undefined ? { winner: turnSeat(t.winner, r) } : {}),
});

export const turnConfig = (c: HandConfig, r: number): HandConfig => ({ ...c, dealer: turnSeat(c.dealer, r), vulnerable: turnPair(c.vulnerable, r) });

export const turnAction = (a: HandAction, r: number): HandAction => ({ ...a, seat: turnSeat(a.seat, r) });

export function turnHand(s: HandState, r: number): HandState {
  return {
    config: turnConfig(s.config, r),
    original: turnHands(s.original, r).map((h) => [...h]) as Hands,
    hands: turnHands(s.hands, r).map((h) => [...h]) as Hands,
    auction: s.auction.map((e) => ({ seat: turnSeat(e.seat, r), call: e.call })),
    phase: s.phase,
    contract: turnContract(s.contract, r),
    tricks: s.tricks.map((t) => turnTrick(t, r)),
    trick: s.trick ? turnTrick(s.trick, r) : null,
    tricksWon: turnPair(s.tricksWon, r),
    noPlay: s.noPlay,
    actions: s.actions.map((a) => turnAction(a, r)),
  };
}

const turnOther = (o: OtherTableResult, r: number): OtherTableResult => ({
  contract: turnContract(o.contract, r), tricks: o.tricks, nsScore: swaps(r) ? -o.nsScore : o.nsScore,
});

export function turnResult(h: HandResult, r: number): HandResult {
  const flip = (n: number) => (swaps(r) ? -n : n);
  return {
    ...h,
    dealer: turnSeat(h.dealer, r),
    vulnerable: turnPair(h.vulnerable, r),
    contract: turnContract(h.contract, r),
    entries: h.entries.map((e) => ({ ...e, side: turnSide(e.side, r) })),
    handPoints: turnPair(h.handPoints, r),
    nsScore: flip(h.nsScore),
    ...(h.otherTable ? { otherTable: turnOther(h.otherTable, r) } : {}),
    ...(h.imps !== undefined ? { imps: flip(h.imps) } : {}),
    winner: h.winner === null ? null : turnSide(h.winner, r),
    ...(h.completed ? { completed: { ...h.completed, totals: turnPair(h.completed.totals, r) } } : {}),
  };
}

export function turnMatch(m: MatchState, r: number): MatchState {
  return {
    ...m,
    config: { ...m.config, ...(m.config.firstDealer !== undefined ? { firstDealer: turnSeat(m.config.firstDealer, r) } : {}) },
    dealer: turnSeat(m.dealer, r),
    rubber: { ...m.rubber, games: turnPair(m.rubber.games, r), below: turnPair(m.rubber.below, r), totals: turnPair(m.rubber.totals, r) },
    chicago: { ...m.chicago, below: turnPair(m.chicago.below, r), totals: turnPair(m.chicago.totals, r) },
    totals: turnPair(m.totals, r),
    imps: turnPair(m.imps, r),
    history: m.history.map((h) => turnResult(h, r)),
  };
}

// ---------------------------------------------------------------------------------------------
// A player's view
// ---------------------------------------------------------------------------------------------

export interface HandView {
  /** The hand, turned so the viewer is South, with unseen cards face down. */
  hand: HandState;
  /** High-card points of each hand (Minibridge shows everyone's). Others: only seen hands. */
  points: (number | null)[];
  /** The seat (turned) whose call or card the viewer must make now, or null. */
  turn: Seat | null;
  /** Seats (turned) whose cards the viewer can see. */
  seen: Seat[];
  /** Seats (turned) the viewer plays from in this hand. */
  plays: Seat[];
  /** Who decides now: the viewer, another person, the computer, or nobody (hand over). */
  waitingFor: 'you' | 'person' | 'computer' | null;
}

/** What `viewer` may see of the hand, turned so they sit South. */
export function viewHand(s: HandState, viewer: Seat, present: Present): HandView {
  const seen = seatsSeenBy(s, viewer, present);
  const r = turnFor(viewer);
  const hidden = (cards: CardId[], seat: Seat) => (seen.includes(seat) ? [...cards] : cards.map(() => HIDDEN_CARD));
  const masked: HandState = {
    ...s,
    original: s.original.map((h, seat) => (seen.includes(seat as Seat) ? [...h] : [])) as Hands,
    hands: s.hands.map((h, seat) => hidden(h, seat as Seat)) as Hands,
  };
  const who = personToAct(s, present);
  const atTurn = seatToAct(s);
  const pts = SEATS.map((seat) => (s.config.minibridge || seen.includes(seat) ? hcp(s.original[seat]) : null));
  return {
    hand: turnHand(masked, r),
    points: turnHands(pts as [number | null, number | null, number | null, number | null], r),
    turn: who === viewer && atTurn !== null ? turnSeat(atTurn, r) : null,
    seen: seen.map((x) => turnSeat(x, r)),
    plays: seatsPlayedBy(s, viewer, present).map((x) => turnSeat(x, r)),
    waitingFor: atTurn === null ? null : who === viewer ? 'you' : who !== null ? 'person' : 'computer',
  };
}

/** Is this action one that the person in `seat` may make right now? */
export function mayAct(s: HandState, seat: Seat, present: Present, action: HandAction): boolean {
  return personToAct(s, present) === seat && action.seat === seatToAct(s);
}

/** Which side a seat is on after turning (for "your team"). */
export const sideAfterTurn = (seat: Seat, viewer: Seat): Side => sideOf(turnSeat(seat, turnFor(viewer)));
