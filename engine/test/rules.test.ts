import { describe, it, expect } from 'vitest';
import {
  parseCard, parseHand, cardLabel, cardName, hcp, sortHand, handColumns, suitOf, isBalanced,
  dealHands, PASS, DOUBLE, REDOUBLE, bid, parseCall, checkCall, legalCalls, isAuctionComplete, isPassedOut,
  finalContract, AuctionEntry, Seat, Call, nextSeat, beats, trickWinner, legalCards,
  newHand, applyAction, IllegalAction, replayHand, seatToAct, controllerOf, isDummyVisible, visibleSeats,
  HandConfig, auctionGrid, NT, SPADES, HEARTS, CLUBS, DIAMONDS, Hands,
} from '../src';

const auction = (dealer: Seat, calls: string[]): AuctionEntry[] =>
  calls.map((c, i) => ({ seat: nextSeat(dealer, i), call: parseCall(c) }));

const cfg = (over: Partial<HandConfig> = {}): HandConfig => ({ dealer: 0, vulnerable: [false, false], allowDoubles: true, minibridge: false, ...over });

describe('cards', () => {
  it('parses and labels cards', () => {
    expect(cardLabel(parseCard('AS'))).toBe('A♠');
    expect(cardLabel(parseCard('10h'))).toBe('10♥');
    expect(cardLabel(parseCard('TD'))).toBe('10♦');
    expect(cardName(parseCard('QC'))).toBe('Queen of clubs');
  });
  it('counts high-card points: A4 K3 Q2 J1, 40 in the pack', () => {
    expect(hcp(parseHand('AKQJ.-.-.-'))).toBe(10);
    expect(hcp(Array.from({ length: 52 }, (_, i) => i))).toBe(40);
  });
  it('recognises balanced hands', () => {
    expect(isBalanced(parseHand('AK2.QJ3.K432.Q32'))).toBe(true);
    expect(isBalanced(parseHand('AK32.QJ3.K4322.2'))).toBe(false);
    expect(isBalanced(parseHand('AK.QJ.K4322.Q432'))).toBe(false);
  });
  it('sorts by suit alternating colours, trumps first once there is a contract', () => {
    const h = parseHand('A2.K3.Q4.J5');
    expect(sortHand(h).map(cardLabel)).toEqual(['A♠', '2♠', 'K♥', '3♥', 'J♣', '5♣', 'Q♦', '4♦']);
    expect(sortHand(h, DIAMONDS).map(cardLabel)[0]).toBe('Q♦');
    const cols = handColumns(h, HEARTS);
    expect(cols.map((c) => c.suit)).toEqual([HEARTS, SPADES, DIAMONDS, CLUBS]);
  });
});

describe('the deal', () => {
  it('gives 13 cards to each player from a 52-card deck, no duplicates', () => {
    const hands = dealHands('seed-1', 0);
    expect(hands.every((h) => h.length === 13)).toBe(true);
    expect(new Set(hands.flat()).size).toBe(52);
  });
  it('is repeatable from the same seed and different for another seed', () => {
    expect(dealHands('abc', 1)).toEqual(dealHands('abc', 1));
    expect(dealHands('abc', 1)).not.toEqual(dealHands('abd', 1));
  });
  it('deals one at a time clockwise starting at dealer’s left', () => {
    // The dealer's left-hand opponent receives the same cards whoever the dealer is.
    const a = dealHands('x', 0);
    const b = dealHands('x', 2);
    expect(b[3]).toEqual(a[1]);
    expect(b[2]).toEqual(a[0]);
  });
  it('can give a side the stronger cards (practice option)', () => {
    for (let i = 0; i < 50; i++) {
      const h = dealHands('p' + i, 0, { strongerFor: 0 });
      expect(hcp(h[0]) + hcp(h[2])).toBeGreaterThanOrEqual(20);
    }
  });
});

