/**
 * The computer's card play (heuristics). A player only uses what they could
 * really know: their own cards, dummy once it is face up, the cards already
 * played, and which players have shown out of a suit.
 */
import { CardId, Seat, Suit, Strain, NT, SUITS, SEATS, rankOf, suitOf, sideOf, partnerOf, cardLabel, SUIT_NAMES, nextSeat } from '../cards';
import { HandState, controllerOf, dummyOf, isDummyVisible, seatToAct, legalCardsNow } from '../hand';
import { beats, winningCard } from '../play';
import { SeatInfo } from './auctionInfo';

export interface PlayDecision {
  card: CardId;
  why: string;
}

/** What the deciding player knows. */
export interface View {
  s: HandState;
  /** Seat whose card is being played. */
  seat: Seat;
  /** Player making the decision (declarer when dummy plays). */
  me: Seat;
  hand: CardId[];
  trump: Strain;
  declarer: Seat;
  dummy: Seat;
  declaringSide: boolean;
  /** Cards whose location the decider knows (own hand, dummy, partner's hand if declarer). */
  known: Set<CardId>;
  played: Set<CardId>;
  /** void[seat][suit] — seat has shown out of the suit. */
  void: boolean[][];
  /** Hands the decider can see, by seat (null if hidden). */
  visible: (CardId[] | null)[];
  /** Number of cards each player has played in each suit. */
  info?: SeatInfo[];
}

export function makeView(s: HandState, info?: SeatInfo[]): View {
  const seat = seatToAct(s)!;
  const me = controllerOf(s, seat);
  const c = s.contract!;
  const dummy = dummyOf(s)!;
  const visible: (CardId[] | null)[] = [null, null, null, null];
  visible[me] = s.hands[me];
  visible[seat] = s.hands[seat];
  if (isDummyVisible(s) || seat === dummy) visible[dummy] = s.hands[dummy];
  const known = new Set<CardId>();
  for (const h of visible) if (h) for (const x of h) known.add(x);
  const played = new Set<CardId>();
  const voids = SEATS.map(() => [false, false, false, false]);
  const tricks = s.trick ? [...s.tricks, s.trick] : s.tricks;
  for (const t of tricks) {
    if (!t.cards.length) continue;
    const led = suitOf(t.cards[0].card);
    for (const tc of t.cards) {
      played.add(tc.card);
      if (suitOf(tc.card) !== led) voids[tc.seat][led] = true;
    }
  }
  return {
    s, seat, me, hand: s.hands[seat], trump: c.strain, declarer: c.declarer, dummy,
    declaringSide: sideOf(seat) === sideOf(c.declarer),
    known, played, void: voids, visible, info,
  };
}

const bySuit = (cards: readonly CardId[], s: Suit) => cards.filter((c) => suitOf(c) === s);
const lowest = (cards: readonly CardId[]) => cards.reduce((m, c) => (rankOf(c) < rankOf(m) ? c : m));
const highest = (cards: readonly CardId[]) => cards.reduce((m, c) => (rankOf(c) > rankOf(m) ? c : m));
const SN = SUIT_NAMES;

/** Cards in the suit, higher than c, still out and not seen by the decider in our side's hands. */
function higherOut(v: View, c: CardId, ourHands: readonly (readonly CardId[])[]): number {
  const s = suitOf(c);
  let n = 0;
  for (let r = rankOf(c) + 1; r <= 14; r++) {
    const id = s * 13 + r - 2;
    if (v.played.has(id)) continue;
    if (ourHands.some((h) => h.includes(id))) continue;
    n++;
  }
  return n;
}

/** Our side's hands the decider can see. */
function ourHands(v: View): CardId[][] {
  const out: CardId[][] = [v.hand];
  const p = partnerOf(v.seat);
  if (v.visible[p]) out.push(v.visible[p]!);
  return out;
}

/** A card that no outstanding card can beat (ignoring trumps). */
export function isMaster(v: View, c: CardId): boolean {
  return higherOut(v, c, ourHands(v)) === 0;
}

/** From c, move down through cards we hold or that are played: the lowest equivalent card in hand. */
function lowestEquivalent(v: View, c: CardId): CardId {
  const s = suitOf(c);
  let best = c;
  for (let r = rankOf(c) - 1; r >= 2; r--) {
    const id = s * 13 + r - 2;
    if (v.hand.includes(id)) best = id;
    else if (!v.played.has(id)) break;
  }
  return best;
}

