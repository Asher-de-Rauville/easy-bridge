import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  AiDecision, Call, HandAction, HandState, Seat, Strain, TableView, applyAction, levelForXp, sideOf, trickWinner, trumpOf,
} from '@easy-bridge/engine';
import { supabase } from '@/lib/supabase';
import { ApiError, callFunction } from '@/lib/api';
import { speedTimings, useSettings } from '@/state/settings';
import { useAccount } from '@/state/account';
import { buzz, playSound } from '@/sound/feedback';
import type { Finished, Notice } from './useGame';

/** How often the app says "I'm still here" (the server gives a seat to the computer after 15 s). */
const PING_MS = 5000;
/** While another person is thinking, how often to ask whether they have gone away. */
const AWAY_CHECK_MS = 4000;

export const tableRequest = (body: Record<string, unknown>) => callFunction<TableView>('table', body);

/**
 * One online table: its lobby and its game. Keeps the player's view up to date
 * (live updates, with a slow poll as a safety net), says "I'm still here" every few
 * seconds, and asks the server to move for computer seats at a natural pace.
 */
export function useOnlineGame(tableId: string) {
  const { settings } = useSettings();
  const account = useAccount();
  const timings = speedTimings(settings.speed);
  const [table, setTable] = useState<TableView | null>(null);
  /** The hand on the table, with your own moves shown before the server confirms them. */
  const [local, setLocal] = useState<HandState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [holdTrick, setHoldTrick] = useState<number | null>(null);
  const [hint, setHint] = useState<(AiDecision & { forActions: number }) | null>(null);
  const [thinking, setThinking] = useState(false);
  const [sending, setSending] = useState(false);
  const [levelUp, setLevelUp] = useState<{ handNo: number; level: number } | null>(null);
  const mounted = useRef(true);
  const version = useRef(-1);
  const handNo = useRef(0);
  const lastTricks = useRef(0);
  const levelBefore = useRef(levelForXp(account.profile.xp));
  const seatsBefore = useRef<TableView['seats'] | null>(null);

  useEffect(() => () => { mounted.current = false; }, []);
  const say = (text: string) => setNotice({ id: Date.now() + Math.random(), text });

  /** Take a fresh view from the server (ignoring ones older than what we have). */
  const accept = useCallback((v: TableView) => {
    if (!mounted.current || !v?.table) return;
    if (v.table.version < version.current) return;
    version.current = v.table.version;
    // Tell the player about people arriving, leaving and dropping out.
    const before = seatsBefore.current;
    if (before) {
      for (const seat of v.seats) {
        const was = before.find((x) => x.seat === seat.seat);
        if (!was || seat.you) continue;
        if (!was.name && seat.name) say(`${firstName(seat.name)} sat down`);
        else if (was.name && !seat.name) say(`${firstName(was.name)} left: the computer takes their seat`);
        else if (seat.name && !was.away && seat.away) say(`${firstName(seat.name)} has lost connection: the computer is playing for them`);
        else if (seat.name && was.away && !seat.away) say(`${firstName(seat.name)} is back`);
      }
    }
    seatsBefore.current = v.seats;
    const g = v.game;
    if (g && g.handNo !== handNo.current) {
      if (handNo.current && g.redealt) say(g.redealt === 'minibridge-tie' ? 'Both sides have 20 points: new deal' : 'All four players passed: new deal');
      handNo.current = g.handNo;
      lastTricks.current = 0;
      setHoldTrick(null);
      setHint(null);
    }
    setTable(v);
    setLocal(g ? g.view.hand : null);
    setError(null);
  }, []);

  const request = useCallback(async (body: Record<string, unknown>) => {
    try {
      const v = await tableRequest({ tableId, ...body });
      accept(v);
      return v;
    } catch (e) {
      if (!mounted.current) return null;
      if (e instanceof ApiError) {
        if (['table-closed', 'not-at-table', 'no-table'].includes(e.code)) setError(e.message);
        else say(e.message);
      } else if (!table) setError('Could not reach the server. Check your connection.');
      return null;
    }
  }, [tableId, accept, table]);

  const refresh = useCallback(() => request({ op: 'view' }), [request]);

  // First view, live updates, a slow poll, and "I'm still here".
  useEffect(() => {
    refresh();
    const channel = supabase
      ?.channel('table:' + tableId)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tables', filter: `id=eq.${tableId}` }, (payload) => {
        const v = (payload.new as { version?: number }).version ?? 0;
        if (v > version.current) refresh();
      })
      .subscribe();
    const ping = () => { if (AppState.currentState === 'active') supabase?.rpc('table_ping', { p_table: tableId }).then(() => {}, () => {}); };
    ping();
    const pinger = setInterval(ping, PING_MS);
    const poll = setInterval(() => { if (AppState.currentState === 'active') refresh(); }, 20_000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') { ping(); refresh(); } });
    return () => {
      clearInterval(pinger);
      clearInterval(poll);
      sub.remove();
      if (channel) supabase?.removeChannel(channel);
    };
  }, [tableId]);

  const g = table?.game ?? null;
  const s = local;
  const finishedNow = !!g?.last && g.last.handNo === g.handNo;

  // A finished trick stays on the table for a moment.
  useEffect(() => {
    if (!s) return;
    const n = s.tricks.length;
    if (n > lastTricks.current && n > 0) {
      const t = s.tricks[n - 1];
      const winner = t.winner ?? trickWinner(t.cards, trumpOf(s) as Strain);
      playSound(sideOf(winner) === 0 ? 'trickWon' : 'trickLost');
      setHoldTrick(n - 1);
      const timer = setTimeout(() => mounted.current && setHoldTrick(null), timings.trick);
      lastTricks.current = n;
      return () => clearTimeout(timer);
    }
    lastTricks.current = n;
  }, [s?.tricks.length, g?.handNo]);

  // The computer's moves (for empty seats, and for people who have lost connection).
  const waitingFor = g && !finishedNow ? g.view.waitingFor : null;
  useEffect(() => {
    if (!g || table?.table.status !== 'playing' || !waitingFor || waitingFor === 'you') return;
    const at = version.current;
    const delay = waitingFor === 'computer' ? (holdTrick !== null ? timings.trick : g.view.hand.phase === 'auction' ? timings.ai * 0.8 : timings.ai) : AWAY_CHECK_MS;
    const timer = setTimeout(() => {
      if (mounted.current && version.current === at) request({ op: 'tick' });
    }, delay);
    return () => clearTimeout(timer);
  }, [table?.table.version, waitingFor, holdTrick !== null]);

  // Your turn: a chime.
  const turn = g && !sending && !finishedNow && s === g.view.hand ? g.view.turn : null;
  const wasMyTurn = useRef(false);
  useEffect(() => {
    const now = turn !== null && holdTrick === null;
    if (now && !wasMyTurn.current) {
      playSound('turn');
      buzz('light');
    }
    wasMyTurn.current = now;
  }, [turn, holdTrick]);

  // End of a hand: sounds, and the new XP and level from the server.
  useEffect(() => {
    if (!g || !finishedNow || !g.last) return;
    const won = g.last.result.winner === 0;
    const no = g.handNo;
    account.refreshProfile().then((p) => {
      if (!mounted.current || !p) return;
      const level = levelForXp(p.xp);
      if (level > levelBefore.current) setLevelUp({ handNo: no, level });
      playSound(level > levelBefore.current ? 'levelUp' : won ? 'handWon' : 'handLost');
      levelBefore.current = level;
    }, () => playSound(won ? 'handWon' : 'handLost'));
    buzz(won ? 'success' : 'warning');
  }, [finishedNow, g?.handNo]);

  /** Send your move, showing it straight away. */
  const send = useCallback(async (action: HandAction) => {
    if (!s || !g) return;
    try {
      setLocal(applyAction(s, action));
    } catch {
      buzz('warning');
      return;
    }
    if (action.type === 'card') playSound('card');
    buzz('light');
    setHint(null);
    setHoldTrick(null);
    setSending(true);
    const v = await request({ op: 'act', action });
    if (mounted.current) {
      setSending(false);
      if (!v) refresh();
    }
  }, [s, g, request, refresh]);

  const play = useCallback((card: number) => {
    if (turn === null || s?.phase !== 'play') return;
    send({ type: 'card', seat: turn, card });
  }, [turn, s, send]);
  const call = useCallback((c: { type: 'call'; seat: Seat; call: Call }) => {
    if (turn === null) return;
    send({ ...c, seat: turn });
  }, [turn, send]);
  const choose = useCallback((strain: Strain, game: boolean) => {
    if (turn === null) return;
    send({ type: 'choose', seat: turn, strain, game });
  }, [turn, send]);

  const askHint = useCallback(async () => {
    if (turn === null || !s) return;
    setThinking(true);
    const at = s.actions.length;
    try {
      const h = await callFunction<AiDecision>('table', { op: 'hint', tableId });
      if (mounted.current) setHint({ ...h, forActions: at });
    } catch (e) {
      if (e instanceof ApiError) say(e.message);
    } finally {
      if (mounted.current) setThinking(false);
    }
  }, [turn, s, tableId]);

  const next = useCallback(() => {
    if (!g) return;
    request({ op: 'next', handNo: g.handNo });
  }, [g, request]);

  const finished: Finished | null = g && finishedNow && g.last
    ? {
      result: g.last.result, match: g.last.match, xp: g.last.xp, practice: false,
      levelUp: levelUp && levelUp.handNo === g.handNo ? levelUp.level : null,
    }
    : null;

  return {
    table, hand: s, error, notice, holdTrick, finished, thinking, timings,
    humanSeat: turn,
    hint: hint && s && hint.forActions === s.actions.length ? hint : null,
    refresh, request, play, call, choose, askHint, next,
    dismissNotice: () => setNotice(null),
  };
}

export type OnlineGame = ReturnType<typeof useOnlineGame>;

export const firstName = (name: string | null) => (name ?? '').trim().split(/\s+/)[0] || 'Player';
