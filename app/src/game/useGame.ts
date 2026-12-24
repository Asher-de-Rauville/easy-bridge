import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AiDecision, HandAction, HandResult, MatchState, Seat, XpAward, hint as engineHint, legalCardsNow, recordHand,
  sideOf, trickWinner, trumpOf, xpForHand, Strain,
} from '@easy-bridge/engine';
import { Game, GameOptions, HUMAN, act, canUndo, computerMove, humanSeatToAct, nextDeal, playOtherTable, redeal, startGame, undo as undoGame } from './session';
import { speedTimings, useSettings } from '@/state/settings';
import { useProfile } from '@/state/profile';
import { buzz, playSound } from '@/sound/feedback';

export interface Finished {
  result: HandResult;
  match: MatchState;
  xp: XpAward | null;
  levelUp: number | null;
}

export interface Notice {
  id: number;
  text: string;
}

/**
 * Drives one game against the computer: computer turns with a natural pace,
 * a pause to show each finished trick, auto-play, hints, undo, play-out,
 * scoring, XP and sounds.
 */
export function useGame(options: GameOptions) {
  const { settings } = useSettings();
  const { record } = useProfile();
  const timings = speedTimings(settings.speed);

  const [game, setGame] = useState<Game>(() => startGame(options));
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

  useEffect(() => () => { mounted.current = false; }, []);

  const s = game.hand;
  const humanSeat = humanSeatToAct(s);
  const myTurn = humanSeat !== null && !autopilot;

  const say = (text: string) => setNotice({ id: Date.now(), text });

  // ---- Feedback when a trick ends, and the pause that shows it ---------------------------------
  const lastTricks = useRef(0);
  useEffect(() => {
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
  }, [s.tricks.length]);

  // ---- Computer turns ------------------------------------------------------------------------
  useEffect(() => {
    if (s.phase === 'done' || holdTrick !== null) return;
    if (humanSeat !== null && !autopilot) return;
    const gen = generation.current;
    const delay = autopilot ? Math.min(220, timings.ai) : s.phase === 'auction' ? timings.ai * 0.8 : timings.ai;
    const timer = setTimeout(() => {
      if (gen !== generation.current || !mounted.current) return;
      setGame((g) => {
        if (g.hand !== s) return g;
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
    if (now && s.phase === 'play' && settings.autoPlay) {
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
    if (s.phase !== 'done' || finished || scoring) return;
    setAutopilot(false);
    const gen = generation.current;
    let cancelled = false;
    setScoring(true);
    (async () => {
      try {
        const other = game.match.scoring === 'duplicate' ? await playOtherTable(game, () => cancelled || gen !== generation.current) : undefined;
        await new Promise((r) => setTimeout(r, s.noPlay ? 400 : Math.max(500, timings.trick * 0.8)));
        if (cancelled || gen !== generation.current) return;
        const { match, result } = recordHand(game.match, s, other);
        if (!result) {
          // Passed out (or a 20–20 Minibridge deal): deal again with the same dealer.
          say(s.noPlay === 'minibridge-tie' ? 'Both sides have 20 points: new deal' : 'All four players passed: new deal');
          generation.current++;
          setGame((g) => redeal(g, match));
          setScoring(false);
          return;
        }
        let xp: XpAward | null = null;
        let levelUp: number | null = null;
        if (!game.practice) {
          xp = xpForHand(result, 0);
          const r = record(xp.total, xp.won);
          if (r.levelUp) levelUp = r.level;
        }
        const won = result.winner === 0;
        playSound(levelUp ? 'levelUp' : won ? 'handWon' : 'handLost');
        buzz(won ? 'success' : 'warning');
        setFinished({ result, match, xp, levelUp });
        setScoring(false);
      } catch {
        setScoring(false);
      }
    })();
    return () => { cancelled = true; };
  }, [s.phase]);

  // ---- Your actions --------------------------------------------------------------------------
  const perform = useCallback((action: HandAction) => {
    setHint(null);
    setHoldTrick(null);
    setGame((g) => {
      try {
        return act(g, action);
      } catch {
        buzz('warning');
        return g;
      }
    });
  }, []);

  const play = useCallback((card: number) => {
    setGame((g) => {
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

  const call = useCallback((c: HandAction & { type: 'call' }) => perform(c), [perform]);
  const choose = useCallback((strain: Strain, gameContract: boolean) => {
    const seat = humanSeatToAct(game.hand);
    if (seat !== null) perform({ type: 'choose', seat, strain, game: gameContract });
  }, [game.hand, perform]);

  const askHint = useCallback(() => {
    if (humanSeat === null) return;
    setThinking(true);
    const at = s;
    setTimeout(() => {
      try {
        const h = engineHint(at, 'hint:' + game.seed);
        if (mounted.current) setHint({ ...h, forActions: at.actions.length });
      } finally {
        if (mounted.current) setThinking(false);
      }
    }, 30);
  }, [s, humanSeat, game.seed]);

  const undo = useCallback(() => {
    setGame((g) => {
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
    if (s.phase !== 'play') return;
    setHint(null);
    setAutopilot(true);
  }, [s.phase]);

  const next = useCallback(() => {
    if (!finished) return;
    generation.current++;
    lastTricks.current = 0;
    setGame((g) => nextDeal(g, finished.match));
    setFinished(null);
    setHoldTrick(null);
    setHint(null);
  }, [finished]);

  const restart = useCallback((o: GameOptions) => {
    generation.current++;
    lastTricks.current = 0;
    setGame(startGame(o));
    setFinished(null);
    setHoldTrick(null);
    setHint(null);
    setAutopilot(false);
  }, []);

  return {
    game, hand: s, humanSeat: myTurn ? humanSeat : null, holdTrick, finished, scoring, notice,
    hint: hintState && hintState.forActions === s.actions.length ? hintState : null, thinking, autopilot,
    canUndo: canUndo(game) && s.phase !== 'done' && !autopilot,
    play, call, choose, askHint, undo, playOut, next, restart, dismissNotice: () => setNotice(null),
    timings, human: HUMAN as Seat,
  };
}
