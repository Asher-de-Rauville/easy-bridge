import { describe, expect, it } from 'vitest';
import {
  OnlineOptions, People, Present, Seat, SeatRow, TableError, TableGame, actionFromViewer, computerAction, computerMove, nextTableHand,
  parseAction, personMove, personToAct, startTableGame, tableHand, tableHint, viewTable,
} from '../src';

let n = 0;
const seed = () => 'seed-' + n++;

/** Play until the current hand is scored: people pick the computer's move from their own view. */
function playToEnd(g: TableGame, o: OnlineOptions, people: People, present: Present) {
  const awards = [];
  for (let guard = 0; guard < 300; guard++) {
    if (g.last && g.last.handNo === g.handNo) return { g, awards };
    const s = tableHand(g);
    const who = personToAct(s, present);
    if (who === null) {
      const r = computerMove(g, present, people, o, seed)!;
      g = r.game; awards.push(...r.awards);
    } else {
      const a = computerAction(s, { difficulty: 'beginner', seed: 'person' }).action;
      const r = personMove(g, who, a, present, people, o, seed);
      g = r.game; awards.push(...r.awards);
    }
  }
  throw new Error('did not finish');
}

describe('a game at an online table', () => {
  const people: People = ['bea', null, 'ash', null];
  const present: Present = [true, false, true, false];
  const rows = (pr: Present): SeatRow[] => [0, 1, 2, 3].map((seat) => ({
    seat: seat as Seat, userId: people[seat], name: people[seat], playerId: people[seat] ? '123456' : null, present: pr[seat],
  }));
  const meta = { id: 't', code: 'ABCD', status: 'playing' as const, hostId: 'ash', options: { type: 'rubber' as const, difficulty: 'normal' as const }, version: 1 };

  it('plays hands through with two people and two computers, giving XP to both people', () => {
    const o: OnlineOptions = { type: 'rubber', difficulty: 'normal' };
    let g = startTableGame(o, seed());
    for (let hand = 0; hand < 3; hand++) {
      const r = playToEnd(g, o, people, present);
      g = r.g;
      expect(r.awards.map((a) => a.userId).sort()).toEqual(['ash', 'bea']);
      // Partners get the same XP.
      expect(r.awards[0].xp.total).toBe(r.awards[1].xp.total);
      // The views show the result, turned for each person.
      const forAsh = viewTable(meta, rows(present), g, 'ash').game!;
      const forBea = viewTable(meta, rows(present), g, 'bea').game!;
      expect(forAsh.last!.result.winner).toBe(forBea.last!.result.winner);
      expect(forAsh.last!.xp!.total).toBe(r.awards[0].xp.total);
      expect(() => nextTableHand({ ...g, handNo: g.handNo + 1 }, seed())).toThrow(TableError);
      g = nextTableHand(g, seed());
      expect(g.match.handsPlayed).toBe(hand + 1);
    }
  });

  it('refuses moves out of turn, illegal moves and nonsense', () => {
    const o: OnlineOptions = { type: 'easy', difficulty: 'beginner' };
    const g = startTableGame(o, 'fixed');
    const s = tableHand(g);
    const all: Present = [true, true, true, true];
    const who = personToAct(s, all)!;
    const a = computerAction(s, { difficulty: 'beginner', seed: 'x' }).action;
    expect(() => personMove(g, ((who + 1) % 4) as Seat, a, all, people, o, seed)).toThrow('not-your-turn');
    expect(() => personMove(g, who, { type: 'card', seat: who, card: 3 }, all, people, o, seed)).toThrow();
    expect(() => parseAction({ type: 'card', seat: 2, card: 99 })).toThrow('bad-action');
    expect(parseAction({ type: 'call', seat: 1, call: { type: 'bid', level: 1, strain: 4 } })).toEqual({ type: 'call', seat: 1, call: { type: 'bid', level: 1, strain: 4 } });
    // Nobody but the computer may move a computer seat; the computer may not move a person's.
    expect(computerMove(g, all, people, o, seed)).toBe(null);
    expect(tableHint(g, who, all)).not.toBe(null);
    expect(tableHint(g, ((who + 1) % 4) as Seat, all)).toBe(null);
  });

  it('a seat whose player is away is played by the computer', () => {
    const o: OnlineOptions = { type: 'easy', difficulty: 'beginner' };
    const g = startTableGame(o, 'away');
    const s = tableHand(g);
    const all: Present = [true, true, true, true];
    const who = personToAct(s, all)!;
    const away = [true, true, true, true] as [boolean, boolean, boolean, boolean];
    away[who] = false;
    expect(computerMove(g, away, ['a', 'b', 'c', 'd'], o, seed)).not.toBe(null);
  });

  it('turns a player’s move back into real seats', () => {
    // East sees themselves as South: their seat 2 is really 1.
    expect(actionFromViewer({ type: 'card', seat: 2, card: 5 }, 1)).toEqual({ type: 'card', seat: 1, card: 5 });
    expect(actionFromViewer({ type: 'card', seat: 0, card: 5 }, 1)).toEqual({ type: 'card', seat: 3, card: 5 });
    expect(actionFromViewer({ type: 'card', seat: 2, card: 5 }, 2)).toEqual({ type: 'card', seat: 2, card: 5 });
  });

  it('Duplicate and Minibridge tables score too', () => {
    for (const type of ['duplicate', 'mini', 'chicago', 'honeymoon'] as const) {
      const o: OnlineOptions = { type, difficulty: 'normal' };
      const r = playToEnd(startTableGame(o, seed()), o, people, present);
      expect(r.g.last!.result.handNumber).toBe(1);
    }
  });
});
