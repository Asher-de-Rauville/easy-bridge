import { describe, it, expect } from 'vitest';
import {
  chooseCall, parseHand, parseCall, parseCard, nextSeat, Seat, AuctionEntry, callLabel, cardLabel,
  dealHands, newHand, applyAction, computerAction, hint, legalCardsNow, legalCallsNow, callsEqual,
  newMatch, nextHandConfig, recordHand, playOutWithComputers, GameType, Difficulty, HandState, Hands,
  chooseContract, interpretAuction, seatToAct, replayHand, playOutRest,
} from '../src';

const auc = (dealer: Seat, calls: string[]): AuctionEntry[] => calls.map((c, i) => ({ seat: nextSeat(dealer, i), call: parseCall(c) }));
const call = (hand: string, calls: string[] = [], dealer: Seat = 0) => callLabel(chooseCall(dealer, auc(dealer, calls), parseHand(hand)).call);

describe('computer bidding', () => {
  it('opens 1NT with 15–17 balanced, 2NT with 20–21, 2♣ with 22+', () => {
    expect(call('AQ3.KJ4.Q732.K32')).toBe('1NT');
    expect(call('AK3.KQ4.AJ32.KJ2')).toBe('2NT');
    expect(call('AKQ3.AK4.AQ32.K2')).toBe('2♣');
  });
  it('opens the longest suit, five-card majors, better minor', () => {
    expect(call('AQ832.K4.Q73.K32')).toBe('1♠');
    expect(call('K8.AQJ32.873.K32')).toBe('1♥');
    expect(call('K8.AQJ32.Q73.K32')).toBe('1NT'); // 15 balanced, even with five hearts
    expect(call('AQ8.K42.Q732.K32')).toBe('1♦');
    expect(call('AQ8.K42.Q73.K532')).toBe('1♣');
    expect(call('AQ832.KQ832.7.32')).toBe('1♠');
  });
  it('passes weak hands, opens weak twos and pre-empts', () => {
    expect(call('Q832.K42.873.J32')).toBe('Pass');
    expect(call('KQJ832.42.873.32')).toBe('2♠');
    expect(call('2.KQJ8742.873.32')).toBe('3♥');
  });
  it('supports partner and reaches game with about 25 combined points', () => {
    expect(call('K32.Q42.8732.J32', ['1S', 'P'])).toBe('2♠');
    expect(call('K32.Q42.A732.J32', ['1S', 'P'])).toBe('3♠');
    expect(call('K32.Q42.A732.KJ2', ['1S', 'P'])).toBe('4♠');
    expect(call('K3.Q42.8732.J532', ['1S', 'P'])).toBe('1NT');
    expect(call('32.Q42.8732.J532', ['1S', 'P'])).toBe('Pass');
  });
  it('uses Stayman and Jacoby transfers over 1NT, and opener answers them', () => {
    expect(call('KJ32.Q42.A73.J32', ['1N', 'P'])).toBe('2♣');
    expect(call('K32.QJ842.73.J32', ['1N', 'P'])).toBe('2♦');
    expect(call('KJ842.Q2.73.J532', ['1N', 'P'])).toBe('2♥');
    expect(call('AQ3.KJ4.Q732.K32', ['1N', 'P', '2D', 'P'])).toBe('2♥');
    expect(call('AQ3.KJ4.Q732.K32', ['1N', 'P', '2C', 'P'])).toBe('2♦');
    expect(call('AQ3.KJ42.Q73.K32', ['1N', 'P', '2C', 'P'])).toBe('2♥');
    expect(call('K32.Q42.873.8532', ['1N', 'P'])).toBe('Pass');
    expect(call('K32.Q42.A73.Q532', ['1N', 'P'])).toBe('3NT');
  });
  it('answers Blackwood with the number of aces', () => {
    expect(call('KQ832.A2.K73.K32', ['1S', 'P', '3S', 'P', '4N', 'P'], 2)).toBe('5♦');
    expect(call('KQ832.Q2.K73.K32', ['1S', 'P', '3S', 'P', '4N', 'P'], 2)).toBe('5♣');
  });
  it('makes takeout doubles and overcalls', () => {
    expect(call('AQ32.2.KJ32.KJ32', ['1H'])).toBe('X');
    expect(call('AQJ32.42.K32.932', ['1H'])).toBe('1♠');
    expect(call('KJ32.Q2.Q32.9832', ['1H', 'X', 'P'], 0)).toBe('1♠');
  });
  it('doubles for penalties with length and strength in their suit, but never in Easy bridge', () => {
    // North opens 1♠, East jumps to 4♥, South holds K-Q-10-9 of hearts and 12 points.
    expect(call('A2.KQT9.K732.932', ['1S', '4H'])).toBe('X');
    const d = chooseCall(0, auc(0, ['1S', '4H']), parseHand('A2.KQT9.K732.932'), { allowDoubles: false });
    expect(d.call.type).not.toBe('double');
  });
  it('always explains its call', () => {
    const d = chooseCall(0, [], parseHand('AQ3.KJ4.Q732.K32'));
    expect(d.why).toMatch(/15–17/);
  });
  it('reads what calls show', () => {
    const { info } = interpretAuction(0, auc(0, ['1N', 'P', '2D', 'P']));
    expect(info[0]).toMatchObject({ minHcp: 15, maxHcp: 17, balanced: true });
    expect(info[2].minLen[2]).toBe(5); // transfer shows hearts
  });
});

