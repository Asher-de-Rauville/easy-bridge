/**
 * The `table` server function's logic, apart from the database: every request a
 * player makes about an online table. The function gives it a TableDb that talks to
 * Supabase; tests give it one that talks to a local database.
 */
import { Seat } from './cards';
import { XpAward } from './xp';
import { OnlineOptions, isTableCode, parseOnlineOptions, seatsForPeople, tidyTableCode, turnAction, turnFor } from './online';
import {
  SeatRow, TableError, TableGame, TableMeta, TableView, actionFromViewer, computerMove, nextTableHand, parseAction, peopleOf, personMove,
  presentOf, startTableGame, tableHint, viewTable, StepResult,
} from './tables';

/** A seat not heard from for this long is played by the computer. */
export const AWAY_AFTER_MS = 15_000;

export interface TableRecord {
  id: string;
  code: string;
  host: string | null;
  options: OnlineOptions;
  status: 'lobby' | 'playing' | 'closed';
  version: number;
}

export interface SeatRecord {
  seat: Seat;
  userId: string | null;
  /** ISO time the player was last seen, or null. */
  lastSeen: string | null;
  name: string | null;
  playerId: string | null;
}

export interface TableDb {
  findOpenTable(code: string): Promise<TableRecord | null>;
  getTable(id: string): Promise<TableRecord | null>;
  getSeats(id: string): Promise<SeatRecord[]>;
  /** Null if an open table already uses the code. */
  createTable(code: string, host: string, options: OnlineOptions): Promise<TableRecord | null>;
  /** The four seats, with the host in one of them. */
  createSeats(id: string, hostSeat: Seat, host: string): Promise<void>;
  /** Sit in a seat only if it is empty; false if someone got there first. */
  claimSeat(id: string, seat: Seat, userId: string): Promise<boolean>;
  freeSeat(id: string, seat: Seat): Promise<void>;
  seen(id: string, userId: string): Promise<void>;
  setHost(id: string, userId: string | null): Promise<void>;
  /** Bump the version (so players fetch again), optionally changing the status. */
  touch(id: string, status?: TableRecord['status']): Promise<void>;
  loadGame(id: string): Promise<{ game: TableGame; version: number } | null>;
  /** Save only if the stored version is still `version`; false otherwise. */
  saveGame(id: string, version: number, game: TableGame, status?: TableRecord['status']): Promise<boolean>;
  award(userId: string, xp: XpAward): Promise<void>;
  hasInvite(id: string, userId: string): Promise<boolean>;
  dropInvite(id: string, userId: string): Promise<void>;
}

export class ServiceError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const MESSAGES: Record<string, [number, string]> = {
  'no-table': [404, 'No open table has that code. Check the letters with your friend.'],
  'not-invited': [403, 'That invitation has expired. Ask your friend for the table code.'],
  'not-at-table': [403, 'You are not sitting at that table.'],
  'table-full': [409, 'That table is full.'],
  'table-closed': [409, 'That table has closed.'],
  'not-host': [403, 'Only the player who opened the table can start the game.'],
  'not-started': [409, 'The game has not started yet.'],
  'already-started': [409, 'The game has already started.'],
  'seat-taken': [409, 'Someone is already sitting there.'],
  'seat-closed': [409, 'That seat is for the computer in this game.'],
  'not-your-turn': [409, 'It’s not your turn.'],
  'illegal': [422, 'That move isn’t allowed.'],
  'bad-action': [400, 'That move could not be read.'],
  'bad-options': [400, 'Those game options could not be read.'],
  'bad-code': [400, 'A table code is 4 letters.'],
  'hand-over': [409, 'This hand is over.'],
  'hand-not-over': [409, 'This hand is not over yet.'],
  'bad-request': [400, 'That request could not be read.'],
};

export const problem = (code: string): ServiceError => {
  const [status, message] = MESSAGES[code] ?? [400, 'Something went wrong.'];
  return new ServiceError(status, code, message);
};

export interface ServiceContext {
  db: TableDb;
  userId: string;
  /** Current time in milliseconds. */
  now: number;
  /** A fresh secure random seed for dealing. */
  seed: () => string;
  /** A random table code (4 letters). */
  code: () => string;
}

const toRows = (seats: SeatRecord[], now: number): SeatRow[] =>
  seats.map((s) => ({
    seat: s.seat, userId: s.userId, name: s.name, playerId: s.playerId,
    present: !!s.userId && !!s.lastSeen && now - Date.parse(s.lastSeen) < AWAY_AFTER_MS,
  }));

const metaOf = (t: TableRecord): TableMeta => ({ id: t.id, code: t.code, status: t.status, hostId: t.host, options: t.options, version: t.version });