describe('bidding legality', () => {
  it('needs each bid to be higher: level first, then suit rank ♣ < ♦ < ♥ < ♠ < NT', () => {
    const a = auction(0, ['1H']);
    expect(checkCall(0, a, 1, bid(1, SPADES))).toBeNull();
    expect(checkCall(0, a, 1, bid(1, NT))).toBeNull();
    expect(checkCall(0, a, 1, bid(1, DIAMONDS))).toBe('insufficient-bid');
    expect(checkCall(0, a, 1, bid(1, HEARTS))).toBe('insufficient-bid');
    expect(checkCall(0, a, 1, bid(2, CLUBS))).toBeNull();
  });
  it('only lets the right player call', () => {
    expect(checkCall(0, [], 1, PASS)).toBe('not-your-turn');
    expect(checkCall(2, [], 2, PASS)).toBeNull();
  });
  it('allows Double only of an opponent’s bid', () => {
    expect(checkCall(0, [], 0, DOUBLE)).toBe('cannot-double');
    expect(checkCall(0, auction(0, ['1H']), 1, DOUBLE)).toBeNull();
    // Partner's bid: North opens, East passes, South may not double
    expect(checkCall(0, auction(0, ['1H', 'P']), 2, DOUBLE)).toBe('cannot-double');
    // Opponent's bid after two passes: still fine
    expect(checkCall(0, auction(0, ['1H', 'P', 'P']), 3, DOUBLE)).toBeNull();
    // Not twice
    expect(checkCall(0, auction(0, ['1H', 'X', 'P']), 3, DOUBLE)).toBe('cannot-double');
  });
  it('allows Redouble only of an opponent’s double', () => {
    expect(checkCall(0, auction(0, ['1H']), 1, REDOUBLE)).toBe('cannot-redouble');
    expect(checkCall(0, auction(0, ['1H', 'X']), 2, REDOUBLE)).toBeNull();
    expect(checkCall(0, auction(0, ['1H', 'X', 'P', 'P']), 0, REDOUBLE)).toBeNull();
    expect(checkCall(0, auction(0, ['1H', 'X', 'P']), 3, REDOUBLE)).toBe('cannot-redouble');
    expect(checkCall(0, auction(0, ['1H', 'X', 'XX']), 3, REDOUBLE)).toBe('cannot-redouble');
  });
  it('refuses doubles where the game has none (Easy bridge, Minibridge)', () => {
    expect(checkCall(0, auction(0, ['1H']), 1, DOUBLE, false)).toBe('doubles-not-allowed');
  });
  it('lists the legal calls', () => {
    expect(legalCalls(0, []).length).toBe(36);
    const l = legalCalls(0, auction(0, ['7S']));
    expect(l).toEqual([PASS, DOUBLE, bid(7, NT)]);
    expect(legalCalls(0, auction(0, ['P', 'P', 'P', 'P']))).toEqual([]);
  });
  it('ends after three passes following a bid; four passes is passed out', () => {
    expect(isAuctionComplete(auction(0, ['1H', 'P', 'P']))).toBe(false);
    expect(isAuctionComplete(auction(0, ['1H', 'P', 'P', 'P']))).toBe(true);
    expect(isAuctionComplete(auction(0, ['P', 'P', 'P']))).toBe(false);
    expect(isAuctionComplete(auction(0, ['P', 'P', 'P', 'P']))).toBe(true);
    expect(isPassedOut(auction(0, ['P', 'P', 'P', 'P']))).toBe(true);
    expect(isAuctionComplete(auction(0, ['P', 'P', 'P', '1C', 'P', 'P', 'P']))).toBe(true);
    expect(checkCall(0, auction(0, ['1H', 'P', 'P', 'P']), 0, PASS)).toBe('auction-over');
  });
  it('makes the first player of the winning side to name the strain declarer', () => {
    // N 1♥, S 2♥, N 4♥: North declares
    let c = finalContract(auction(0, ['1H', 'P', '2H', 'P', '4H', 'P', 'P', 'P']))!;
    expect(c).toEqual({ level: 4, strain: HEARTS, declarer: 0, doubled: 0 });
    // N 1♣, S 1♥, N 2♥, S 4♥: South named hearts first
    c = finalContract(auction(0, ['1C', 'P', '1H', 'P', '2H', 'P', '4H', 'P', 'P', 'P']))!;
    expect(c.declarer).toBe(2);
    // East names spades first, West bids game: East declares
    c = finalContract(auction(0, ['1H', '1S', 'P', '4S', 'P', 'P', 'P']))!;
    expect(c.declarer).toBe(1);
  });
  it('records doubles and redoubles, and a new bid clears them', () => {
    expect(finalContract(auction(0, ['1H', 'X', 'P', 'P', 'P']))!.doubled).toBe(1);
    expect(finalContract(auction(0, ['1H', 'X', 'XX', 'P', 'P', 'P']))!.doubled).toBe(2);
    expect(finalContract(auction(0, ['1H', 'X', '2H', 'P', 'P', 'P']))!.doubled).toBe(0);
  });
  it('lays the auction out in four columns', () => {
    const g = auctionGrid(1, auction(1, ['1S', 'P', '2S', 'P', 'P', 'P']));
    expect(g[0][0]).toBeNull(); // W
    expect(g[0][1]).toBeNull(); // N
    expect(g[0][2]!.call).toEqual(bid(1, SPADES)); // E
    expect(g.length).toBe(2);
  });
});