/** Cards an opponent could still hold in a suit (not played, not visible to us). */
function outstandingIn(v: View, s: Suit): number {
  let n = 0;
  for (let r = 2; r <= 14; r++) {
    const id = s * 13 + r - 2;
    if (!v.played.has(id) && !v.known.has(id)) n++;
  }
  return n;
}

/** Choose a lead from a suit using standard leads. */
function leadFromSuit(v: View, s: Suit, contractIsSuit: boolean): { card: CardId; how: string } {
  const cards = bySuit(v.hand, s).sort((a, b) => rankOf(b) - rankOf(a));
  const r = cards.map(rankOf);
  if (cards.length === 1) return { card: cards[0], how: 'singleton' };
  if (r[0] === 14 && r[1] === 13) return { card: cards[0], how: 'ace from ace–king' };
  if (r[0] >= 10 && r[0] - r[1] === 1 && (cards.length === 2 || r[1] - r[2] === 1 || r[0] >= 12)) return { card: cards[0], how: 'top of a sequence' };
  if (cards.length >= 3 && r[1] >= 10 && r[1] - r[2] === 1 && r[0] - r[1] === 2) return { card: cards[1], how: 'top of an interior sequence' };
  if (contractIsSuit && r[0] === 14) return { card: cards[0], how: 'don’t lead away from an ace against a suit contract' };
  if (cards.length === 2) return { card: cards[0], how: 'top of a doubleton' };
  if (cards.length === 3 && r[0] <= 10) return { card: cards[0], how: 'top of nothing' };
  if (cards.length === 3) return { card: cards[2], how: 'low from an honour' };
  return { card: cards[3], how: 'fourth highest' };
}

/** Suits partner has bid naturally (opening lead). */
function partnerSuits(v: View): Suit[] {
  if (!v.info) return [];
  const p = v.info[partnerOf(v.seat)];
  return SUITS.filter((s) => p.minLen[s] >= 5 || (p.minLen[s] >= 4 && s !== v.trump)).sort((a, b) => p.minLen[b] - p.minLen[a]);
}

function oppBidSuits(v: View): Suit[] {
  if (!v.info) return [];
  const a = v.info[v.declarer];
  const b = v.info[v.dummy];
  return SUITS.filter((s) => a.minLen[s] >= 4 || b.minLen[s] >= 4);
}

function openingLead(v: View): PlayDecision {
  const suitContract = v.trump !== NT;
  const sideSuits = SUITS.filter((s) => s !== v.trump && bySuit(v.hand, s).length > 0);
  for (const s of partnerSuits(v)) {
    if (bySuit(v.hand, s).length) {
      const l = leadFromSuit(v, s, suitContract);
      return { card: l.card, why: `Lead partner’s suit, ${SN[s]} (${l.how})` };
    }
  }
  const theirs = oppBidSuits(v);
  if (suitContract) {
    for (const s of sideSuits) {
      const r = bySuit(v.hand, s).map(rankOf).sort((a, b) => b - a);
      if (r[0] === 14 && r[1] === 13) return { card: s * 13 + 12, why: `Lead the ace from ace–king of ${SN[s]}` };
    }
    for (const s of sideSuits) {
      const r = bySuit(v.hand, s).map(rankOf).sort((a, b) => b - a);
      if (r.length >= 2 && r[0] >= 11 && r[0] - r[1] === 1 && (r[0] >= 13 || r[1] - r[2] === 1)) {
        return { card: leadFromSuit(v, s, true).card, why: `Top of a sequence in ${SN[s]}: safe and builds tricks` };
      }
    }
    const myTrumps = bySuit(v.hand, v.trump as Suit).length;
    const single = sideSuits.find((s) => bySuit(v.hand, s).length === 1 && rankOf(bySuit(v.hand, s)[0]) < 13);
    if (single !== undefined && myTrumps >= 1 && myTrumps <= 3) return { card: bySuit(v.hand, single)[0], why: `Lead your singleton ${SN[single]}, hoping to ruff later` };
  }
  // Longest (and strongest) suit, avoiding the opponents' suits; against suits avoid unsupported aces.
  const pool = (suitContract ? sideSuits : SUITS.filter((s) => bySuit(v.hand, s).length > 0));
  const score = (s: Suit) => {
    const c = bySuit(v.hand, s);
    const r = c.map(rankOf);
    let sc = c.length * 2 + r.filter((x) => x >= 10).length;
    if (theirs.includes(s)) sc -= 6;
    if (suitContract && r.includes(14) && !r.includes(13)) sc -= 4;
    if (suitContract && r.includes(13) && !r.includes(12) && !r.includes(14)) sc -= 2;
    return sc;
  };
  const choices = pool.length ? pool : SUITS.filter((s) => bySuit(v.hand, s).length > 0);
  const s = [...choices].sort((a, b) => score(b) - score(a))[0];
  const l = leadFromSuit(v, s, suitContract);
  return { card: l.card, why: suitContract ? `Lead ${SN[s]} (${l.how})` : `Lead your longest suit, ${SN[s]} (${l.how}), to set up tricks` };
}

