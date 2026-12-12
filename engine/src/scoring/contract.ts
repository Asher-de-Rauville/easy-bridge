import { NT, Strain, isMinor } from '../cards';
import { Contract } from '../auction';

/**
 * The score of one played contract, broken down into its parts.
 * All amounts are positive; `made` says which side receives them.
 */
export interface ContractScore {
  made: boolean;
  /** Tricks over (positive) or under (negative) the contract. */
  overUnder: number;
  /** Trick points for the contract itself ("below the line"). */
  trickPoints: number;
  overtrickPoints: number;
  /** 50 for making a doubled contract, 100 redoubled. */
  insult: number;
  /** Small slam 500/750, grand slam 1000/1500. */
  slamBonus: number;
  /** Penalty paid to the defenders when the contract fails. */
  undertrickPoints: number;
}

/** Trick score of `level` tricks in a strain, before doubling: ♣♦ 20, ♥♠ 30, NT 40 then 30. */
export function trickValue(strain: Strain, level: number): number {
  if (level <= 0) return 0;
  if (strain === NT) return 40 + 30 * (level - 1);
  return (isMinor(strain) ? 20 : 30) * level;
}

/** Undertrick penalty. */
export function undertrickPenalty(down: number, vulnerable: boolean, doubled: 0 | 1 | 2): number {
  if (down <= 0) return 0;
  if (doubled === 0) return down * (vulnerable ? 100 : 50);
  let p = 0;
  for (let i = 1; i <= down; i++) {
    if (vulnerable) p += i === 1 ? 200 : 300;
    else p += i === 1 ? 100 : i <= 3 ? 200 : 300;
  }
  return doubled === 2 ? p * 2 : p;
}

/** Score a contract given the tricks declarer's side took (0–13). */
export function scoreContract(contract: Contract, tricksTaken: number, vulnerable: boolean): ContractScore {
  const need = contract.level + 6;
  const mult = [1, 2, 4][contract.doubled];
  if (tricksTaken >= need) {
    const over = tricksTaken - need;
    const overtrickPoints = contract.doubled === 0
      ? over * (contract.strain === NT ? 30 : isMinor(contract.strain) ? 20 : 30)
      : over * (vulnerable ? 200 : 100) * contract.doubled;
    return {
      made: true,
      overUnder: over,
      trickPoints: trickValue(contract.strain, contract.level) * mult,
      overtrickPoints,
      insult: contract.doubled * 50,
      slamBonus: contract.level === 6 ? (vulnerable ? 750 : 500) : contract.level === 7 ? (vulnerable ? 1500 : 1000) : 0,
      undertrickPoints: 0,
    };
  }
  const down = need - tricksTaken;
  return {
    made: false,
    overUnder: -down,
    trickPoints: 0,
    overtrickPoints: 0,
    insult: 0,
    slamBonus: 0,
    undertrickPoints: undertrickPenalty(down, vulnerable, contract.doubled),
  };
}

/** Game bonus 300 (not vulnerable) or 500 (vulnerable); part-score bonus 50. */
export const gameBonus = (vulnerable: boolean): number => (vulnerable ? 500 : 300);
export const PART_SCORE_BONUS = 50;

/**
 * Complete duplicate-style score of one hand, from declarer's side's point of view
 * (negative when the contract fails). Used by Duplicate, Easy bridge and Minibridge.
 */
export function duplicateScore(contract: Contract, tricksTaken: number, vulnerable: boolean): number {
  const r = scoreContract(contract, tricksTaken, vulnerable);
  if (!r.made) return -r.undertrickPoints;
  const bonus = r.trickPoints >= 100 ? gameBonus(vulnerable) : PART_SCORE_BONUS;
  return r.trickPoints + r.overtrickPoints + r.insult + r.slamBonus + bonus;
}
