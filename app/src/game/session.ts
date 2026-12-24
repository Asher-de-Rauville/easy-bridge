/**
 * A game against the computer on the phone: the match, the current hand, who
 * controls which seat, undo, and talking to the server.
 *
 * With an account, the server deals each hand and checks it when it ends
 * (see engine/src/solo.ts and supabase/functions). Without one, or when the
 * server cannot be reached, the phone deals and the hand earns no XP.
 */
import {
  HandAction, HandConfig, HandResult, HandState, Hands, MatchState, OtherTableResult, Seat, SoloOptions, XpAward,
  applyAction, computerAction, deciderNow, dummyOf, isDummyVisible, isSoloPractice, newHand, newSeed, newSoloMatch,
  otherTableResult, prepareSoloHand, replayHand, soloControls, SOLO_HUMAN, SOLO_PARTNER, Difficulty,
} from '@easy-bridge/engine';
import { callFunction } from '@/lib/api';
import type { ProfileRow } from '@/state/account';

export const HUMAN: Seat = SOLO_HUMAN;
export const PARTNER: Seat = SOLO_PARTNER;
export type GameOptions = SoloOptions;

export interface Game {
  options: GameOptions;
  match: MatchState;
  hand: HandState;
  /** Seed for the computer players (the server gives it, so it can check their moves). */
  aiSeed: string;
  board?: number;
  chicagoDeal?: number;
  /** Practice hands earn no XP and do not count as games. */
  practice: boolean;
  undoUsed: boolean;
  /** Set when the server dealt this hand and will score it. */
  online: { sessionId: string; handId: string } | null;
}

interface StartReply {
  sessionId: string;
  handId: string;
  aiSeed: string;
  options: GameOptions;
  match: MatchState;
  deal: { config: HandConfig; board?: number; chicagoDeal?: number; hands: Hands };
}

export interface FinishReply {
  result: HandResult | null;
  match: MatchState;
  xp: XpAward | null;
  practice: boolean;
  profile: ProfileRow;
}

function fromDeal(options: GameOptions, match: MatchState, deal: StartReply['deal'], aiSeed: string, online: Game['online']): Game {
  return {
    options, match, aiSeed, online,
    hand: newHand(deal.config, deal.hands),
    board: deal.board, chicagoDeal: deal.chicagoDeal,
    practice: isSoloPractice(options), undoUsed: false,
  };
}

/** Deal on the phone (no account, or offline). */
export function localGame(options: GameOptions, match: MatchState = newSoloMatch(options)): Game {
  return fromDeal(options, match, prepareSoloHand(match, options, newSeed()), newSeed(), null);
}

/** Ask the server to deal: the first hand of a new game, or the next hand of `sessionId`. */
export async function serverDeal(options: GameOptions, sessionId?: string): Promise<Game> {
  const r = await callFunction<StartReply>('start-solo-hand', sessionId ? { sessionId } : { options });
  return fromDeal(r.options, r.match, r.deal, r.aiSeed, { sessionId: r.sessionId, handId: r.handId });
}

/** Send the finished hand to the server to be checked, scored and turned into XP. */
export function serverFinish(g: Game): Promise<FinishReply> {
  if (!g.online) throw new Error('Not an online hand');
  return callFunction<FinishReply>('finish-solo-hand', { handId: g.online.handId, actions: g.hand.actions, undoUsed: g.undoUsed });
}

export const humanControls = soloControls;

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

/**
 * The computer's move for the seat to act. Computer seats always use the game's level and the
 * server's seed, so the server can check them. "Play out the rest" plays your seats at Normal.
 */
export function computerMove(g: Game, autopilot = false): HandAction {
  const yours = humanSeatToAct(g.hand) !== null;
  const difficulty: Difficulty = autopilot && yours ? 'normal' : g.options.difficulty;
  return computerAction(g.hand, { difficulty, seed: yours ? 'autopilot:' + g.aiSeed : g.aiSeed }).action;
}

/**
 * Offline Duplicate: four computer players play the same cards at the other table, on the phone.
 * Runs a few moves at a time so the screen stays responsive.
 */
export function playOtherTableLocally(g: Game, isCancelled: () => boolean): Promise<OtherTableResult> {
  return new Promise((resolve, reject) => {
    let s = newHand(g.hand.config, g.hand.original);
    const opts = { difficulty: (g.options.difficulty === 'expert' ? 'normal' : g.options.difficulty) as Difficulty, seed: 'other:' + g.aiSeed };
    const step = () => {
      if (isCancelled()) return reject(new Error('cancelled'));
      try {
        const until = Date.now() + 12;
        while (s.phase !== 'done' && Date.now() < until) s = applyAction(s, computerAction(s, opts).action);
      } catch (e) {
        return reject(e);
      }
      if (s.phase !== 'done') { setTimeout(step, 0); return; }
      resolve(otherTableResult(s));
    };
    setTimeout(step, 0);
  });
}