function declarerLead(v: View): PlayDecision {
  const H = v.hand;
  const p = partnerOf(v.seat);
  const P = v.visible[p] ?? [];
  const T = v.trump;
  const suitK = T !== NT;
  const trumpsOut = suitK ? outstandingIn(v, T as Suit) : 0;
  const myT = suitK ? bySuit(H, T as Suit) : [];
  const pT = suitK ? bySuit(P, T as Suit) : [];

  if (suitK) {
    // Ruff a loser in the hand with fewer trumps before drawing trumps.
    for (const s of SUITS) {
      if (s === T) continue;
      const mine = bySuit(H, s);
      if (mine.length && bySuit(P, s).length === 0 && pT.length > 0 && pT.length <= myT.length && trumpsOut > 0) {
        const lo = lowest(mine);
        if (!isMaster(v, lo)) return { card: lo, why: `Lead a ${SN[s].slice(0, -1)} to ruff it in the hand with fewer trumps` };
      }
    }
    const ours = myT.length + pT.length;
    if (trumpsOut > 0 && (ours > trumpsOut || ours >= 5)) {
      const masterT = myT.filter((c) => isMaster(v, c));
      if (masterT.length) return { card: highest(masterT), why: `Draw the opponents’ trumps (${trumpsOut} still out)` };
      if (pT.some((c) => isMaster(v, c)) && myT.length) return { card: lowest(myT), why: `Lead a trump towards the winning trump opposite` };
      if (myT.length) {
        const sorted = [...myT].sort((a, b) => rankOf(b) - rankOf(a));
        const seqTop = sorted.length >= 2 && rankOf(sorted[0]) >= 10 && rankOf(sorted[0]) - rankOf(sorted[1]) === 1;
        return { card: seqTop ? sorted[0] : lowest(myT), why: `Draw trumps: ${trumpsOut} still out, even if it loses a trick to their high trump` };
      }
      // No trumps in this hand: cross to the other hand with a winner there.
      for (const s of SUITS) {
        if (s === T) continue;
        const mine = bySuit(H, s);
        const his = bySuit(P, s);
        if (mine.length && his.some((c) => isMaster(v, c) && rankOf(c) > rankOf(lowest(mine))) && !SEATS.some((x) => sideOf(x) !== sideOf(v.seat) && v.void[x][s])) {
          return { card: lowest(mine), why: `Cross to the other hand so trumps can be drawn` };
        }
      }
    }
  }

  const ruffRisk = (s: Suit) => suitK && trumpsOut > 0 && SEATS.some((x) => sideOf(x) !== sideOf(v.seat) && v.void[x][s]);
  // Count sure tricks; if they are not enough, set up a suit before cashing winners.
  const need = v.s.contract!.level + 6 - v.s.tricksWon[sideOf(v.seat)];
  const sure = SUITS.reduce<number>((t, s) => t + sureTricks(v, H, P, s), 0);
  if (sure < need) {
    const dev = developSuit(v, H, P, T);
    if (dev) return dev;
  }
  return cashOrFallback(v, H, P, T, suitK, trumpsOut, ruffRisk);
}

