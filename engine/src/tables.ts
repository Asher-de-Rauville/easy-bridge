/**
 * The game at an online table, as the server keeps it: pure functions over a plain
 * object, so the same code runs in the server function and in tests.
 *
 * Seats here are the real ones (North 0 … West 3). `viewTable` turns everything
 * round for each player.
 */
import { Seat, SEATS, sideOf } from './cards';
import { Hands, dealHands } from './deal';
import { HandAction, HandConfig, HandState, applyAction, newHand, replayHand, seatToAct } from './hand';
import { HandResult, MatchState, OtherTableResult, newMatch, nextHandConfig, recordHand } from './scoring/match';
import { XpAward, xpForHand } from './xp';
import { computerAction, hint } from './ai/index';
import { soloOtherTable } from './solo';
import {
  HandView, OnlineOptions, Present, mayAct, personToAct, seatsForPeople, turnAction, turnFor, turnMatch, turnResult, turnSeat, viewHand,
} from './online';

export interface TableDeal {
  config: HandConfig;
  board?: number;
  chicagoDeal?: number;
  hands: Hands;
}

export interface TableGame {
  /** The match before the hand on the table (a scored hand moves it on only when the next is dealt). */
  match: MatchState;
  /** Number of the hand on the table, counting redeals: changes whenever cards are dealt. */
  handNo: number;
  deal: TableDeal;
  /** Seed for the computers' choices in this hand. */
  aiSeed: string;
  actions: HandAction[];
  /** The last scored hand, kept until the next one is dealt. */
  last: { handNo: number; result: HandResult; match: MatchState; xp: Record<string, XpAward> } | null;
  /** Set when the last deal was thrown in (all passed, or 20–20 in Minibridge). */
  redealt: null | 'passed-out' | 'minibridge-tie';
}

/** A person in a seat (user id), or null for the computer. */
export type People = readonly [string | null, string | null, string | null, string | null];

export class TableError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

function dealFor(match: MatchState, seed: string): TableDeal {
  const { board, chicagoDeal, ...config } = nextHandConfig(match);
  return { config, board, chicagoDeal, hands: dealHands('deal:' + seed, config.dealer) };
}

/** The first hand of a new game. `seed` must come from a secure random source. */
export function startTableGame(o: OnlineOptions, seed: string): TableGame {
  const match = newMatch({ type: o.type, honeymoonScoring: o.honeymoonScoring, firstDealer: 2 });
  return { match, handNo: 1, deal: dealFor(match, seed), aiSeed: 'ai:' + seed, actions: [], last: null, redealt: null };
}

export const tableHand = (g: TableGame): HandState => replayHand(g.deal.config, g.deal.hands, g.actions);

export interface Award {
  userId: string;
  xp: XpAward;
}

export interface StepResult {
  game: TableGame;
  /** XP to give out when this step finished a hand. */
  awards: Award[];
}

/** After a move: score the hand if it just ended, or deal again if it was thrown in. */
function settle(g: TableGame, s: HandState, people: People, o: OnlineOptions, nextSeed: () => string): StepResult {
  if (s.phase !== 'done') return { game: g, awards: [] };
  const other: OtherTableResult | undefined = g.match.scoring === 'duplicate' ? soloOtherTable(g.deal, g.aiSeed, o.difficulty) : undefined;
  const { match, result } = recordHand(g.match, s, other);
  if (!result) {
    const seed = nextSeed();
    return {
      game: { ...g, match, handNo: g.handNo + 1, deal: dealFor(match, seed), aiSeed: 'ai:' + seed, actions: [], redealt: s.noPlay },
      awards: [],
    };
  }
  const xp: Record<string, XpAward> = {};
  const awards: Award[] = [];
  SEATS.forEach((seat) => {
    const id = people[seat];
    if (!id) return;
    const award = xpForHand(result, sideOf(seat));
    xp[id] = award;
    awards.push({ userId: id, xp: award });
  });
  return { game: { ...g, last: { handNo: g.handNo, result, match, xp } }, awards };
}

/** A person's call or card. Throws TableError if it is not theirs to make or breaks the rules. */
export function personMove(
  g: TableGame, seat: Seat, action: HandAction, present: Present, people: People, o: OnlineOptions, nextSeed: () => string,
): StepResult {
  const s = tableHand(g);
  if (s.phase === 'done') throw new TableError('hand-over');
  if (!mayAct(s, seat, present, action)) throw new TableError('not-your-turn');
  let after: HandState;
  try {
    after = applyAction(s, action);
  } catch {
    throw new TableError('illegal');
  }
  return settle({ ...g, actions: [...g.actions, action], redealt: null }, after, people, o, nextSeed);
}

/** One move by the computer, if a computer is to act now; otherwise null. */
export function computerMove(g: TableGame, present: Present, people: People, o: OnlineOptions, nextSeed: () => string): StepResult | null {
  const s = tableHand(g);
  if (s.phase === 'done' || personToAct(s, present) !== null) return null;
  const action = computerAction(s, { difficulty: o.difficulty, seed: g.aiSeed }).action;
  return settle({ ...g, actions: [...g.actions, action], redealt: null }, applyAction(s, action), people, o, nextSeed);
}

/** Deal the next hand once the last one has been scored. */
export function nextTableHand(g: TableGame, seed: string): TableGame {
  if (!g.last || g.last.handNo !== g.handNo) throw new TableError('hand-not-over');
  const match = g.last.match;
  return { ...g, match, handNo: g.handNo + 1, deal: dealFor(match, seed), aiSeed: 'ai:' + seed, actions: [], redealt: null };
}