/** Handle one request. Returns what to send back: usually the player's view of the table. */
export async function tableService(ctx: ServiceContext, body: Record<string, unknown>): Promise<unknown> {
  const { db, userId } = ctx;
  const op = body.op;
  const tableId = typeof body.tableId === 'string' ? body.tableId : '';

  const view = async (id: string): Promise<TableView> => {
    const t = await db.getTable(id);
    if (!t) throw problem('no-table');
    const seats = await db.getSeats(id);
    const g = t.status === 'lobby' ? null : await db.loadGame(id);
    return viewTable(metaOf(t), toRows(seats, ctx.now), g?.game ?? null, userId);
  };

  /** The table and your seat at it; marks you as here. */
  const mine = async () => {
    if (!tableId) throw problem('bad-request');
    const t = await db.getTable(tableId);
    if (!t || t.status === 'closed') throw problem('table-closed');
    await db.seen(tableId, userId);
    const seats = await db.getSeats(tableId);
    const me = seats.find((s) => s.userId === userId);
    if (!me) throw problem('not-at-table');
    // You are here now, whatever the database said a moment ago.
    me.lastSeen = new Date(ctx.now).toISOString();
    return { t, seats, seat: me.seat };
  };

  /** Run a change to the game, retrying if someone else moved at the same moment. */
  const change = async (step: (g: TableGame, rows: SeatRow[], seat: Seat, t: TableRecord) => StepResult | null) => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { t, seats, seat } = await mine();
      if (t.status !== 'playing') throw problem('not-started');
      const stored = await db.loadGame(tableId);
      if (!stored) throw problem('not-started');
      const rows = toRows(seats, ctx.now);
      let r: StepResult | null;
      try {
        r = step(stored.game, rows, seat, t);
      } catch (e) {
        if (e instanceof TableError) throw problem(e.code);
        throw e;
      }
      if (!r) return view(tableId);
      if (await db.saveGame(tableId, stored.version, r.game)) {
        for (const a of r.awards) await db.award(a.userId, a.xp);
        return view(tableId);
      }
    }
    return view(tableId);
  };

  switch (op) {
    case 'create': {
      let options: OnlineOptions;
      try {
        options = parseOnlineOptions(body.options);
      } catch {
        throw problem('bad-options');
      }
      for (let i = 0; i < 20; i++) {
        const t = await db.createTable(ctx.code(), userId, options);
        if (!t) continue;
        await db.createSeats(t.id, 2, userId);
        return view(t.id);
      }
      throw new ServiceError(503, 'busy', 'Could not open a table just now. Please try again.');
    }

    case 'join': {
      let t: TableRecord | null = null;
      if (typeof body.code === 'string') {
        const code = tidyTableCode(body.code);
        if (!isTableCode(code)) throw problem('bad-code');
        t = await db.findOpenTable(code);
        if (!t) throw problem('no-table');
      } else if (tableId) {
        t = await db.getTable(tableId);
        if (!t || t.status === 'closed') throw problem('table-closed');
        const seats = await db.getSeats(t.id);
        if (!seats.some((s) => s.userId === userId) && !(await db.hasInvite(t.id, userId))) throw problem('not-invited');
      } else throw problem('bad-request');
      const seats = await db.getSeats(t.id);
      if (!seats.some((s) => s.userId === userId)) {
        let sat = false;
        for (const seat of seatsForPeople(t.options.type)) {
          if (seats.find((s) => s.seat === seat)?.userId) continue;
          if (await db.claimSeat(t.id, seat, userId)) { sat = true; break; }
        }
        if (!sat) throw problem('table-full');
        await db.touch(t.id);
      }
      await db.seen(t.id, userId);
      await db.dropInvite(t.id, userId);
      return view(t.id);
    }

    case 'seat': {
      const { t, seats, seat } = await mine();
      if (t.status !== 'lobby') throw problem('already-started');
      const want = body.seat;
      if (!(want === 0 || want === 1 || want === 2 || want === 3)) throw problem('bad-request');
      if (want === seat) return view(tableId);
      if (!seatsForPeople(t.options.type).includes(want)) throw problem('seat-closed');
      if (seats.find((s) => s.seat === want)?.userId) throw problem('seat-taken');
      await db.freeSeat(tableId, seat);
      if (!(await db.claimSeat(tableId, want, userId))) {
        await db.claimSeat(tableId, seat, userId);
        throw problem('seat-taken');
      }
      await db.seen(tableId, userId);
      await db.touch(tableId);
      return view(tableId);
    }

    case 'leave': {
      const { t, seats, seat } = await mine();
      await db.freeSeat(tableId, seat);
      const others = seats.filter((s) => s.userId && s.userId !== userId);
      if (!others.length) {
        await db.touch(tableId, 'closed');
        return { left: true };
      }
      if (t.host === userId) await db.setHost(tableId, others[0].userId);
      await db.touch(tableId);
      return { left: true };
    }

    case 'start': {
      const { t } = await mine();
      if (t.host !== userId) throw problem('not-host');
      if (t.status !== 'lobby') return view(tableId);
      const existing = await db.loadGame(tableId);
      const ok = await db.saveGame(tableId, existing?.version ?? 0, startTableGame(t.options, ctx.seed()), 'playing');
      if (!ok) return view(tableId);
      return view(tableId);
    }

    case 'view': {
      await mine();
      return view(tableId);
    }

    case 'act':
      return change((g, rows, seat, t) => {
        const action = actionFromViewer(parseAction(body.action), seat);
        return personMove(g, seat, action, presentOf(rows), peopleOf(rows), t.options, ctx.seed);
      });

    case 'tick':
      return change((g, rows, _seat, t) => computerMove(g, presentOf(rows), peopleOf(rows), t.options, ctx.seed));

    case 'next':
      return change((g) => {
        // Someone else may already have dealt it.
        if (typeof body.handNo === 'number' && body.handNo !== g.handNo) return null;
        if (!g.last || g.last.handNo !== g.handNo) return null;
        return { game: nextTableHand(g, ctx.seed()), awards: [] };
      });

    case 'hint': {
      const { seats, seat } = await mine();
      const stored = await db.loadGame(tableId);
      if (!stored) throw problem('not-started');
      const h = tableHint(stored.game, seat, presentOf(toRows(seats, ctx.now)));
      if (!h) throw problem('not-your-turn');
      return { action: turnAction(h.action, turnFor(seat)), why: h.why };
    }

    default:
      throw problem('bad-request');
  }
}

/** A random table code. `random` returns numbers in [0, 1). */
export function makeTableCode(random: () => number): string {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  let s = '';
  for (let i = 0; i < 4; i++) s += letters[Math.floor(random() * letters.length)];
  return s;
}
