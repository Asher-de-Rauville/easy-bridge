import { Side, sideOf } from './cards';
import { HandResult } from './scoring/match';

export const XP_RULES = {
  handPlayed: 10,
  handWon: 15,
  contractMade: 5,
  slamMade: 25,
} as const;

export interface XpAward {
  total: number;
  parts: { reason: 'played' | 'won' | 'contract' | 'slam'; xp: number }[];
  won: boolean;
}

/**
 * XP for one hand, for a player sitting on `side`:
 * +10 for every hand played, +15 if your team won the hand,
 * +5 if your team declared and made the contract, +25 more if that contract was a slam.
 */
export function xpForHand(result: HandResult, side: Side): XpAward {
  const parts: XpAward['parts'] = [{ reason: 'played', xp: XP_RULES.handPlayed }];
  const won = result.winner === side;
  if (won) parts.push({ reason: 'won', xp: XP_RULES.handWon });
  const c = result.contract;
  if (c && result.score?.made && sideOf(c.declarer) === side) {
    parts.push({ reason: 'contract', xp: XP_RULES.contractMade });
    if (c.level >= 6) parts.push({ reason: 'slam', xp: XP_RULES.slamMade });
  }
  return { total: parts.reduce((t, p) => t + p.xp, 0), parts, won };
}

/** Level = floor(sqrt(XP / 40)) + 1 */
export const levelForXp = (xp: number): number => Math.floor(Math.sqrt(Math.max(0, xp) / 40)) + 1;

/** XP needed to reach a level: 40 × (level − 1)². */
export const xpForLevel = (level: number): number => 40 * (level - 1) ** 2;

/** Progress through the current level, for the XP bar. */
export function levelProgress(xp: number): { level: number; from: number; to: number; fraction: number } {
  const level = levelForXp(xp);
  const from = xpForLevel(level);
  const to = xpForLevel(level + 1);
  return { level, from, to, fraction: (xp - from) / (to - from) };
}
