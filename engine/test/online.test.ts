import { describe, expect, it } from 'vitest';
import {
  HIDDEN_CARD, HandState, Present, Seat, applyAction, computerAction, dealHands, isTableCode, mayAct, newHand, newMatch, nextHandConfig,
  parseOnlineOptions, personToAct, recordHand, replayHand, seatToAct, seatsForPeople, tidyTableCode, turnAction, turnConfig, turnFor, turnHand,
  turnMatch, viewHand,
} from '../src';

/** Play a whole hand with computers and return every state along the way. */
function playHand(type: 'rubber' | 'mini' | 'duplicate', seed: string) {
  const m = newMatch({ type });
  const { board, chicagoDeal, ...config } = nextHandConfig(m);
  const hands = dealHands(seed, config.dealer);
  let s = newHand(config, hands);
  const states: HandState[] = [s];
  while (s.phase !== 'done') {
    s = applyAction(s, computerAction(s, { difficulty: 'beginner', seed }).action);
    states.push(s);
  }
  return { m, config, hands, states, final: s };
}

const ALL: Present = [true, true, true, true];

describe('online tables', () => {
  it('turning the table round is consistent with the rules', () => {
    for (const seed of ['t1', 't2', 't3']) {
      const { config, hands, final } = playHand('rubber', seed);
      for (const r of [0, 1, 2, 3]) {
        const turned = turnHand(final, r);
        // Replaying the turned moves on the turned deal gives the turned result.
        const again = replayHand(turnConfig(config, r), turned.original, final.actions.map((a) => turnAction(a, r)));
        expect(again).toEqual(turned);
      }
      expect(turnHand(turnHand(final, 1), 3)).toEqual(final);
      expect(hands.flat().length).toBe(52);
    }
  });

  it('turning a match swaps the sides when the turn is odd', () => {
    const { m, final } = playHand('rubber', 'match');
    const { match, result } = recordHand(m, final);
    if (!result) return;
    const turned = turnMatch(match, 1);
    expect(turned.totals).toEqual([match.totals[1], match.totals[0]]);
    expect(turned.history[0].winner).toBe(result.winner === null ? null : 1 - result.winner);
    expect(turned.history[0].nsScore).toBe(-result.nsScore);
    expect(turnMatch(turned, 3)).toEqual(match);
  });

  it('each player sees only their own cards, then dummy, then everything', () => {
    const { states } = playHand('rubber', 'view');
    const auction = states[1];
    for (const viewer of [0, 1, 2, 3] as Seat[]) {
      const v = viewHand(auction, viewer, ALL);
      // The viewer sits South with their real cards; nobody else's cards are sent.
      expect(v.hand.hands[2]).toEqual(auction.hands[viewer]);
      for (const seat of [0, 1, 3]) expect(v.hand.hands[seat].every((c) => c === HIDDEN_CARD)).toBe(true);
      expect(v.hand.original[0]).toEqual([]);
      expect(v.seen).toEqual([2]);
    }
    const afterLead = states.find((s) => s.phase === 'play' && s.trick!.cards.length === 1 && s.tricks.length === 0);
    if (afterLead) {
      const dummy = ((afterLead.contract!.declarer + 2) % 4) as Seat;
      const defender = ((afterLead.contract!.declarer + 1) % 4) as Seat;
      const v = viewHand(afterLead, defender, ALL);
      const turnedDummy = ((dummy + turnFor(defender)) % 4) as Seat;
      expect(v.seen.sort()).toEqual([2, turnedDummy].sort());
      expect(v.hand.hands[turnedDummy]).toEqual(afterLead.hands[dummy]);
    }
    const done = states[states.length - 1];
    expect(viewHand(done, 1, ALL).seen.length).toBe(4);
  });

  it('the computer takes empty seats, and a person plays for a computer declarer', () => {
    const { states } = playHand('rubber', 'seats');
    const auction = states[0];
    const toCall = seatToAct(auction)!;
    const nobody: Present = [false, false, false, false];
    expect(personToAct(auction, nobody)).toBe(null);
    const one = [false, false, false, false] as [boolean, boolean, boolean, boolean];
    one[toCall] = true;
    expect(personToAct(auction, one)).toBe(toCall);
    expect(viewHand(auction, toCall, one).waitingFor).toBe('you');

    const play = states.find((s) => s.phase === 'play' && s.trick!.cards.length === 0 && s.tricks.length === 1);
    if (!play) return;
    const declarer = play.contract!.declarer;
    const dummy = ((declarer + 2) % 4) as Seat;
    // Only dummy's seat has a person: they play both hands of their side.
    const onlyDummy = [false, false, false, false] as [boolean, boolean, boolean, boolean];
    onlyDummy[dummy] = true;
    const v = viewHand(play, dummy, onlyDummy);
    expect(v.plays.length).toBe(2);
    expect(v.seen.length).toBe(2);
    const leader = seatToAct(play)!;
    expect(personToAct(play, onlyDummy)).toBe(leader === declarer || leader === dummy ? dummy : null);
    // Someone else may not act for a seat that is not theirs.
    const action = computerAction(play, { difficulty: 'beginner', seed: 'x' }).action;
    expect(mayAct(play, ((leader + 1) % 4) as Seat, ALL, action)).toBe(false);
    expect(mayAct(play, leader === dummy ? declarer : leader, ALL, action)).toBe(true);
  });

  it('Minibridge shows everyone’s points but not their cards', () => {
    for (const seed of ['m1', 'm2', 'm3', 'm4']) {
      const { states } = playHand('mini', seed);
      const s = states[0];
      if (s.phase === 'done') continue;
      const v = viewHand(s, 1, ALL);
      expect(v.points.every((p) => typeof p === 'number')).toBe(true);
      expect(v.hand.hands[0].every((c) => c === HIDDEN_CARD)).toBe(true);
      return;
    }
  });

  it('checks options and table codes', () => {
    expect(parseOnlineOptions({ type: 'honeymoon', difficulty: 'expert' }).honeymoonScoring).toBe('easy');
    expect(() => parseOnlineOptions({ type: 'poker', difficulty: 'normal' })).toThrow();
    expect(seatsForPeople('honeymoon')).toEqual([2, 0]);
    expect(isTableCode('ABCD')).toBe(true);
    expect(isTableCode('ABIO')).toBe(false);
    expect(tidyTableCode(' ab-cd ')).toBe('ABCD');
  });
});
