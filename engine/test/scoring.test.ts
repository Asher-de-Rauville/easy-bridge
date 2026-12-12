import { describe, it, expect } from 'vitest';
import {
  scoreContract, duplicateScore, trickValue, undertrickPenalty, toImps, boardDealer, boardVulnerability,
  chicagoVulnerability, honours, parseHand, Contract, Strain, NT, SPADES, HEARTS, DIAMONDS, CLUBS,
  newMatch, nextHandConfig, recordHand, MatchState, HandState, newHand, applyAction, seatToAct, parseCall,
  Hands, legalCards, xpForHand, levelForXp, xpForLevel, levelProgress, HandResult, Seat,
} from '../src';

const C = (level: number, strain: Strain, doubled: 0 | 1 | 2 = 0, declarer: Seat = 0): Contract => ({ level, strain, declarer, doubled });

describe('trick values', () => {
  it('minors 20, majors 30, NT 40 for the first trick then 30', () => {
    expect(trickValue(CLUBS, 1)).toBe(20);
    expect(trickValue(DIAMONDS, 5)).toBe(100);
    expect(trickValue(HEARTS, 2)).toBe(60);
    expect(trickValue(SPADES, 4)).toBe(120);
    expect(trickValue(NT, 1)).toBe(40);
    expect(trickValue(NT, 3)).toBe(100);
    expect(trickValue(NT, 7)).toBe(220);
  });
  it('doubled ×2, redoubled ×4', () => {
    expect(scoreContract(C(2, HEARTS, 1), 8, false).trickPoints).toBe(120);
    expect(scoreContract(C(1, CLUBS, 2), 7, false).trickPoints).toBe(80);
    expect(scoreContract(C(1, NT, 1), 7, false).trickPoints).toBe(80);
  });
});

describe('overtricks', () => {
  it('undoubled: trick value', () => {
    expect(scoreContract(C(2, CLUBS), 10, false).overtrickPoints).toBe(40);
    expect(scoreContract(C(2, SPADES), 10, true).overtrickPoints).toBe(60);
    expect(scoreContract(C(1, NT), 9, false).overtrickPoints).toBe(60);
  });
  it('doubled 100 / 200 each, redoubled 200 / 400 each', () => {
    expect(scoreContract(C(2, CLUBS, 1), 10, false).overtrickPoints).toBe(200);
    expect(scoreContract(C(2, CLUBS, 1), 10, true).overtrickPoints).toBe(400);
    expect(scoreContract(C(2, CLUBS, 2), 9, false).overtrickPoints).toBe(200);
    expect(scoreContract(C(2, CLUBS, 2), 9, true).overtrickPoints).toBe(400);
  });
});

describe('undertricks', () => {
  it('undoubled: 50 each not vulnerable, 100 each vulnerable', () => {
    for (let d = 1; d <= 13; d++) {
      expect(undertrickPenalty(d, false, 0)).toBe(50 * d);
      expect(undertrickPenalty(d, true, 0)).toBe(100 * d);
    }
  });
  it('doubled, not vulnerable: 100, 200, 200, then 300 each', () => {
    expect([1, 2, 3, 4, 5, 6, 13].map((d) => undertrickPenalty(d, false, 1))).toEqual([100, 300, 500, 800, 1100, 1400, 3500]);
  });
  it('doubled, vulnerable: 200, then 300 each', () => {
    expect([1, 2, 3, 4, 5, 13].map((d) => undertrickPenalty(d, true, 1))).toEqual([200, 500, 800, 1100, 1400, 3800]);
  });
  it('redoubled: twice the doubled penalty', () => {
    expect([1, 2, 3, 4].map((d) => undertrickPenalty(d, false, 2))).toEqual([200, 600, 1000, 1600]);
    expect([1, 2, 3, 4].map((d) => undertrickPenalty(d, true, 2))).toEqual([400, 1000, 1600, 2200]);
  });
  it('shows up in scoreContract', () => {
    const r = scoreContract(C(4, SPADES, 1), 7, true);
    expect(r).toMatchObject({ made: false, overUnder: -3, undertrickPoints: 800, trickPoints: 0 });
  });
});

