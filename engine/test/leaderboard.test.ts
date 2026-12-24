import { describe, expect, it } from 'vitest';
import { rankLeaderboard } from '../src';

const p = (id: string, won: number, played: number, xp: number) => ({ id, name: id, won, played, xp });

describe('friends leaderboard', () => {
  it('ranks by win rate, then XP, then games played', () => {
    const rows = rankLeaderboard([p('a', 1, 4, 500), p('b', 3, 4, 100), p('c', 1, 4, 900), p('d', 2, 8, 900), p('e', 0, 0, 0)]);
    expect(rows.map((r) => r.player.id)).toEqual(['b', 'd', 'c', 'a', 'e']);
    expect(rows.map((r) => r.winRate)).toEqual([75, 25, 25, 25, 0]);
  });
  it('uses games played when win rate and XP are equal', () => {
    expect(rankLeaderboard([p('a', 1, 2, 50), p('b', 2, 4, 50)]).map((r) => r.player.id)).toEqual(['b', 'a']);
  });
  it('gives exact ties the same rank', () => {
    const rows = rankLeaderboard([p('x', 1, 2, 50), p('y', 1, 2, 50), p('z', 0, 2, 10)]);
    expect(rows.map((r) => r.rank)).toEqual([1, 1, 3]);
  });
  it('puts players with no games last, with a 0% win rate', () => {
    const rows = rankLeaderboard([p('new', 0, 0, 0), p('old', 0, 3, 30)]);
    expect(rows[0].player.id).toBe('old');
    expect(rows[1].winRate).toBe(0);
  });
});