/** Tricks a suit will surely take from the top for declarer's side. */
function sureTricks(v: View, H: readonly CardId[], P: readonly CardId[], s: Suit): number {
  const h = bySuit(H, s);
  const p = bySuit(P, s);
  const cap = Math.max(h.length, p.length);
  let n = 0;
  for (let r = 14; r >= 2 && n < cap; r--) {
    const id = s * 13 + r - 2;
    if (v.played.has(id)) continue;
    if (h.includes(id) || p.includes(id)) n++;
    else break;
  }
  return n;
}

/** Set up extra tricks: finesse, drive out a missing high card, or play on a long suit. */
function developSuit(v: View, H: readonly CardId[], P: readonly CardId[], T: Strain): PlayDecision | null {
  const suitK = T !== NT;
  const candidates = SUITS.filter((s) => (!suitK || s !== T) && bySuit(H, s).length > 0)
    .map((s) => {
      const h = bySuit(H, s);
      const p = bySuit(P, s);
      const len = Math.max(h.length, p.length);
      const honours = [...h, ...p].filter((c) => rankOf(c) >= 10).length;
      const gain = len - sureTricks(v, H, P, s);
      return { s, h, p, len, honours, gain, value: gain * 2 + honours + (h.length + p.length) / 2 };
    })
    .filter((x) => x.gain > 0 && (x.honours >= 2 || x.h.length + x.p.length >= 7));
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.value - a.value);
  for (const { s, h, p } of candidates) {
    // Finesse towards a tenace opposite (A–Q with the K missing, K–J with the Q missing…).
    for (const top of p) {
      const missing = s * 13 + rankOf(top) - 3;
      const under = s * 13 + rankOf(top) - 4;
      if (rankOf(top) >= 12 && isMaster(v, top) && !v.played.has(missing) && !v.known.has(missing) && p.includes(under)) {
        return { card: lowest(h), why: `Lead towards the ${cardLabel(top)}–${cardLabel(under)}: a finesse to set up ${SN[s]}` };
      }
    }
    // Drive out their high card with the top of a sequence.
    const sorted = [...h].sort((a, b) => rankOf(b) - rankOf(a));
    if (sorted.length >= 2 && rankOf(sorted[0]) >= 10 && !isMaster(v, sorted[0]) && rankOf(sorted[0]) - rankOf(sorted[1]) === 1) {
      return { card: sorted[0], why: `Lead the ${cardLabel(sorted[0])} to drive out their high card and set up ${SN[s]}` };
    }
    // Honours opposite: lead low towards them.
    if (p.some((c) => rankOf(c) >= 11) && h.some((c) => !isMaster(v, c))) {
      return { card: lowest(h), why: `Lead low towards the high cards opposite to set up ${SN[s]}` };
    }
    if (h.length >= p.length && h.some((c) => !isMaster(v, c)) && sorted.length) {
      const masters = h.filter((c) => isMaster(v, c));
      if (!masters.length) return { card: lowest(h), why: `Play on ${SN[s]}, your long suit, to set up extra tricks` };
    }
  }
  return null;
}