describe('bonuses', () => {
  it('insult 50 doubled, 100 redoubled', () => {
    expect(scoreContract(C(1, CLUBS, 1), 7, false).insult).toBe(50);
    expect(scoreContract(C(1, CLUBS, 2), 7, false).insult).toBe(100);
    expect(scoreContract(C(1, CLUBS), 7, false).insult).toBe(0);
  });
  it('slams: small 500 / 750, grand 1000 / 1500', () => {
    expect(scoreContract(C(6, HEARTS), 12, false).slamBonus).toBe(500);
    expect(scoreContract(C(6, HEARTS), 12, true).slamBonus).toBe(750);
    expect(scoreContract(C(7, NT), 13, false).slamBonus).toBe(1000);
    expect(scoreContract(C(7, NT), 13, true).slamBonus).toBe(1500);
    expect(scoreContract(C(5, CLUBS), 13, true).slamBonus).toBe(0); // overtricks don't make a slam
  });
  it('game 300 / 500 and part-score 50', () => {
    expect(duplicateScore(C(3, NT), 9, false)).toBe(400);
    expect(duplicateScore(C(3, NT), 9, true)).toBe(600);
    expect(duplicateScore(C(2, SPADES), 8, false)).toBe(110);
    expect(duplicateScore(C(2, HEARTS, 1), 8, false)).toBe(470); // doubled into game: 120 + 50 + 300
  });
});

describe('well-known scores', () => {
  const cases: [Contract, number, boolean, number][] = [
    [C(1, NT), 7, false, 90],
    [C(2, CLUBS), 8, false, 90],
    [C(4, SPADES), 10, false, 420],
    [C(4, HEARTS), 11, true, 650],
    [C(3, NT), 10, true, 630],
    [C(5, DIAMONDS), 11, false, 400],
    [C(6, SPADES), 12, false, 980],
    [C(6, NT), 12, true, 1440],
    [C(7, NT), 13, true, 2220],
    [C(7, CLUBS), 13, false, 1440],
    [C(6, HEARTS, 1), 12, false, 1210],
    [C(1, CLUBS, 2), 7, false, 230],
    [C(1, NT, 1), 8, true, 380],
    [C(4, SPADES, 1), 9, true, -200],
    [C(2, SPADES, 1), 5, true, -800],
    [C(3, NT), 6, false, -150],
    [C(1, NT, 2), 6, false, -200],
    [C(7, NT, 2), 0, true, -7600],
  ];
  it.each(cases)('%o making %i (vul %s) = %i', (c, tricks, vul, expected) => {
    expect(duplicateScore(c, tricks, vul)).toBe(expected);
  });
});

describe('IMPs', () => {
  it('follows the standard IMP table', () => {
    const pts = [0, 10, 20, 40, 50, 80, 90, 120, 130, 160, 170, 210, 220, 260, 270, 310, 320, 360, 370, 420, 430, 490, 500, 590, 600, 740, 750, 890, 900, 1090, 1100, 1290, 1300, 1490, 1500, 1740, 1750, 1990, 2000, 2240, 2250, 2490, 2500, 2990, 3000, 3490, 3500, 3990, 4000, 7600];
    const imps = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15, 16, 16, 17, 17, 18, 18, 19, 19, 20, 20, 21, 21, 22, 22, 23, 23, 24, 24];
    expect(pts.map(toImps)).toEqual(imps);
    expect(toImps(-620)).toBe(-12);
  });
});

describe('vulnerability and dealer cycles', () => {
  it('duplicate: the standard 16-board cycle', () => {
    const v = (b: number) => { const [ns, ew] = boardVulnerability(b); return ns && ew ? 'Both' : ns ? 'NS' : ew ? 'EW' : 'None'; };
    expect([...Array(16)].map((_, i) => v(i + 1))).toEqual([
      'None', 'NS', 'EW', 'Both', 'NS', 'EW', 'Both', 'None', 'EW', 'Both', 'None', 'NS', 'Both', 'None', 'NS', 'EW',
    ]);
    expect(v(17)).toBe('None');
    expect([1, 2, 3, 4, 5, 16].map(boardDealer)).toEqual([0, 1, 2, 3, 0, 3]);
  });
  it('Chicago: none, dealer’s side, dealer’s side, both', () => {
    expect(chicagoVulnerability(1, 0)).toEqual([false, false]);
    expect(chicagoVulnerability(2, 1)).toEqual([false, true]);
    expect(chicagoVulnerability(3, 2)).toEqual([true, false]);
    expect(chicagoVulnerability(4, 3)).toEqual([true, true]);
  });
});