/** A hint for the person who must act now (in real seats), or null if it is not their turn. */
export function tableHint(g: TableGame, seat: Seat, present: Present) {
  const s = tableHand(g);
  if (s.phase === 'done' || personToAct(s, present) !== seat) return null;
  return hint(s, 'hint:' + g.aiSeed);
}

// ---------------------------------------------------------------------------------------------
// What each player is sent
// ---------------------------------------------------------------------------------------------

export interface TableSeat {
  /** Real seat (use it when asking to move seats). */
  seat: Seat;
  /** Where it is drawn for this player: 2 is the bottom of the screen. */
  pos: Seat;
  name: string | null;
  playerId: string | null;
  you: boolean;
  /** The person who opened the table (and may start the game). */
  host: boolean;
  /** A person sits here but has not been seen for a while: the computer plays for them. */
  away: boolean;
  /** People may sit here (Bridge for two keeps East and West for the computer). */
  open: boolean;
}

export interface TableMeta {
  id: string;
  code: string;
  status: 'lobby' | 'playing' | 'closed';
  hostId: string | null;
  options: OnlineOptions;
  version: number;
}

export interface SeatRow {
  seat: Seat;
  userId: string | null;
  name: string | null;
  playerId: string | null;
  present: boolean;
}

export interface TableView {
  table: { id: string; code: string; status: TableMeta['status']; host: boolean; options: OnlineOptions; version: number };
  seats: TableSeat[];
  /** Your real seat, or null if you are not seated. */
  seat: Seat | null;
  game: null | {
    handNo: number;
    board?: number;
    chicagoDeal?: number;
    /** The match before this hand, turned for you. */
    match: MatchState;
    view: HandView;
    last: null | { handNo: number; result: HandResult; match: MatchState; xp: XpAward | null };
    redealt: TableGame['redealt'];
  };
}

export const presentOf = (rows: readonly SeatRow[]): Present => {
  const p: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  for (const r of rows) if (r.userId && r.present) p[r.seat] = true;
  return p;
};

export const peopleOf = (rows: readonly SeatRow[]): People => {
  const p: [string | null, string | null, string | null, string | null] = [null, null, null, null];
  for (const r of rows) p[r.seat] = r.userId;
  return p;
};

export function viewTable(meta: TableMeta, rows: readonly SeatRow[], game: TableGame | null, userId: string): TableView {
  const mine = rows.find((r) => r.userId === userId)?.seat ?? null;
  const viewer: Seat = mine ?? 2;
  const r = turnFor(viewer);
  const open = seatsForPeople(meta.options.type);
  const seats: TableSeat[] = SEATS.map((seat) => {
    const row = rows.find((x) => x.seat === seat);
    return {
      seat, pos: turnSeat(seat, r),
      name: row?.userId ? row.name : null,
      playerId: row?.userId ? row.playerId : null,
      you: !!row?.userId && row.userId === userId,
      host: !!row?.userId && row.userId === meta.hostId,
      away: !!row?.userId && !row.present && meta.status === 'playing',
      open: open.includes(seat),
    };
  });
  let gameView: TableView['game'] = null;
  if (game && meta.status !== 'lobby') {
    const present = presentOf(rows);
    const s = tableHand(game);
    gameView = {
      handNo: game.handNo,
      board: game.deal.board,
      chicagoDeal: game.deal.chicagoDeal,
      match: turnMatch(game.match, r),
      view: viewHand(s, viewer, present),
      last: game.last
        ? { handNo: game.last.handNo, result: turnResult(game.last.result, r), match: turnMatch(game.last.match, r), xp: game.last.xp[userId] ?? null }
        : null,
      redealt: game.redealt,
    };
  }
  return {
    table: { id: meta.id, code: meta.code, status: meta.status, host: meta.hostId === userId, options: meta.options, version: meta.version },
    seats, seat: mine, game: gameView,
  };
}

/** Turn an action a player sent (in their turned seats) back into real seats. */
export const actionFromViewer = (a: HandAction, viewer: Seat): HandAction => turnAction(a, (4 - turnFor(viewer)) % 4);

/** Check the shape of an action that came from outside. */
export function parseAction(raw: unknown): HandAction {
  const a = (raw ?? {}) as Record<string, unknown>;
  const seat = a.seat;
  if (!(seat === 0 || seat === 1 || seat === 2 || seat === 3)) throw new TableError('bad-action');
  if (a.type === 'card' && Number.isInteger(a.card) && (a.card as number) >= 0 && (a.card as number) < 52) return { type: 'card', seat, card: a.card as number };
  if (a.type === 'choose' && Number.isInteger(a.strain) && (a.strain as number) >= 0 && (a.strain as number) <= 4 && typeof a.game === 'boolean') {
    return { type: 'choose', seat, strain: a.strain as 0 | 1 | 2 | 3 | 4, game: a.game };
  }
  if (a.type === 'call') {
    const c = (a.call ?? {}) as Record<string, unknown>;
    if (c.type === 'pass' || c.type === 'double' || c.type === 'redouble') return { type: 'call', seat, call: { type: c.type } };
    if (c.type === 'bid' && Number.isInteger(c.level) && (c.level as number) >= 1 && (c.level as number) <= 7 && Number.isInteger(c.strain) && (c.strain as number) >= 0 && (c.strain as number) <= 4) {
      return { type: 'call', seat, call: { type: 'bid', level: c.level as number, strain: c.strain as 0 | 1 | 2 | 3 | 4 } };
    }
  }
  throw new TableError('bad-action');
}

export { seatToAct };
