/**
 * A game against the computer, played on the phone: the match, the current hand,
 * who controls which seat, undo, and the Duplicate "other table".
 * The rules themselves all live in @easy-bridge/engine.
 */
import {
  Difficulty, GameType, HandAction, HandState, MatchState, OtherTableResult, Seat, ScoringMethod,
  applyAction, computerAction, dealHands, deciderNow, declarerProgress, isDummyVisible, newHand, newMatch,
  newSeed, nextHandConfig, replayHand, sideOf, dummyOf, duplicateScore,
} from '@easy-bridge/engine';

/** You always sit South; your partner is North. */
export const HUMAN: Seat = 2;
export const PARTNER: Seat = 0;

export interface GameOptions {
  type: GameType;
  difficulty: Difficulty;
  /** Practice: see every hand. */
  openHands: boolean;
  /** Practice: deal your side the stronger cards. */
  stronger: boolean;
  /** Bridge for two: how it is scored. */
  honeymoonScoring?: Exclude<ScoringMethod, 'mini'>;
}

export interface Game {
  options: GameOptions;
  match: MatchState;
  hand: HandState;
  /** Seed of this deal (kept so a hand can be replayed exactly). */
  seed: string;
  board?: number;
  chicagoDeal?: number;
  /** Practice hands earn no XP and do not count as games. */
  practice: boolean;
  undoUsed: boolean;
}

export const isPractice = (o: GameOptions) => o.openHands || o.stronger;

function deal(options: GameOptions, match: MatchState): Omit<Game, 'options' | 'match' | 'practice' | 'undoUsed'> {
  const cfg = nextHandConfig(match);
  const { board, chicagoDeal, ...config } = cfg;
  const seed = newSeed();
  const hands = dealHands(seed, config.dealer, options.stronger ? { strongerFor: 0 } : {});
  return { hand: newHand(config, hands), seed, board, chicagoDeal };
}

export function startGame(options: GameOptions): Game {
  const match = newMatch({ type: options.type, honeymoonScoring: options.honeymoonScoring, firstDealer: 0 });
  return { options, match, ...deal(options, match), practice: isPractice(options), undoUsed: false };
}

export function nextDeal(g: Game, match: MatchState): Game {
  return { ...g, match, ...deal(g.options, match), practice: isPractice(g.options), undoUsed: false };
}

/** Same match, same dealer and vulnerability, new cards (after a passed-out or 20–20 deal). */
export const redeal = (g: Game, match: MatchState) => nextDeal(g, match);

/**
 * Seats you play. Always South. When your side declares you also play North,
 * whether North is the declarer or the dummy.
 */
export function humanControls(s: HandState, seat: Seat): boolean {
  if (seat === HUMAN) return true;
  if (seat !== PARTNER) return false;
  return s.phase !== 'auction' && !!s.contract && sideOf(s.contract.declarer) === 0;
}

/** The seat whose card or call is wanted now, if it is yours to choose. */
export function humanSeatToAct(s: HandState): Seat | null {
  const d = deciderNow(s);
  if (d === null) return null;
  if (s.phase === 'auction') return d === HUMAN ? HUMAN : null;
  if (s.phase === 'choose') return humanControls(s, d) ? d : null;
  // In play, deciderNow is the declarer when dummy is to play. Work out which hand plays.
  const trick = s.trick;
  if (!trick) return null;
  const toPlay = ((trick.leader + trick.cards.length) % 4) as Seat;
  return humanControls(s, toPlay) ? toPlay : null;
}

/** Hands you can see face up. */
export function shownSeats(g: Game): Set<Seat> {
  const s = g.hand;
  const seen = new Set<Seat>([HUMAN]);
  if (g.options.openHands || s.phase === 'done') [0, 1, 2, 3].forEach((x) => seen.add(x as Seat));
  if (humanControls(s, PARTNER)) seen.add(PARTNER);
  const dummy = dummyOf(s);
  if (dummy !== null && isDummyVisible(s)) seen.add(dummy);
  return seen;
}

/** Undo your last call or card (and everything the computers did after it). */
export function undo(g: Game): Game | null {
  const s = g.hand;
  for (let i = s.actions.length - 1; i >= 0; i--) {
    const a = s.actions[i];
    const before = replayHand(s.config, s.original, s.actions.slice(0, i));
    const mine = a.type === 'call' ? a.seat === HUMAN : humanControls(before, a.seat);
    if (mine) return { ...g, hand: before, practice: true, undoUsed: true };
  }
  return null;
}

export const canUndo = (g: Game) => g.hand.phase !== 'done' && g.hand.actions.some((a) => a.seat === HUMAN || (a.type !== 'call' && humanControls(g.hand, a.seat)));

export function act(g: Game, action: HandAction): Game {
  return { ...g, hand: applyAction(g.hand, action) };
}

/** The computer's move for the seat to act. */
export function computerMove(g: Game, autopilot = false): HandAction {
  const difficulty = autopilot && humanSeatToAct(g.hand) !== null ? 'normal' : g.options.difficulty;
  return computerAction(g.hand, { difficulty, seed: g.seed }).action;
}

/**
 * Duplicate: four computer players play the same cards at the other table.
 * Runs a few actions at a time so the phone stays responsive.
 */
export function playOtherTable(g: Game, isCancelled: () => boolean): Promise<OtherTableResult> {
  return new Promise((resolve, reject) => {
    let s = newHand(g.hand.config, g.hand.original);
    const opts = { difficulty: (g.options.difficulty === 'expert' ? 'normal' : g.options.difficulty) as Difficulty, seed: 'other:' + g.seed };
    const step = () => {
      if (isCancelled()) return reject(new Error('cancelled'));
      try {
        const until = Date.now() + 12;
        while (s.phase !== 'done' && Date.now() < until) s = applyAction(s, computerAction(s, opts).action);
      } catch (e) {
        return reject(e);
      }
      if (s.phase !== 'done') { setTimeout(step, 0); return; }
      const contract = s.noPlay ? null : s.contract;
      if (!contract) return resolve({ contract: null, tricks: 0, nsScore: 0 });
      const side = sideOf(contract.declarer);
      const tricks = s.tricksWon[side];
      const score = duplicateScore(contract, tricks, s.config.vulnerable[side]);
      resolve({ contract, tricks, nsScore: side === 0 ? score : -score });
    };
    setTimeout(step, 0);
  });
}

export function progressText(s: HandState): string | null {
  const p = declarerProgress(s);
  if (!p || !s.contract) return null;
  return `${p.won} of ${p.needed}`;
}
