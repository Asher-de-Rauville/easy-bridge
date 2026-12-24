import { describe, expect, it } from 'vitest';
import {
  HandAction, HandState, SoloCheckError, SoloOptions, applyAction, computerAction, hcp, legalCardsNow, newHand,
  newSoloMatch, parseSoloOptions, prepareSoloHand, replaySoloHand, scoreSoloHand, soloControls, soloOtherTable,
} from '../src';

const opts = (over: Partial<SoloOptions> = {}): SoloOptions => ({ type: 'rubber', difficulty: 'normal', openHands: false, stronger: false, ...over });

/** Play a hand the way the phone does: computers with the server's seed, the player with simple choices. */
function playOut(o: SoloOptions, seed: string, aiSeed: string, human = (s: HandState) => computerAction(s, { difficulty: 'beginner', seed: 'me' }).action) {
  const match = newSoloMatch(o);
  const deal = prepareSoloHand(match, o, seed);
  let s = newHand(deal.config, deal.hands);
  const actions: HandAction[] = [];
  while (s.phase !== 'done') {
    const seat = s.phase === 'auction' ? (s.auction.length + s.config.dealer) % 4
      : s.phase === 'choose' ? s.contract!.declarer
      : (s.trick!.leader + s.trick!.cards.length) % 4;
    const mine = s.phase === 'auction' ? seat === 2 : soloControls(s, seat as 0 | 1 | 2 | 3);
    const a = mine ? human(s) : computerAction(s, { difficulty: o.difficulty, seed: aiSeed }).action;
    actions.push(a);
    s = applyAction(s, a);
  }
  return { match, deal, actions, final: s };
}

describe('solo games checked by the server', () => {
  it('accepts an honest hand and gets the same result', () => {
    for (const seed of ['a', 'b', 'c']) {
      const { deal, actions, final } = playOut(opts(), seed, 'ai-' + seed);
      const replayed = replaySoloHand(deal, actions, 'ai-' + seed, 'normal');
      expect(replayed.tricksWon).toEqual(final.tricksWon);
      expect(replayed.contract).toEqual(final.contract);
    }
  });

  it('works for every type of bridge', () => {
    for (const type of ['easy', 'rubber', 'chicago', 'duplicate', 'mini', 'honeymoon'] as const) {
      const o = opts({ type, difficulty: 'beginner' });
      const { deal, actions } = playOut(o, 'seed-' + type, 'ai');
      expect(() => replaySoloHand(deal, actions, 'ai', 'beginner')).not.toThrow();
    }
  });

  it('rejects a computer move the computer would not make', () => {
    const { deal, actions } = playOut(opts(), 'x1', 'ai');
    // Find a card played by East or West and swap it for another legal card.
    let s = newHand(deal.config, deal.hands);
    for (let i = 0; i < actions.length; i++) {
      const a = actions[i];
      if (a.type === 'card' && (a.seat === 1 || a.seat === 3)) {
        const other = legalCardsNow(s).find((c) => c !== a.card);
        if (other !== undefined) {
          const forged = [...actions.slice(0, i), { ...a, card: other }, ...actions.slice(i + 1)];
          try {
            replaySoloHand(deal, forged, 'ai', 'normal');
            throw new Error('should have been rejected');
          } catch (e) {
            expect(e).toBeInstanceOf(SoloCheckError);
            expect((e as SoloCheckError).code).toBe('computer-mismatch');
            expect((e as SoloCheckError).at).toBe(i);
          }
          return;
        }
      }
      s = applyAction(s, a);
    }
    throw new Error('no computer card with a choice found');
  });

  it('rejects an illegal move and an unfinished hand', () => {
    const { deal, actions } = playOut(opts(), 'x2', 'ai');
    const firstCard = actions.findIndex((a) => a.type === 'card');
    const bad = [...actions];
    const a = bad[firstCard] as HandAction & { type: 'card' };
    const notHeld = [...Array(52).keys()].find((c) => !deal.hands[a.seat].includes(c))!;
    bad[firstCard] = { ...a, card: notHeld };
    expect(() => replaySoloHand(deal, bad, 'ai', 'normal', 0)).toThrow(/illegal-move/);
    expect(() => replaySoloHand(deal, actions.slice(0, -1), 'ai', 'normal')).toThrow(/not-finished/);
    expect(() => replaySoloHand(deal, [...actions, actions[actions.length - 1]], 'ai', 'normal')).toThrow(/too-long/);
  });

  it('scores the hand and gives XP only outside practice', () => {
    const { match, actions, deal } = playOut(opts({ type: 'easy' }), 'x3', 'ai');
    const s = replaySoloHand(deal, actions, 'ai', 'normal');
    const real = scoreSoloHand(match, s, false);
    const practice = scoreSoloHand(match, s, true);
    if (real.result) {
      expect(real.xp!.total).toBeGreaterThanOrEqual(10);
      expect(practice.xp).toBeNull();
      expect(practice.result).toEqual(real.result);
    }
  });

  it('plays the Duplicate other table the same way every time', () => {
    const o = opts({ type: 'duplicate' });
    const deal = prepareSoloHand(newSoloMatch(o), o, 'dup');
    expect(soloOtherTable(deal, 'ai', 'expert')).toEqual(soloOtherTable(deal, 'ai', 'expert'));
  });

  it('gives your side the stronger cards when asked', () => {
    for (const seed of ['s1', 's2', 's3', 's4', 's5']) {
      const o = opts({ stronger: true });
      const { hands } = prepareSoloHand(newSoloMatch(o), o, seed);
      expect(hcp(hands[0]) + hcp(hands[2])).toBeGreaterThanOrEqual(hcp(hands[1]) + hcp(hands[3]));
    }
  });

  it('checks options sent to the server', () => {
    expect(() => parseSoloOptions({ type: 'poker', difficulty: 'normal' })).toThrow();
    expect(() => parseSoloOptions({ type: 'easy', difficulty: 'godlike' })).toThrow();
    expect(parseSoloOptions({ type: 'easy', difficulty: 'expert', openHands: 'yes' })).toEqual({ type: 'easy', difficulty: 'expert', openHands: false, stronger: false });
    expect(parseSoloOptions({ type: 'honeymoon', difficulty: 'normal', honeymoonScoring: 'mini' }).honeymoonScoring).toBe('easy');
  });
});
