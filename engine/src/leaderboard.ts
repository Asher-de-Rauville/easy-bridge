/**
 * The friends leaderboard: you and your friends, best first.
 * Ranked by win rate, then XP, then games played; then by name so the order never jumps about.
 */

export interface LeaderboardPlayer {
  id: string;
  name: string;
  xp: number;
  played: number;
  won: number;
}

export interface LeaderboardRow<P extends LeaderboardPlayer> {
  player: P;
  /** 1 for the top player. Players with exactly the same win rate, XP and games share a rank. */
  rank: number;
  /** Whole-number percentage, 0 when no games have been played. */
  winRate: number;
}

const rate = (p: LeaderboardPlayer) => (p.played > 0 ? p.won / p.played : 0);

export function rankLeaderboard<P extends LeaderboardPlayer>(players: P[]): LeaderboardRow<P>[] {
  const sorted = [...players].sort(
    (a, b) => rate(b) - rate(a) || b.xp - a.xp || b.played - a.played || a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
  );
  const rows: LeaderboardRow<P>[] = [];
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1];
    const tie = prev && rate(prev) === rate(p) && prev.xp === p.xp && prev.played === p.played;
    rows.push({ player: p, rank: tie ? rows[i - 1].rank : i + 1, winRate: Math.round(rate(p) * 100) });
  });
  return rows;
}
