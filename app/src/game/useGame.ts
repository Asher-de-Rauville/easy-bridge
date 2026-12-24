import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AiDecision, HandAction, HandResult, MatchState, Seat, XpAward, hint as engineHint, legalCardsNow, levelForXp, recordHand,
  sideOf, trickWinner, trumpOf, xpForHand, Strain,
} from '@easy-bridge/engine';
import {
  Game, GameOptions, HUMAN, act, canUndo, computerMove, humanSeatToAct, localGame, playOtherTableLocally, serverDeal, serverFinish,
  undo as undoGame,
} from './session';
import { speedTimings, useSettings } from '@/state/settings';
import { useAccount } from '@/state/account';
import { ApiError } from '@/lib/api';
import { buzz, playSound } from '@/sound/feedback';

export interface Finished {
  result: HandResult;
  match: MatchState;
  xp: XpAward | null;
  levelUp: number | null;
  practice: boolean;
  /** Shown under the result, e.g. when the server could not score the hand. */
  note?: string;
}

export interface Notice {
  id: number;
  text: string;
}

/**
 * Drives one game against the computer: dealing (by the server when you have an account),
 * computer turns with a natural pace, a pause to show each finished trick, auto-play, hints,
 * undo, play-out, scoring, XP and sounds.
 */
export function useGame(options: GameOptions) {
  const { settings } = useSettings();
  const account = useAccount();
  const timings = speedTimings(settings.speed);
  const useServer = account.mode === 'server' && !!account.session;

  const [game, setGame] = useState<Game | null>(null);
  const [dealError, setDealError] = useState<string | null>(null);
  /** Index of a finished trick still shown on the table. */
  const [holdTrick, setHoldTrick] = useState<number | null>(null);
  const [autopilot, setAutopilot] = useState(false);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [scoring, setScoring] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [hintState, setHint] = useState<(AiDecision & { forActions: number }) | null>(null);
  const [thinking, setThinking] = useState(false);
  const mounted = useRef(true);
  const generation = useRef(0); // bumps on every deal, so stale timers do nothing
  const lastTricks = useRef(0);
  /** Once the server can't be reached, the rest of this game is played on the phone. */
  const offline = useRef(!useServer);

  useEffect(() => () => { mounted.current = false; }, []);
  const say = (text: string) => setNotice({ id: Date.now(), text });

  /** Put a freshly dealt hand on the table. */
  const show = (g: Game) => {
    generation.current++;
    lastTricks.current = 0;
    setGame(g);
    setFinished(null);
    setHoldTrick(null);
    setHint(null);
    setAutopilot(false);
  };

  /** Deal the first hand of the game, or the next one. */
  const deal = useCallback(async (match?: MatchState, sessionId?: string) => {
    setDealError(null);
    if (!offline.current) {
      try {
        const g = await serverDeal(options, sessionId);
        if (mounted.current) show(g);
        return;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          if (mounted.current) setDealError('Please log in again to play.');
          return;
        }
        offline.current = true;
        say('No connection to the server: playing on this phone. These hands earn no XP.');
      }
    }
    if (mounted.current) show(localGame(options, match));
  }, [options]);

  useEffect(() => { deal(); }, []);

  const s = game?.hand ?? null;
  const humanSeat = s ? humanSeatToAct(s) : null;
  const myTurn = humanSeat !== null && !autopilot;

  // ---- Feedback when a trick ends, and the pause that shows it ---------------------------------
  useEffect(() => {
    if (!s) return;
    const n = s.tricks.length;
    if (n > lastTricks.current && n > 0) {
      const t = s.tricks[n - 1];
      const winner = t.winner ?? trickWinner(t.cards, trumpOf(s) as Strain);
      playSound(sideOf(winner) === 0 ? 'trickWon' : 'trickLost');
      setHoldTrick(n - 1);
      const gen = generation.current;
      const timer = setTimeout(() => { if (gen === generation.current) setHoldTrick(null); }, autopilot ? timings.trick / 2 : timings.trick);
      lastTricks.current = n;
      return () => clearTimeout(timer);
    }
    lastTricks.current = n;
  }, [s?.tricks.length, game]);

  // ---- Computer turns ------------------------------------------------------------------------
  useEffect(() => {
    if (!s || s.phase === 'done' || holdTrick !== null) return;
    if (humanSeat !== null && !autopilot) return;
    const gen = generation.current;
    const delay = autopilot ? Math.min(220, timings.ai) : s.phase === 'auction' ? timings.ai * 0.8 : timings.ai;
    const timer = setTimeout(() => {
      if (gen !== generation.current || !mounted.current) return;
      setGame((g) => {
        if (!g || g.hand !== s) return g;
        const action = computerMove(g, autopilot);
        if (action.type === 'card') playSound('card');
        return act(g, action);
      });
    }, delay);
    return () => clearTimeout(timer);
  }, [s, holdTrick, autopilot, humanSeat]);

  // ---- Your turn: a chime, and auto-play when only one card is legal ---------------------------
  const wasMyTurn = useRef(false);
  useEffect(() => {
    const now = myTurn && holdTrick === null;
    if (now && !wasMyTurn.current) {
      playSound('turn');
      buzz('light');
    }
    wasMyTurn.current = now;
    if (s && now && s.phase === 'play' && settings.autoPlay) {
      const legal = legalCardsNow(s);
      if (legal.length === 1) {
        const gen = generation.current;
        const timer = setTimeout(() => {
          if (gen === generation.current) play(legal[0]);
        }, Math.max(350, timings.ai * 0.7));
        return () => clearTimeout(timer);
      }
    }
  }, [myTurn, holdTrick, s]);

  // ---- End of a hand -------------------------------------------------------------------------
  useEffect(() => {
    if (!game || !s || s.phase !== 'done' || finished || scoring) return;
    setAutopilot(false);
    const g = game;
    const gen = generation.current;
    let cancelled = false;
    setScoring(true);
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const done = (f: Finished) => {
      const won = f.result.winner === 0;
      playSound(f.levelUp ? 'levelUp' : won ? 'handWon' : 'handLost');
      buzz(won ? 'success' : 'warning');
      setFinished(f);
      setScoring(false);
    };
    const redeal = (match: MatchState) => {
      say(s.noPlay === 'minibridge-tie' ? 'Both sides have 20 points: new deal' : 'All four players passed: new deal');
      setScoring(false);
      deal(match, g.online?.sessionId);
    };
    /** Score on the phone. XP only counts here when there are no accounts at all. */
    const scoreLocally = async (note?: string) => {
      const other = g.match.scoring === 'duplicate' ? await playOtherTableLocally(g, () => cancelled || gen !== generation.current) : undefined;
      if (cancelled || gen !== generation.current) return;
      const { match, result } = recordHand(g.match, s, other);
      if (!result) return redeal(match);
      let xp: XpAward | null = null;
      let levelUp: number | null = null;
      if (account.mode === 'local' && !g.practice) {
        xp = xpForHand(result, 0);
        const r = account.record(xp.total, xp.won);
        if (r.levelUp) levelUp = r.level;
      }
      done({ result, match, xp, levelUp, practice: g.practice, note });
    };

    (async () => {
      try {
        await pause(s.noPlay ? 400 : Math.max(500, timings.trick * 0.8));
        if (cancelled || gen !== generation.current) return;
        if (!g.online) return await scoreLocally(account.mode === 'server' ? 'Played offline: this hand was not scored on the server, so it earns no XP.' : undefined);
        try {
          const before = levelForXp(account.profile.xp);
          const r = await serverFinish(g);
          if (cancelled || gen !== generation.current) return;
          if (!r.result) return redeal(r.match);
          account.setServerProfile(r.profile);
          const levelUp = r.profile.level > before ? r.profile.level : null;
          done({ result: r.result, match: r.match, xp: r.xp, levelUp, practice: r.practice });
        } catch (e) {
          // Keep playing on the phone for the rest of this game.
          offline.current = true;
          const note = e instanceof ApiError && e.status === 422
            ? 'The server could not check this hand, so it was not scored.'
            : 'Could not reach the server, so this hand was not scored. The rest of this game is played on this phone.';
          await scoreLocally(note);
        }
      } catch {
        setScoring(false);
      }
    })();
    return () => { cancelled = true; };
  }, [s?.phase, game]);

  // ---- Your actions --------------------------------------------------------------------------
  const play = useCallback((card: number) => {
    setGame((g) => {
      if (!g) return g;
      const seat = humanSeatToAct(g.hand);
      if (seat === null || g.hand.phase !== 'play') return g;
      if (!legalCardsNow(g.hand).includes(card)) { buzz('warning'); return g; }
      playSound('card');
      buzz('light');
      setHint(null);
      setHoldTrick(null);
      return act(g, { type: 'card', seat, card });
    });
  }, []);

  const perform = useCallback((action: HandAction) => {
    setHint(null);
    setHoldTrick(null);
    setGame((g) => {
      if (!g) return g;
      try {
        return act(g, action);
      } catch {
        buzz('warning');
        return g;
      }
    });
  }, []);

  const call = useCallback((c: HandAction & { type: 'call' }) => perform(c), [perform]);
  const choose = useCallback((strain: Strain, gameContract: boolean) => {
    if (!game) return;
    const seat = humanSeatToAct(game.hand);
    if (seat !== null) perform({ type: 'choose', seat, strain, game: gameContract });
  }, [game, perform]);

  const askHint = useCallback(() => {
    if (!s || !game || humanSeat === null) return;
    setThinking(true);
    const at = s;
    setTimeout(() => {
      try {
        const h = engineHint(at, 'hint:' + game.aiSeed);
        if (mounted.current) setHint({ ...h, forActions: at.actions.length });
      } finally {
        if (mounted.current) setThinking(false);
      }
    }, 30);
  }, [s, humanSeat, game]);

  const undo = useCallback(() => {
    setGame((g) => {
      if (!g) return g;
      const u = undoGame(g);
      if (!u) return g;
      generation.current++;
      lastTricks.current = u.hand.tricks.length;
      return u;
    });
    setHint(null);
    setHoldTrick(null);
    setAutopilot(false);
    say('Undone. This hand is now practice (no XP).');
  }, []);

  const playOut = useCallback(() => {
    if (s?.phase !== 'play') return;
    setHint(null);
    setAutopilot(true);
  }, [s?.phase]);

  const next = useCallback(() => {
    if (!finished || !game) return;
    setFinished(null);
    deal(finished.match, game.online?.sessionId);
  }, [finished, game, deal]);

  return {
    game, hand: s, dealError, retry: () => deal(),
    humanSeat: myTurn ? humanSeat : null, holdTrick, finished, scoring, notice,
    hint: hintState && s && hintState.forActions === s.actions.length ? hintState : null, thinking, autopilot,
    canUndo: !!game && canUndo(game) && !autopilot,
    play, call, choose, askHint, undo, playOut, next, dismissNotice: () => setNotice(null),
    timings, human: HUMAN as Seat,
  };
}

export type GameController = ReturnType<typeof useGame>;
