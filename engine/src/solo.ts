/**
 * Games against the computer, shared by the app and the server.
 *
 * The server deals (and keeps the seed). The phone plays the hand, running the
 * computer players itself with a seed the server gives it, then sends back the
 * list of moves. The server replays that list: every call and card must be
 * legal, and every computer move must be the one the computer would make.
 * Only then are the hand scored and XP awarded.
 */
import { Seat, sideOf } from './cards';
import { Hands, dealHands } from './deal';
import { HandAction, HandConfig, HandState, applyAction, newHand } from './hand';
import { duplicateScore } from './scoring/contract';
import { GameType, HandResult, MatchState, OtherTableResult, ScoringMethod, newMatch, nextHandConfig, recordHand } from './scoring/match';
import { XpAward, xpForHand } from './xp';
import { computerAction, Difficulty } from './ai/index';

/** You always sit South; your partner is North. */
export const SOLO_HUMAN: Seat = 2;
export const SOLO_PARTNER: Seat = 0;

export interface SoloOptions {
  type: GameType;
  difficulty: Difficulty;
  /** Practice: see every hand. */
  openHands: boolean;
  /** Practice: deal your side the stronger cards. */
  stronger: boolean;
  /** Bridge for two: how it is scored. */
  honeymoonScoring?: Exclude<ScoringMethod, 'mini'>;
}

const TYPES: GameType[] = ['easy', 'rubber', 'chicago', 'duplicate', 'mini', 'honeymoon'];
const LEVELS: Difficulty[] = ['beginner', 'normal', 'expert'];
const HONEYMOON: Exclude<ScoringMethod, 'mini'>[] = ['easy', 'rubber', 'chicago', 'duplicate'];

/** Check options that came from outside (the server's input). */
export function parseSoloOptions(raw: unknown): SoloOptions {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (!TYPES.includes(o.type as GameType)) throw new Error('bad-options');
  if (!LEVELS.includes(o.difficulty as Difficulty)) throw new Error('bad-options');
  const hs = o.honeymoonScoring;
  return {
    type: o.type as GameType,
    difficulty: o.difficulty as Difficulty,
    openHands: o.openHands === true,
    stronger: o.stronger === true,
    ...(o.type === 'honeymoon' ? { honeymoonScoring: HONEYMOON.includes(hs as never) ? (hs as SoloOptions['honeymoonScoring']) : 'easy' } : {}),
  };
}

/** Practice games earn no XP and do not count as games played. */
export const isSoloPractice = (o: SoloOptions) => o.openHands || o.stronger;

export function newSoloMatch(o: SoloOptions): MatchState {
  return newMatch({ type: o.type, honeymoonScoring: o.honeymoonScoring, firstDealer: 0 });
}

export interface SoloDeal {
  config: HandConfig;
  board?: number;
  chicagoDeal?: number;
  hands: Hands;
}

/** Deal the next hand of a solo match. */
export function prepareSoloHand(match: MatchState, o: SoloOptions, seed: string): SoloDeal {
  const { board, chicagoDeal, ...config } = nextHandConfig(match);
  const hands = dealHands(seed, config.dealer, o.stronger ? { strongerFor: 0 } : {});
  return { config, board, chicagoDeal, hands };
}

/**
 * Seats the player chooses for. Always South. When their side declares they also
 * play North, whether North is the declarer or the dummy.
 */
export function soloControls(s: HandState, seat: Seat): boolean {
  if (seat === SOLO_HUMAN) return true;
  if (seat !== SOLO_PARTNER) return false;
  return s.phase !== 'auction' && !!s.contract && sideOf(s.contract.declarer) === 0;
}

export class SoloCheckError extends Error {
  constructor(public code: 'illegal-move' | 'computer-mismatch' | 'not-finished' | 'too-long', public at: number) {
    super(`${code} at move ${at + 1}`);
    this.name = 'SoloCheckError';
  }
}

const sameAction = (a: HandAction, b: HandAction) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Replay a finished solo hand from its moves. Throws SoloCheckError if a move is
 * illegal, a computer move is not what the computer would play, or the hand is
 * not finished. `budgetMs` caps the time spent re-running computer decisions
 * (after that, moves are still checked for legality).
 */
export function replaySoloHand(deal: { config: HandConfig; hands: Hands }, actions: readonly HandAction[], aiSeed: string, difficulty: Difficulty, budgetMs = 1500): HandState {
  if (actions.length > 120) throw new SoloCheckError('too-long', 120);
  let s = newHand(deal.config, deal.hands);
  const until = Date.now() + budgetMs;
  actions.forEach((a, i) => {
    if (s.phase === 'done') throw new SoloCheckError('too-long', i);
    const computerSeat = a.type === 'call' ? a.seat !== SOLO_HUMAN : !soloControls(s, a.seat);
    if (computerSeat && Date.now() < until) {
      const expected = computerAction(s, { difficulty, seed: aiSeed }).action;
      if (!sameAction(expected, a)) throw new SoloCheckError('computer-mismatch', i);
    }
    try {
      s = applyAction(s, a);
    } catch {
      throw new SoloCheckError('illegal-move', i);
    }
  });
  if (s.phase !== 'done') throw new SoloCheckError('not-finished', actions.length);
  return s;
}

/** Duplicate: four computer players play the same cards at the other table. */
export function soloOtherTable(deal: { config: HandConfig; hands: Hands }, aiSeed: string, difficulty: Difficulty): OtherTableResult {
  const opts = { difficulty: (difficulty === 'expert' ? 'normal' : difficulty) as Difficulty, seed: 'other:' + aiSeed };
  let s = newHand(deal.config, deal.hands);
  let guard = 0;
  while (s.phase !== 'done' && guard++ < 200) s = applyAction(s, computerAction(s, opts).action);
  return otherTableResult(s);
}

/** Score of a finished hand from North–South's view, for the other table. */
export function otherTableResult(s: HandState): OtherTableResult {
  const contract = s.noPlay ? null : s.contract;
  if (!contract) return { contract: null, tricks: 0, nsScore: 0 };
  const side = sideOf(contract.declarer);
  const tricks = s.tricksWon[side];
  const score = duplicateScore(contract, tricks, s.config.vulnerable[side]);
  return { contract, tricks, nsScore: side === 0 ? score : -score };
}

export interface SoloOutcome {
  match: MatchState;
  /** null when the deal is simply redealt (passed out, or a 20–20 Minibridge deal). */
  result: HandResult | null;
  /** null for practice hands and redeals. */
  xp: XpAward | null;
}

/** Score a finished solo hand and work out the player's XP. */
export function scoreSoloHand(match: MatchState, hand: HandState, practice: boolean, otherTable?: OtherTableResult): SoloOutcome {
  const { match: next, result } = recordHand(match, hand, otherTable);
  const xp = result && !practice ? xpForHand(result, 0) : null;
  return { match: next, result, xp };
}