function cashOrFallback(v: View, H: CardId[], P: CardId[], T: Strain, suitK: boolean, trumpsOut: number, ruffRisk: (s: Suit) => boolean): PlayDecision {
  // High card from the shorter side first.
  for (const s of SUITS) {
    if (s === T && trumpsOut === 0 && suitK) continue;
    if (ruffRisk(s)) continue;
    const mine = bySuit(H, s);
    const his = bySuit(P, s);
    if (!mine.length) continue;
    const myMasters = mine.filter((c) => isMaster(v, c));
    // Partner's winners that would beat my lowest card (so partner must win that trick).
    const myLow = lowest(mine);
    const hisMasters = his.filter((c) => isMaster(v, c) && rankOf(c) > rankOf(myLow));
    if (hisMasters.length && his.length < mine.length && !isMaster(v, myLow)) {
      return { card: myLow, why: `Lead low ${SN[s]} to the winner opposite (high cards from the shorter hand first)` };
    }
    if (myMasters.length && (s !== T || !suitK)) {
      if (hisMasters.length && his.length < mine.length) continue;
      return { card: highest(myMasters), why: `Cash a sure winner in ${SN[s]}` };
    }
  }
  // Finesse: lead towards a tenace (e.g. A–Q) opposite.
  for (const s of SUITS) {
    if (s === T && !suitK) continue;
    const mine = bySuit(H, s);
    if (!mine.length) continue;
    const his = bySuit(P, s);
    for (const top of his) {
      if (!isMaster(v, top)) continue;
      const missing = s * 13 + rankOf(top) - 3;
      const under = s * 13 + rankOf(top) - 4;
      if (rankOf(top) >= 4 && !v.played.has(missing) && !v.known.has(missing) && his.includes(under)) {
        return { card: lowest(mine), why: `Lead towards the ${cardLabel(top)}–${cardLabel(under)} opposite: a finesse` };
      }
    }
  }
  // Knock out a high card from a sequence to set up tricks.
  const seqSuits = SUITS.filter((s) => s !== T || !suitK).map((s) => ({ s, c: bySuit(H, s).sort((a, b) => rankOf(b) - rankOf(a)) }))
    .filter(({ c }) => c.length >= 2 && rankOf(c[0]) >= 11 && rankOf(c[0]) - rankOf(c[1]) === 1);
  if (seqSuits.length) {
    const { s, c } = seqSuits.sort((a, b) => bySuit(H, b.s).length + bySuit(P, b.s).length - (bySuit(H, a.s).length + bySuit(P, a.s).length))[0];
    return { card: c[0], why: `Lead the ${cardLabel(c[0])} to drive out their higher card and set up ${SN[s]}` };
  }
  if (suitK && bySuit(P, T as Suit).length) {
    for (const s of SUITS) {
      if (s !== T && bySuit(H, s).length && !bySuit(P, s).length) return { card: lowest(bySuit(H, s)), why: `Lead ${SN[s]} to ruff in the other hand` };
    }
  }
  // Develop the longest combined suit.
  const side = SUITS.filter((s) => bySuit(H, s).length && (!suitK || s !== T || trumpsOut === 0));
  const pool = side.length ? side : SUITS.filter((s) => bySuit(H, s).length);
  const s = [...pool].sort((a, b) => bySuit(H, b).length + bySuit(P, b).length - (bySuit(H, a).length + bySuit(P, a).length))[0];
  return { card: lowest(bySuit(H, s)), why: `Lead low in ${SN[s]}, your longest combined suit` };
}

function defenderLead(v: View): PlayDecision {
  const H = v.hand;
  const T = v.trump;
  const suitK = T !== NT;
  const D = v.visible[v.dummy] ?? [];
  const p = partnerOf(v.seat);
  const dummyT = suitK ? bySuit(D, T as Suit).length : 0;
  const declVoid = (s: Suit) => v.void[v.declarer][s];
  const sluff = (s: Suit) => suitK && s !== T && bySuit(D, s).length === 0 && declVoid(s) && dummyT > 0;

  // Return partner's suit.
  const partnerLed = [...v.s.tricks].filter((t) => t.leader === p).map((t) => suitOf(t.cards[0].card));
  for (const s of partnerLed) {
    if (s === T && suitK) continue;
    const mine = bySuit(H, s);
    if (mine.length && !sluff(s)) {
      const m = mine.filter((c) => isMaster(v, c));
      if (m.length) return { card: highest(m), why: `Cash your winner in partner’s suit (${SN[s]})` };
      return { card: mine.length === 2 ? highest(mine) : lowest(mine), why: `Return partner’s suit, ${SN[s]}` };
    }
  }
  // Cash winners that can't be ruffed.
  for (const s of SUITS) {
    if (s === T && suitK) continue;
    const mine = bySuit(H, s).filter((c) => isMaster(v, c));
    if (!mine.length) continue;
    if (suitK && ((bySuit(D, s).length === 0 && dummyT > 0) || declVoid(s))) continue;
    return { card: highest(mine), why: `Take your sure trick in ${SN[s]}` };
  }
  // Lead trumps to stop dummy ruffing.
  if (suitK && dummyT > 0 && SUITS.some((s) => s !== T && bySuit(D, s).length <= 1) && bySuit(H, T as Suit).length) {
    const t = bySuit(H, T as Suit);
    if (!t.some((c) => rankOf(c) >= 11 && !isMaster(v, c))) return { card: lowest(t), why: `Lead a trump to cut down dummy’s ruffs` };
  }
  // Lead through dummy's weakness.
  const cand = SUITS.filter((s) => bySuit(H, s).length && !(s === T && suitK) && !sluff(s));
  const pool = cand.length ? cand : SUITS.filter((s) => bySuit(H, s).length);
  const weakness = (s: Suit) => bySuit(D, s).filter((c) => rankOf(c) >= 11).length * 3 - bySuit(H, s).length;
  const s = [...pool].sort((a, b) => weakness(a) - weakness(b))[0];
  const l = leadFromSuit(v, s, suitK);
  return { card: l.card, why: `Lead ${SN[s]} (${l.how}), where dummy is weak` };
}