describe('tricks', () => {
  const c = (t: string) => parseCard(t);
  it('highest card of the suit led wins; other suits don’t', () => {
    const t = [{ seat: 0 as Seat, card: c('5H') }, { seat: 1 as Seat, card: c('AS') }, { seat: 2 as Seat, card: c('KH') }, { seat: 3 as Seat, card: c('2H') }];
    expect(trickWinner(t, NT)).toBe(2);
    expect(trickWinner(t, DIAMONDS)).toBe(2);
  });
  it('trumps beat other suits, and the highest trump wins', () => {
    const t = [{ seat: 0 as Seat, card: c('AH') }, { seat: 1 as Seat, card: c('2S') }, { seat: 2 as Seat, card: c('KH') }, { seat: 3 as Seat, card: c('3S') }];
    expect(trickWinner(t, SPADES)).toBe(3);
    expect(trickWinner(t, HEARTS)).toBe(0);
    expect(beats(c('2S'), c('AH'), SPADES)).toBe(true);
    expect(beats(c('2S'), c('AH'), NT)).toBe(false);
  });
  it('must follow suit when able', () => {
    const hand = parseHand('A2.K3.-.-');
    const trick = [{ seat: 0 as Seat, card: c('5H') }];
    expect(legalCards(hand, trick).map(cardLabel).sort()).toEqual(['3♥', 'K♥']);
    expect(legalCards(hand, [{ seat: 0 as Seat, card: c('5D') }]).length).toBe(4);
    expect(legalCards(hand, []).length).toBe(4);
  });
});

/** A fixed deal: North has all spades, East all hearts, South diamonds, West clubs. */
const suitDeal: Hands = [
  parseHand('AKQJT98765432.-.-.-'),
  parseHand('-.AKQJT98765432.-.-'),
  parseHand('-.-.AKQJT98765432.-'),
  parseHand('-.-.-.AKQJT98765432'),
];