describe('honours (rubber bridge)', () => {
  const rest = (h: string) => parseHand(h);
  it('4 trump honours in one hand = 100, all 5 = 150, 4 aces at NT = 150', () => {
    const base = [rest('AKQJ.2.2.2'), rest('-.-.-.-'), rest('-.-.-.-'), rest('-.-.-.-')];
    expect(honours(SPADES, base)).toMatchObject({ side: 0, points: 100 });
    expect(honours(SPADES, [rest('AKQJT.-.-.-'), [], [], []])).toMatchObject({ points: 150 });
    expect(honours(NT, [[], rest('A.A.A.A'), [], []])).toMatchObject({ side: 1, points: 150 });
    expect(honours(HEARTS, base)).toBeNull();
    expect(honours(NT, base)).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------
// Match flows: build finished hands with a chosen contract and number of tricks.
// ---------------------------------------------------------------------------------------------

/** Cards dealt round-robin: honours are spread so no one holds four. */
const plain: Hands = [0, 1, 2, 3].map((p) => [...Array(52).keys()].filter((c) => c % 4 === p)) as Hands;
/** Each player holds a whole suit (for the honours test). */
const deal: Hands = [parseHand('AKQJT98765432.-.-.-'), parseHand('-.AKQJT98765432.-.-'), parseHand('-.-.AKQJT98765432.-'), parseHand('-.-.-.AKQJT98765432')];

/** Finished hand: contract by `declarer` taking exactly `tricks` (other tricks to defenders). */
function finished(m: MatchState, contract: string | null, declarer: Seat, tricks: number, dbl: 0 | 1 | 2 = 0, hands: Hands = plain): HandState {
  const cfg = nextHandConfig(m);
  let s = newHand(cfg, hands);
  if (cfg.minibridge) throw new Error('not for minibridge');
  if (!contract) {
    for (let i = 0; i < 4; i++) s = applyAction(s, { type: 'call', seat: seatToAct(s)!, call: { type: 'pass' } });
    return s;
  }
  // Pass round to declarer, bid, optionally double/redouble, then three passes.
  while (seatToAct(s) !== declarer) s = applyAction(s, { type: 'call', seat: seatToAct(s)!, call: { type: 'pass' } });
  s = applyAction(s, { type: 'call', seat: declarer, call: parseCall(contract) });
  if (dbl >= 1) s = applyAction(s, { type: 'call', seat: seatToAct(s)!, call: { type: 'double' } });
  if (dbl === 2) s = applyAction(s, { type: 'call', seat: seatToAct(s)!, call: { type: 'redouble' } });
  while (s.phase === 'auction') s = applyAction(s, { type: 'call', seat: seatToAct(s)!, call: { type: 'pass' } });
  // Fake the play result directly (the rules of play are tested elsewhere).
  const side = declarer % 2;
  s = { ...s, phase: 'done', trick: null, tricksWon: side === 0 ? [tricks, 13 - tricks] : [13 - tricks, tricks] };
  return s;
}

const kinds = (r: HandResult) => r.entries.map((e) => `${e.side}:${e.kind}:${e.points}`);

describe('Easy bridge', () => {
  it('scores each hand with game/part-score bonuses, no vulnerability, no doubles', () => {
    let m = newMatch({ type: 'easy' });
    const cfg = nextHandConfig(m);
    expect(cfg.allowDoubles).toBe(false);
    expect(cfg.vulnerable).toEqual([false, false]);
    let o = recordHand(m, finished(m, '4S', 0, 11));
    expect(o.result!.handPoints).toEqual([450, 0]);
    expect(o.result!.winner).toBe(0);
    m = o.match;
    expect(m.dealer).toBe(1);
    o = recordHand(m, finished(m, '3NT', 1, 7));
    expect(o.result!.handPoints).toEqual([100, 0]);
    expect(o.match.totals).toEqual([550, 0]);
  });
  it('redeals a passed-out hand without scoring it', () => {
    const m = newMatch({ type: 'easy' });
    const o = recordHand(m, finished(m, null, 0, 0));
    expect(o.result).toBeNull();
    expect(o.match.dealer).toBe(1);
    expect(o.match.handsPlayed).toBe(0);
  });
});

describe('Rubber bridge', () => {
  it('trick points below the line; game at 100; vulnerable after a game; 700 for 2–0', () => {
    let m = newMatch({ type: 'rubber' });
    let o = recordHand(m, finished(m, '2S', 0, 9)); // 60 below + 30 above
    expect(kinds(o.result!)).toEqual(['0:contract:60', '0:overtricks:30']);
    m = o.match;
    expect(m.rubber.below).toEqual([60, 0]);
    o = recordHand(m, finished(m, '2H', 2, 8)); // 60 more → game
    m = o.match;
    expect(m.rubber.games).toEqual([1, 0]);
    expect(m.rubber.below).toEqual([0, 0]);
    expect(nextHandConfig(m).vulnerable).toEqual([true, false]);
    o = recordHand(m, finished(m, '3NT', 0, 9));
    expect(kinds(o.result!)).toEqual(['0:contract:100', '0:rubber:700']);
    expect(o.result!.completed).toMatchObject({ kind: 'rubber', number: 1 });
    expect(o.result!.completed!.totals).toEqual([60 + 30 + 60 + 100 + 700, 0]);
    expect(o.match.rubber).toMatchObject({ games: [0, 0], number: 2 });
  });
  it('500 for a 2–1 rubber; an opponent’s game wipes a part-score', () => {
    let m = newMatch({ type: 'rubber' });
    m = recordHand(m, finished(m, '4H', 0, 10)).match; // NS game
    m = recordHand(m, finished(m, '2C', 1, 8)).match; // EW 40 part
    m = recordHand(m, finished(m, '4S', 0, 9)).match; // NS down 1 vul: EW +100 above
    expect(m.rubber.below).toEqual([0, 40]);
    m = recordHand(m, finished(m, '3NT', 1, 9)).match; // EW game
    expect(m.rubber.games).toEqual([1, 1]);
    expect(nextHandConfig(m).vulnerable).toEqual([true, true]);
    const o = recordHand(m, finished(m, '5D', 2, 11));
    expect(kinds(o.result!)).toEqual(['0:contract:100', '0:rubber:500']);
  });
  it('doubled part-score can make game; insult and doubled overtricks go above', () => {
    const m = newMatch({ type: 'rubber' });
    const o = recordHand(m, finished(m, '2H', 0, 9, 1));
    expect(kinds(o.result!)).toEqual(['0:contract:120', '0:overtricks:100', '0:insult:50']);
    expect(o.match.rubber.games).toEqual([1, 0]);
  });
  it('slam bonus, undertricks to the defenders', () => {
    const m = newMatch({ type: 'rubber' });
    let o = recordHand(m, finished(m, '6NT', 0, 12));
    expect(kinds(o.result!)).toContain('0:slam:500');
    o = recordHand(m, finished(m, '4S', 0, 7, 1));
    expect(kinds(o.result!)).toEqual(['1:undertricks:500']);
  });
  it('honours count for whoever holds them, defenders included', () => {
    const m = newMatch({ type: 'rubber' });
    // East holds all the hearts: 5 honours = 150 to East–West even though North–South declare.
    const o = recordHand(m, finished(m, '1H', 0, 2, 0, deal));
    expect(kinds(o.result!)).toContain('1:honours:150');
  });
});

describe('Chicago', () => {
  it('four deals with set vulnerability; part-scores carry; game 300/500; +100 unconverted after deal 4', () => {
    let m = newMatch({ type: 'chicago' });
    expect(nextHandConfig(m)).toMatchObject({ dealer: 0, vulnerable: [false, false], chicagoDeal: 1 });
    let o = recordHand(m, finished(m, '2S', 0, 8)); // 60 part, no bonus
    expect(kinds(o.result!)).toEqual(['0:contract:60']);
    m = o.match;
    expect(nextHandConfig(m)).toMatchObject({ dealer: 1, vulnerable: [false, true], chicagoDeal: 2 });
    o = recordHand(m, finished(m, '2D', 0, 8)); // 40 more → game, NS not vul on deal 2 → 300
    expect(kinds(o.result!)).toEqual(['0:contract:40', '0:game:300']);
    m = o.match;
    expect(nextHandConfig(m)).toMatchObject({ dealer: 2, vulnerable: [true, false], chicagoDeal: 3 });
    o = recordHand(m, finished(m, '4H', 0, 10)); // vulnerable game 500
    expect(kinds(o.result!)).toEqual(['0:contract:120', '0:game:500']);
    m = o.match;
    expect(nextHandConfig(m)).toMatchObject({ dealer: 3, vulnerable: [true, true], chicagoDeal: 4 });
    o = recordHand(m, finished(m, '1C', 1, 7)); // EW part-score 20 on deal 4 → +100
    expect(kinds(o.result!)).toEqual(['1:contract:20', '1:unfinished-part-score:100']);
    expect(o.result!.completed).toMatchObject({ kind: 'round', number: 1 });
    expect(o.match.chicago).toMatchObject({ deal: 1, round: 2, below: [0, 0] });
  });
  it('a passed-out deal is redealt by the same dealer', () => {
    const m = newMatch({ type: 'chicago' });
    const o = recordHand(m, finished(m, null, 0, 0));
    expect(o.result).toBeNull();
    expect(o.match.dealer).toBe(0);
    expect(o.match.chicago.deal).toBe(1);
  });
});

describe('Duplicate', () => {
  it('scores the difference with the other table in IMPs', () => {
    let m = newMatch({ type: 'duplicate' });
    expect(nextHandConfig(m)).toMatchObject({ board: 1, dealer: 0, vulnerable: [false, false] });
    const o = recordHand(m, finished(m, '4S', 0, 10), { contract: C(2, SPADES), tricks: 10, nsScore: 170 });
    expect(o.result!.nsScore).toBe(420);
    expect(o.result!.imps).toBe(6); // 250 → 6 IMPs
    expect(o.result!.winner).toBe(0);
    m = o.match;
    expect(m.imps).toEqual([6, 0]);
    expect(nextHandConfig(m)).toMatchObject({ board: 2, dealer: 1, vulnerable: [true, false] });
  });
  it('a passed-out board scores 0 and is still compared', () => {
    const m = newMatch({ type: 'duplicate' });
    const o = recordHand(m, finished(m, null, 0, 0), { contract: C(1, NT), tricks: 6, nsScore: -50 });
    expect(o.result!.nsScore).toBe(0);
    expect(o.result!.imps).toBe(2);
  });
  it('equal results score 0 IMPs and nobody wins the board', () => {
    const m = newMatch({ type: 'duplicate' });
    const o = recordHand(m, finished(m, '3NT', 1, 9), { contract: C(3, NT, 0, 1), tricks: 9, nsScore: -400 });
    expect(o.result!.imps).toBe(0);
    expect(o.result!.winner).toBeNull();
  });
});

describe('Bridge for two', () => {
  it('uses the chosen scoring (Easy by default)', () => {
    expect(newMatch({ type: 'honeymoon' }).scoring).toBe('easy');
    expect(newMatch({ type: 'honeymoon', honeymoonScoring: 'rubber' }).scoring).toBe('rubber');
  });
});

describe('XP and levels', () => {
  const res = (over: Partial<HandResult>): HandResult => ({
    handNumber: 1, dealer: 0, vulnerable: [false, false], contract: C(4, SPADES), tricks: 10,
    score: scoreContract(C(4, SPADES), 10, false), entries: [], handPoints: [420, 0], nsScore: 420, winner: 0, ...over,
  });
  it('+10 played, +15 won, +5 for making your own contract, +25 for a slam', () => {
    expect(xpForHand(res({}), 0).total).toBe(30);
    expect(xpForHand(res({}), 1).total).toBe(10);
    const slam = res({ contract: C(6, NT, 0, 2), score: scoreContract(C(6, NT), 12, false) });
    expect(xpForHand(slam, 0).total).toBe(55);
    const down = res({ score: scoreContract(C(4, SPADES), 9, false), winner: 1 });
    expect(xpForHand(down, 1).total).toBe(25); // defenders won the hand, didn't declare
  });
  it('level = floor(sqrt(XP / 40)) + 1', () => {
    expect([0, 39, 40, 159, 160, 360, 1000].map(levelForXp)).toEqual([1, 1, 2, 2, 3, 4, 6]);
    expect(xpForLevel(3)).toBe(160);
    expect(levelProgress(100)).toMatchObject({ level: 2, from: 40, to: 160, fraction: 0.5 });
  });
});

export const _keep = legalCards;