/**
 * Tricks our side can expect from a suit: the top winners, and once those
 * exhaust the opponents, the long cards too. `gone` is treated as played.
 */
function suitPotential(v: View, ours: readonly (readonly CardId[])[], s: Suit, gone?: CardId): number {
  const held = ours.map((h) => h.filter((c) => suitOf(c) === s && c !== gone));
  const mine = new Set(held.flat());
  const long = Math.max(0, ...held.map((h) => h.length));
  if (!long) return 0;
  let chain = 0;
  let out = 0;
  let chainBroken = false;
  for (let r = 14; r >= 2; r--) {
    const id = s * 13 + r - 2;
    if (v.played.has(id) || id === gone) continue;
    if (mine.has(id)) { if (!chainBroken) chain++; }
    else { out++; chainBroken = true; }
  }
  const roundsToClear = Math.ceil(out / 2);
  return chain >= roundsToClear ? long : Math.min(long, chain);
}

function discard(v: View, why: string): PlayDecision {
  const H = v.hand;
  const T = v.trump;
  const pool = SUITS.filter((s) => (s !== T || T === NT) && bySuit(H, s).length);
  const suits = pool.length ? pool : SUITS.filter((s) => bySuit(H, s).length);
  const ours = ourHands(v);
  const D = v.declaringSide ? null : v.visible[v.dummy];
  const cost = (s: Suit) => {
    const c = bySuit(H, s);
    const card = lowest(c);
    let k = (suitPotential(v, ours, s) - suitPotential(v, ours, s, card)) * 10;
    // Defenders: keep a guard on an honour, and keep length to match dummy's long suit.
    if (D) {
      const honour = c.some((x) => rankOf(x) >= 11 && !isMaster(v, x));
      if (honour && c.length <= 3) k += 4;
      if (bySuit(D, s).length >= c.length && bySuit(D, s).length >= 4) k += 3;
    }
    return k - c.length * 0.1 + c.filter((x) => rankOf(x) >= 11).length * 0.5;
  };
  const s = [...suits].sort((a, b) => cost(a) - cost(b))[0];
  return { card: lowest(bySuit(H, s)), why: `${why}: throw a low ${SN[s].slice(0, -1)}` };
}

/** Can the next (fourth) player beat this card? Only known if we can see their hand. */
function fourthCanBeat(v: View, card: CardId): boolean | null {
  const next = nextSeat(v.seat);
  const h = v.visible[next];
  if (!h) return null;
  const led = suitOf(v.s.trick!.cards[0].card);
  const follow = bySuit(h, led);
  if (follow.length) return follow.some((c) => beats(c, card, v.trump));
  return v.trump !== NT && bySuit(h, v.trump as Suit).some((c) => beats(c, card, v.trump));
}