describe('a whole hand', () => {
  it('runs auction → play → done, opening lead from declarer’s left, winner leads next', () => {
    let s = newHand(cfg(), suitDeal);
    for (const call of ['1S', 'P', 'P', 'P']) s = applyAction(s, { type: 'call', seat: seatToAct(s)!, call: parseCall(call) });
    expect(s.phase).toBe('play');
    expect(s.contract).toEqual({ level: 1, strain: SPADES, declarer: 0, doubled: 0 });
    expect(seatToAct(s)).toBe(1); // East leads
    expect(isDummyVisible(s)).toBe(false);
    expect(visibleSeats(s, 1)).toEqual([1]);
    s = applyAction(s, { type: 'card', seat: 1, card: parseCard('AH') });
    expect(isDummyVisible(s)).toBe(true);
    expect(visibleSeats(s, 1)).toEqual([1, 2]);
    expect(controllerOf(s, 2)).toBe(0); // declarer plays dummy
    s = applyAction(s, { type: 'card', seat: 2, card: parseCard('2D') });
    s = applyAction(s, { type: 'card', seat: 3, card: parseCard('2C') });
    s = applyAction(s, { type: 'card', seat: 0, card: parseCard('2S') });
    expect(s.tricks[0].winner).toBe(0); // the trump wins
    expect(s.tricksWon).toEqual([1, 0]);
    expect(seatToAct(s)).toBe(0); // winner leads
  });
  it('plays all 13 tricks and finishes', () => {
    let s = newHand(cfg({ dealer: 1 }), suitDeal);
    for (const call of ['1H', 'P', 'P', 'P']) s = applyAction(s, { type: 'call', seat: seatToAct(s)!, call: parseCall(call) });
    while (s.phase === 'play') {
      const seat = seatToAct(s)!;
      s = applyAction(s, { type: 'card', seat, card: legalCards(s.hands[seat], s.trick!.cards)[0] });
    }
    expect(s.phase).toBe('done');
    expect(s.tricks.length).toBe(13);
    expect(s.tricksWon[0] + s.tricksWon[1]).toBe(13);
  });
  it('rejects illegal actions with a reason', () => {
    let s = newHand(cfg(), suitDeal);
    const err = (f: () => unknown) => { try { f(); } catch (e) { return (e as IllegalAction).code; } return null; };
    expect(err(() => applyAction(s, { type: 'call', seat: 1, call: PASS }))).toBe('not-your-turn');
    s = applyAction(s, { type: 'call', seat: 0, call: bid(2, CLUBS) });
    expect(err(() => applyAction(s, { type: 'call', seat: 1, call: bid(1, NT) }))).toBe('insufficient-bid');
    expect(err(() => applyAction(s, { type: 'card', seat: 1, card: parseCard('AH') }))).toBe('wrong-phase');
    for (const c of ['P', 'P', 'P'] as const) s = applyAction(s, { type: 'call', seat: seatToAct(s)!, call: parseCall(c) });
    expect(err(() => applyAction(s, { type: 'card', seat: 1, card: parseCard('AS') }))).toBe('not-in-hand');
    s = applyAction(s, { type: 'card', seat: 1, card: parseCard('5H') });
    // South holds no hearts, so anything goes; but give East's partner a test of following suit:
    const mixed: Hands = [parseHand('AKQJ.T987.65.432'), parseHand('T987.AKQJ.432.65'), parseHand('65.432.AKQJ.T987'), parseHand('432.65.T987.AKQJ')];
    let m = newHand(cfg(), mixed);
    for (const c of ['1S', 'P', 'P', 'P']) m = applyAction(m, { type: 'call', seat: seatToAct(m)!, call: parseCall(c) });
    m = applyAction(m, { type: 'card', seat: 1, card: parseCard('AH') });
    expect(err(() => applyAction(m, { type: 'card', seat: 2, card: parseCard('AD') }))).toBe('must-follow-suit');
  });
  it('replays a hand from its list of actions (used for undo and server checks)', () => {
    let s = newHand(cfg(), suitDeal);
    for (const call of ['1S', 'P', 'P', 'P']) s = applyAction(s, { type: 'call', seat: seatToAct(s)!, call: parseCall(call) });
    s = applyAction(s, { type: 'card', seat: 1, card: parseCard('AH') });
    const r = replayHand(cfg(), suitDeal, s.actions);
    expect(r).toEqual(s);
    expect(() => replayHand(cfg(), suitDeal, [{ type: 'call', seat: 2, call: PASS }])).toThrow(IllegalAction);
  });
  it('four passes ends the hand with no play', () => {
    let s = newHand(cfg(), suitDeal);
    for (let i = 0; i < 4; i++) s = applyAction(s, { type: 'call', seat: seatToAct(s)!, call: PASS });
    expect(s.phase).toBe('done');
    expect(s.noPlay).toBe('passed-out');
    expect(s.contract).toBeNull();
  });
});

describe('Minibridge', () => {
  it('has no auction: the stronger side’s stronger hand declares and chooses the contract', () => {
    const hands: Hands = [parseHand('AKQJ.AKQ.AK.A432'), parseHand('T98.JT9.QJT.KQJT'), parseHand('765.876.987.9876'), parseHand('432.5432.65432.5')];
    let s = newHand(cfg({ minibridge: true, allowDoubles: false }), hands);
    expect(s.phase).toBe('choose');
    expect(s.contract!.declarer).toBe(0);
    expect(isDummyVisible(s)).toBe(true);
    s = applyAction(s, { type: 'choose', seat: 0, strain: NT, game: true });
    expect(s.contract).toMatchObject({ level: 3, strain: NT, declarer: 0 });
    expect(seatToAct(s)).toBe(1);
    const t = applyAction(newHand(cfg({ minibridge: true }), hands), { type: 'choose', seat: 0, strain: CLUBS, game: false });
    expect(t.contract!.level).toBe(1);
    const g = applyAction(newHand(cfg({ minibridge: true }), hands), { type: 'choose', seat: 0, strain: DIAMONDS, game: true });
    expect(g.contract!.level).toBe(5);
  });
  it('redeals at 20–20', () => {
    const hands: Hands = [parseHand('AKQJ.-.-.-'), parseHand('-.AKQJ.-.-'), parseHand('-.-.AKQJ.-'), parseHand('-.-.-.AKQJ')]
      .map((h, i) => [...h, ...[...Array(52).keys()].filter((c) => (c % 13) < 9 && Math.floor(c / 13) === i).slice(0, 9)]) as Hands;
    const s = newHand(cfg({ minibridge: true }), hands);
    expect(s.phase).toBe('done');
    expect(s.noPlay).toBe('minibridge-tie');
  });
});