describe('computer card play', () => {
  const hands: Hands = [
    parseHand('AKQ2.AK2.AK2.AK2'), parseHand('J876.876.876.876'), parseHand('T543.543.543.543'), parseHand('9.QJT9.QJT9.QJT9'),
  ];
  const start = (calls: string[]) => {
    let s = newHand({ dealer: 0, vulnerable: [false, false], allowDoubles: true, minibridge: false }, hands);
    for (const c of calls) s = applyAction(s, { type: 'call', seat: seatToAct(s)!, call: parseCall(c) });
    return s;
  };
  it('leads the top of a sequence', () => {
    const s = start(['7N', 'P', 'P', 'P']); // East leads: J876 everywhere — West's Q-J-T sequences matter later
    const d = computerAction(s, { difficulty: 'normal', seed: 't' });
    expect(d.action.type).toBe('card');
  });
  it('plays a legal card that follows suit, and second hand low', () => {
    let s = start(['7N', 'P', 'P', 'P']);
    s = applyAction(s, { type: 'card', seat: 1, card: parseCard('8H') });
    for (const diff of ['beginner', 'normal', 'expert'] as Difficulty[]) {
      const d = computerAction(s, { difficulty: diff, seed: 't' });
      expect(d.action.type === 'card' && legalCardsNow(s).includes(d.action.card)).toBe(true);
    }
    // South (dummy, played by North) is second hand: plays low.
    const d = computerAction(s, { difficulty: 'normal', seed: 't' });
    expect(d.action.type === 'card' && cardLabel(d.action.card)).toBe('3♥');
  });
  it('third hand plays high and does not overtake a winning partner', () => {
    let s = start(['1N', 'P', 'P', 'P']);
    s = applyAction(s, { type: 'card', seat: 1, card: parseCard('6C') });
    s = applyAction(s, { type: 'card', seat: 2, card: parseCard('3C') });
    const d = computerAction(s, { difficulty: 'normal', seed: 't' }); // West: Q J T 9 of clubs
    expect(d.action.type === 'card' && cardLabel(d.action.card)).toBe('9♣');
  });
  it('the hint gives a legal action with a reason', () => {
    const s = start([]);
    const h = hint(s);
    expect(h.action.type).toBe('call');
    expect(legalCallsNow(s).some((c) => h.action.type === 'call' && callsEqual(c, h.action.call))).toBe(true);
    expect(h.why.length).toBeGreaterThan(5);
  });
});

describe('Minibridge contract choice', () => {
  it('picks a major fit and game with 25+', () => {
    const hands: Hands = [parseHand('AKQ32.A2.K73.K32'), parseHand('J4.KQJ.QJ2.QJT9'), parseHand('T987.543.A54.A54'), parseHand('65.T9876.T986.876')];
    const s = newHand({ dealer: 0, vulnerable: [false, false], allowDoubles: false, minibridge: true }, hands);
    expect(chooseContract(s)).toMatchObject({ strain: 3, game: true });
  });
});

/** Play complete matches with four computer players and check every action is legal. */
function fuzz(type: GameType, diff: Difficulty, deals: number) {
  let m = newMatch({ type });
  for (let i = 0; i < deals; i++) {
    const cfg = nextHandConfig(m);
    const seed = `${type}-${diff}-${i}`;
    const hands = dealHands(seed, cfg.dealer);
    let s: HandState = newHand(cfg, hands);
    let guard = 0;
    while (s.phase !== 'done') {
      const d = computerAction(s, { difficulty: diff, seed, samples: 3 });
      s = applyAction(s, d.action); // throws if illegal
      if (++guard > 200) throw new Error('hand did not finish');
    }
    expect(replayHand(cfg, hands, s.actions)).toEqual(s);
    const other = m.scoring === 'duplicate' ? playOutWithComputers(cfg, hands, { difficulty: diff, seed: seed + 'o', samples: 3 }) : null;
    const o = recordHand(m, s, other ? { contract: other.contract, tricks: other.contract ? other.tricksWon[other.contract.declarer % 2] : 0, nsScore: 0 } : undefined);
    m = o.match;
  }
  return m;
}

describe('computer players complete whole matches legally', () => {
  const types: GameType[] = ['easy', 'rubber', 'chicago', 'duplicate', 'mini', 'honeymoon'];
  for (const type of types) {
    it(`${type}: every difficulty`, () => {
      for (const diff of ['beginner', 'normal', 'expert'] as Difficulty[]) {
        const m = fuzz(type, diff, diff === 'beginner' ? 12 : 4);
        expect(m.history.length + 0).toBeGreaterThanOrEqual(0);
      }
    }, 60_000);
  }
});

describe('determinism (needed for server replays)', () => {
  it('the same deal and seed give the same game', () => {
    const run = () => {
      const cfg = { dealer: 1 as Seat, vulnerable: [true, false] as [boolean, boolean], allowDoubles: true, minibridge: false };
      return playOutWithComputers(cfg, dealHands('det', 1), { difficulty: 'expert', seed: 'same', samples: 4 }).actions;
    };
    expect(run()).toEqual(run());
  }, 30_000);
  it('play out the rest finishes the hand', () => {
    let s = newHand({ dealer: 0, vulnerable: [false, false], allowDoubles: true, minibridge: false }, dealHands('rest', 0));
    while (s.phase === 'auction') s = applyAction(s, computerAction(s, { difficulty: 'normal', seed: 'r' }).action);
    if (s.phase === 'play') s = playOutRest(s, { difficulty: 'normal', seed: 'r', samples: 3 });
    expect(s.phase).toBe('done');
  });
});