function follow(v: View): PlayDecision {
  const t = v.s.trick!;
  const led = suitOf(t.cards[0].card);
  const pos = t.cards.length;
  const win = winningCard(t.cards, v.trump);
  const partnerWinning = sideOf(win.seat) === sideOf(v.seat);
  const mine = bySuit(v.hand, led);
  const T = v.trump;

  if (mine.length) {
    const beating = mine.filter((c) => beats(c, win.card, T));
    if (pos === 3) {
      if (partnerWinning) return { card: lowest(mine), why: 'Partner is winning the trick: play low' };
      if (beating.length) return { card: lowest(beating), why: 'Win the trick as cheaply as possible' };
      return { card: lowest(mine), why: 'Can’t win the trick: play your lowest card' };
    }
    if (pos === 1) {
      const leadCard = t.cards[0].card;
      if (rankOf(leadCard) >= 10 && rankOf(leadCard) <= 13 && suitOf(win.card) === led && beating.length && win.seat === t.leader) {
        const cover = lowest(beating);
        const f4 = fourthCanBeat(v, cover);
        if (f4 !== true && rankOf(cover) >= 11) return { card: cover, why: 'Cover an honour with an honour' };
      }
      // Declarer side with partner fourth: take the trick if partner can't.
      if (v.declaringSide && beating.length) {
        const f4 = fourthCanBeat(v, win.card);
        if (f4 === false) {
          const m = beating.filter((c) => isMaster(v, c));
          if (m.length) return { card: lowest(m), why: 'Win the trick with a sure winner' };
        }
      }
      return { card: lowest(mine), why: 'Second hand low' };
    }
    // Third hand.
    if (partnerWinning) {
      const f4 = fourthCanBeat(v, win.card);
      if (isMaster(v, win.card) || f4 === false || rankOf(win.card) >= 11) return { card: lowest(mine), why: 'Partner is winning: don’t overtake' };
    }
    if (!beating.length) return { card: lowest(mine), why: 'Can’t beat the card played: play low' };
    const fourth = nextSeat(v.seat);
    const fourthHand = v.visible[fourth];
    if (fourthHand) {
      const safe = beating.filter((c) => fourthCanBeat(v, c) === false);
      if (safe.length) return { card: lowestEquivalent(v, lowest(safe)), why: 'Play just high enough to win the trick' };
      return { card: lowest(mine), why: 'The last player can beat anything you play: save your high cards' };
    }
    // Finesse for declarer's side: hold A–Q over a missing K that might be with second hand.
    if (v.declaringSide && t.cards.length === 2 && sideOf(t.cards[1].seat) !== sideOf(v.seat)) {
      for (const top of beating) {
        const missing = led * 13 + rankOf(top) - 3;
        const under = led * 13 + rankOf(top) - 4;
        if (isMaster(v, top) && !v.played.has(missing) && !v.known.has(missing) && v.hand.includes(under) && beats(under, win.card, T)) {
          return { card: under, why: `Finesse: play the ${cardLabel(under)}, hoping the missing card is on your left` };
        }
      }
    }
    const top = highest(beating);
    return { card: lowestEquivalent(v, top), why: 'Third hand high' };
  }

  // Void in the suit led.
  const trumps = T !== NT ? bySuit(v.hand, T as Suit) : [];
  if (partnerWinning) {
    if (pos === 3) return discard(v, 'Partner is winning');
    const f4 = fourthCanBeat(v, win.card);
    if (f4 === false) return discard(v, 'Partner is winning');
    const mayBeRuffed = T !== NT && suitOf(win.card) !== T && outstandingIn(v, T as Suit) > 0 && v.void[nextSeat(v.seat)][led];
    if (f4 === null && isMaster(v, win.card) && !mayBeRuffed) return discard(v, 'Partner is winning');
  }
  // Partner plays last and can win with a sure winner: don't waste a trump.
  if (pos === 1) {
    const ph = v.visible[nextSeat(v.seat, 2)];
    if (ph && sideOf(nextSeat(v.seat, 2)) === sideOf(v.seat) && bySuit(ph, led).some((c) => beats(c, win.card, T) && isMaster(v, c))) {
      return discard(v, 'Partner will win this trick');
    }
  }
  if (trumps.length && led !== T) {
    const ruff = trumps.filter((c) => beats(c, win.card, T));
    if (ruff.length) {
      const safe = pos < 3 ? ruff.filter((c) => fourthCanBeat(v, c) !== true) : ruff;
      return { card: lowest(safe.length ? safe : ruff), why: `Out of ${SN[led]}: ruff with a trump` };
    }
  }
  return discard(v, `No ${SN[led]} left`);
}

/** Heuristic card choice for the seat to play. */
export function heuristicCard(s: HandState, info?: SeatInfo[]): PlayDecision {
  const legal = legalCardsNow(s);
  if (legal.length === 1) return { card: legal[0], why: 'Your only legal card' };
  const v = makeView(s, info);
  let d: PlayDecision;
  if (s.trick!.cards.length === 0) {
    if (s.tricks.length === 0 && !v.declaringSide) d = openingLead(v);
    else if (v.declaringSide) d = declarerLead(v);
    else d = defenderLead(v);
  } else d = follow(v);
  if (!legal.includes(d.card)) d = { card: lowest(legal), why: 'Play a low card' };
  return d;
}

export const _test = { lowestEquivalent, isMaster, leadFromSuit };
