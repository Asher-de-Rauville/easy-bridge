// Everything about online tables: open one, join with a code or an invitation, take a
// seat, start, play, let the computer move for empty or absent seats, and deal again.
// Body: { op: 'create' | 'join' | 'seat' | 'leave' | 'start' | 'view' | 'act' | 'tick' | 'next' | 'hint', ... }
// Reply: the player's view of the table (see engine/src/tables.ts), turned so they sit South.
// The rules live in engine/src/tableService.ts; this file only connects them to the database.
import { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  OnlineOptions, Seat, SeatRecord, ServiceError, TableDb, TableGame, TableRecord, makeTableCode, newSeed, tableService,
} from '../_shared/engine.js';
import { Problem, admin, caller, json, serve } from '../_shared/common.ts';

type Row = { id: string; code: string; host: string | null; options: OnlineOptions; status: TableRecord['status']; version: number };
const toTable = (r: Row | null): TableRecord | null => (r ? { id: r.id, code: r.code, host: r.host, options: r.options, status: r.status, version: r.version } : null);
const TABLE_COLUMNS = 'id, code, host, options, status, version';

function database(db: SupabaseClient): TableDb {
  const check = <T>({ data, error }: { data: T; error: unknown }): T => {
    if (error) throw error;
    return data;
  };
  return {
    async findOpenTable(code) {
      return toTable(check(await db.from('tables').select(TABLE_COLUMNS).eq('code', code).neq('status', 'closed').maybeSingle()) as Row | null);
    },
    async getTable(id) {
      return toTable(check(await db.from('tables').select(TABLE_COLUMNS).eq('id', id).maybeSingle()) as Row | null);
    },
    async getSeats(id) {
      const rows = check(await db.from('table_seats').select('seat, user_id, last_seen, profiles(name, surname, player_id)').eq('table_id', id).order('seat')) as {
        seat: Seat; user_id: string | null; last_seen: string | null;
        profiles: { name: string; surname: string; player_id: string } | { name: string; surname: string; player_id: string }[] | null;
      }[];
      return rows.map((r): SeatRecord => {
        const p = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
        return {
          seat: r.seat, userId: r.user_id, lastSeen: r.last_seen,
          name: p ? [p.name, p.surname].filter(Boolean).join(' ').trim() : null, playerId: p?.player_id ?? null,
        };
      });
    },
    async createTable(code, host, options) {
      const { data, error } = await db.from('tables').insert({ code, host, options }).select(TABLE_COLUMNS).single();
      if (error) {
        if ((error as { code?: string }).code === '23505') return null;
        throw error;
      }
      return toTable(data as Row);
    },
    async createSeats(id, hostSeat, host) {
      const now = new Date().toISOString();
      check(await db.from('table_seats').insert([0, 1, 2, 3].map((seat) => (
        seat === hostSeat ? { table_id: id, seat, user_id: host, last_seen: now } : { table_id: id, seat, user_id: null }
      ))));
    },
    async claimSeat(id, seat, userId) {
      const rows = check(await db.from('table_seats').update({ user_id: userId, last_seen: new Date().toISOString() })
        .eq('table_id', id).eq('seat', seat).is('user_id', null).select('seat')) as unknown[];
      return rows.length > 0;
    },
    async freeSeat(id, seat) {
      check(await db.from('table_seats').update({ user_id: null, last_seen: null }).eq('table_id', id).eq('seat', seat));
    },
    async seen(id, userId) {
      check(await db.from('table_seats').update({ last_seen: new Date().toISOString() }).eq('table_id', id).eq('user_id', userId));
    },
    async setHost(id, userId) {
      check(await db.from('tables').update({ host: userId }).eq('id', id));
    },
    async touch(id, status) {
      check(await db.rpc('touch_table', { p_table: id, p_status: status ?? null }));
    },
    async loadGame(id) {
      const r = check(await db.from('table_games').select('game, version').eq('table_id', id).maybeSingle()) as { game: TableGame; version: number } | null;
      return r;
    },
    async saveGame(id, version, game, status) {
      return check(await db.rpc('save_table_game', { p_table: id, p_version: version, p_game: game, p_status: status ?? null })) as boolean;
    },
    async award(userId, xp) {
      check(await db.rpc('award_hand', { p_user: userId, p_xp: xp.total, p_won: xp.won }));
    },
    async hasInvite(id, userId) {
      const since = new Date(Date.now() - 15 * 60_000).toISOString();
      const rows = check(await db.from('table_invites').select('table_id').eq('table_id', id).eq('to_user', userId).gt('created_at', since)) as unknown[];
      return rows.length > 0;
    },
    async dropInvite(id, userId) {
      check(await db.from('table_invites').delete().eq('table_id', id).eq('to_user', userId));
    },
  };
}

const random = () => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 2 ** 32;
};

serve(async (req, body) => {
  const db = admin();
  const user = await caller(req, db);
  try {
    const reply = await tableService({ db: database(db), userId: user.id, now: Date.now(), seed: newSeed, code: () => makeTableCode(random) }, body);
    return json(reply);
  } catch (e) {
    if (e instanceof ServiceError) throw new Problem(e.status, e.code, e.message);
    throw e;
  }
});
