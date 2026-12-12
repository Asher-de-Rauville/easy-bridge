/**
 * The computer's bidding: natural point-count bidding with a few common conventions.
 * Every decision comes with a plain-English reason, which is also used for hints.
 */
import { CardId, Seat, Suit, Strain, NT, CLUBS, DIAMONDS, HEARTS, SPADES, SUITS, hcp, isMajor, isMinor, suitLengths, sideOf, partnerOf } from '../cards';
import { AuctionEntry, Call, PASS, DOUBLE, REDOUBLE, bid, bidIndex, checkCall, lastBid, lastNonPass, callLabel } from '../auction';
import { Ctx, Meaning, NEED, contextFor, cheapestLevel, estimateHcp, lastMeaningOf, meaningAt, oppSuits, ourBlackwoodUsed, SUIT_WORD, STRAIN_SHORT } from './auctionInfo';
import { aces, goodSuit, hasStopper, honourCount, isBalanced, longestSuit, supportPoints, totalPoints } from './evaluate';

export type Difficulty = 'beginner' | 'normal' | 'expert';

export interface BidDecision {
  call: Call;
  why: string;
}

interface HandFacts {
  hand: readonly CardId[];
  h: number;
  tp: number;
  L: number[];
  bal: boolean;
}

interface Opts {
  allowDoubles: boolean;
  difficulty: Difficulty;
}

const S = STRAIN_SHORT;
const W = SUIT_WORD;
const pts = (n: number) => `${n} point${n === 1 ? '' : 's'}`;

/** Choose a call for the seat whose turn it is. Always returns a legal call. */
export function chooseCall(
  dealer: Seat,
  auction: readonly AuctionEntry[],
  hand: readonly CardId[],
  options: Partial<Opts> = {},
): BidDecision {
  const opts: Opts = { allowDoubles: options.allowDoubles ?? true, difficulty: options.difficulty ?? 'normal' };
  const ctx = contextFor(dealer, auction);
  const f: HandFacts = { hand, h: hcp(hand), tp: totalPoints(hand), L: suitLengths(hand), bal: isBalanced(hand) };
  let d: BidDecision | null = null;
  try {
    d = decide(ctx, f, opts);
  } catch {
    d = null;
  }
  if (!d || checkCall(dealer, auction, ctx.seat, d.call, opts.allowDoubles) !== null) {
    // Safety net: never make an illegal call.
    return { call: PASS, why: d ? `Pass (${callLabel(d.call)} is not possible now)` : 'Pass' };
  }
  return d;
}

function legal(ctx: Ctx, call: Call, opts: Opts): boolean {
  return checkCall(ctx.dealer, ctx.auction, ctx.seat, call, opts.allowDoubles) === null;
}

function decide(ctx: Ctx, f: HandFacts, o: Opts): BidDecision {
  switch (ctx.category) {
    case 'opening': return opening(ctx, f, o);
    case 'response': return response(ctx, f, o);
    case 'response-competitive': return responseCompetitive(ctx, f, o);
    case 'overcall': return overcall(ctx, f, o);
    case 'advance': return advance(ctx, f, o);
    case 'opener-rebid': return openerRebid(ctx, f, o);
    case 'later': return later(ctx, f, o);
  }
}

const pass = (why: string): BidDecision => ({ call: PASS, why });
const mk = (level: number, strain: Strain, why: string): BidDecision => ({ call: bid(level, strain), why });

// -------------------------------------------------------------------------------------------
// Opening
// -------------------------------------------------------------------------------------------

export function openingSuit(L: readonly number[]): Suit {
  const max = Math.max(...L);
  if (max >= 5) {
    // Longest suit; with two five-card (or six-card) suits, the higher-ranking one.
    return ([3, 2, 1, 0] as Suit[]).find((s) => L[s] === max)!;
  }
  if (L[DIAMONDS] > L[CLUBS]) return DIAMONDS;
  if (L[CLUBS] > L[DIAMONDS]) return CLUBS;
  return L[DIAMONDS] >= 4 ? DIAMONDS : CLUBS;
}

function opening(ctx: Ctx, f: HandFacts, o: Opts): BidDecision {
  const { h, L, bal } = f;
  const passesBefore = ctx.auction.length;
  if (h >= 22) return mk(2, CLUBS, `${pts(h)}: open the strong, artificial 2♣`);
  if (bal && h >= 20 && h <= 21) return mk(2, NT, `${pts(h)} and a balanced hand: open 2NT (20–21)`);
  if (bal && h >= 15 && h <= 17) return mk(1, NT, `${pts(h)} and a balanced hand: open 1NT (15–17)`);
  const sorted = [...L].sort((a, b) => b - a);
  const ruleOf20 = h + sorted[0] + sorted[1] >= 20;
  const fourthSeat = passesBefore === 3;
  const shouldOpen = fourthSeat ? h >= 10 && h + L[SPADES] >= 15 : h >= 12 || (h >= 10 && ruleOf20);
  if (shouldOpen) {
    const s = openingSuit(L);
    const why = L[s] >= 5
      ? `${pts(h)} and ${L[s]} ${W[s]}: open your longest suit`
      : `${pts(h)}, no five-card major: open the better minor, 1${S[s]}`;
    return mk(1, s, why);
  }
  if (!fourthSeat && h >= 5 && h <= 10) {
    for (const s of [SPADES, HEARTS, DIAMONDS] as Suit[]) {
      if (L[s] === 6 && honourCount(f.hand, s) >= 2) return mk(2, s, `Weak two: six good ${W[s]} and ${pts(h)}`);
    }
    for (const s of [SPADES, HEARTS, DIAMONDS, CLUBS] as Suit[]) {
      if (L[s] >= 7 && honourCount(f.hand, s) >= 2) {
        const lv = L[s] >= 8 && isMajor(s) ? 4 : 3;
        return mk(lv, s, `Pre-empt: ${L[s]} ${W[s]} and only ${pts(h)} — make it hard for the opponents`);
      }
    }
  }
  return pass(h < 12 ? `${pts(h)}: not enough to open (12+ needed)` : 'Pass');
}

// -------------------------------------------------------------------------------------------
// Responding to partner's opening (no interference)
// -------------------------------------------------------------------------------------------

function response(ctx: Ctx, f: HandFacts, o: Opts): BidDecision {
  const op = meaningAt(ctx, ctx.opening!);
  if (op.kind === 'open-1nt' || op.kind === 'open-2nt') return respondToNT(ctx, f, op.kind === 'open-1nt' ? 1 : 2);
  if (op.kind === 'open-2c') return respondTo2C(ctx, f);
  if (op.kind === 'weak-two' || op.kind === 'preempt') return respondToPreempt(ctx, f, op);
  if (op.kind !== 'opening') return generic(ctx, f, o);

  const P = (ctx.opening!.call as { strain: Strain }).strain as Suit;
  const { h, L, bal } = f;
  if (h < 6) return pass(`Only ${pts(h)}: pass (6+ needed to respond)`);
  const sp = supportPoints(f.hand, P);
  const support = isMajor(P) ? L[P] >= 3 : L[P] >= 5;

  if (isMajor(P) && support) {
    if (sp + 15 >= 33 && o.difficulty !== 'beginner' && !ourBlackwoodUsed(ctx)) return mk(4, NT, `Great fit in ${W[P]} and ${pts(sp)} with shortness: slam is likely, ask for aces (Blackwood)`);
    if (sp >= 13) return mk(4, P, `${L[P]}-card support and ${pts(sp)}: bid game`);
    if (sp >= 10) return mk(3, P, `${L[P]}-card support and ${pts(sp)}: invite game (limit raise)`);
    return mk(2, P, `${L[P]}-card support and ${pts(sp)}: raise partner`);
  }
  if (!isMajor(P)) {
    if (L[HEARTS] >= 4 || L[SPADES] >= 4) {
      const m: Suit = L[SPADES] >= 5 && L[SPADES] > L[HEARTS] ? SPADES : L[HEARTS] >= 4 ? HEARTS : SPADES;
      return mk(1, m, `${pts(h)} and ${L[m]} ${W[m]}: show your major`);
    }
    if (P === CLUBS && L[DIAMONDS] >= 4 && !bal) return mk(1, DIAMONDS, `${pts(h)} and ${L[DIAMONDS]} diamonds`);
  }
  if (P === HEARTS && L[SPADES] >= 4) return mk(1, SPADES, `${pts(h)} and ${L[SPADES]} spades: show them at the one level`);

  if (h >= 17) {
    const s = longestSuit(f.hand, SUITS.filter((x) => x !== P));
    if (L[s] >= 5 && goodSuit(f.hand, s)) {
      const lv = cheapestLevel(ctx.auction, s) + 1;
      return mk(lv, s, `${pts(h)} and a good ${W[s]} suit: jump to show a very strong hand`);
    }
  }
  if (h >= 10) {
    if (support) {
      if (h >= 13 && bal) return mk(3, NT, `${pts(h)}, balanced: bid game in no-trumps`);
      return mk(3, P, `${L[P]}-card support and ${pts(h)}: invite game`);
    }
    if (bal && h >= 13 && h <= 15) return mk(3, NT, `${pts(h)}, balanced: bid 3NT`);
    if (bal && h >= 11 && h <= 12) return mk(2, NT, `${pts(h)}, balanced: invite with 2NT`);
    const cands = SUITS.filter((s) => s !== P && L[s] >= 4);
    if (cands.length) {
      const s = longestSuit(f.hand, cands);
      return mk(cheapestLevel(ctx.auction, s), s, `${pts(h)} and ${L[s]} ${W[s]}: show a new suit (forcing)`);
    }
    return mk(2, NT, `${pts(h)}: 2NT`);
  }
  if (support) return mk(2, P, `${L[P]}-card support and ${pts(h)}: raise partner`);
  return mk(1, NT, `${pts(h)}, no fit and no suit to show at the one level: 1NT`);
}

function respondToNT(ctx: Ctx, f: HandFacts, which: 1 | 2): BidDecision {
  const { h, L } = f;
  const base = which === 1 ? 2 : 3;
  if (L[HEARTS] >= 5 || L[SPADES] >= 5) {
    const m: Suit = L[SPADES] > L[HEARTS] ? SPADES : L[HEARTS] > L[SPADES] ? HEARTS : SPADES;
    return mk(base, (m - 1) as Strain, `Five or more ${W[m]}: transfer — bid the suit below (${base}${S[m - 1]}) and partner will bid ${W[m]}`);
  }
  const stayMin = which === 1 ? 8 : 4;
  if (h >= stayMin && (L[HEARTS] === 4 || L[SPADES] === 4)) return mk(base, CLUBS, `${pts(h)} and a four-card major: Stayman asks partner for a four-card major`);
  const combined = h + (which === 1 ? 15 : 20);
  if (combined >= 37) return mk(7, NT, `${pts(h)} opposite partner’s ${which === 1 ? '15–17' : '20–21'}: grand slam`);
  if (combined >= 33) return mk(6, NT, `${pts(h)} opposite partner’s ${which === 1 ? '15–17' : '20–21'}: small slam`);
  if (combined >= 31) return mk(4, NT, `${pts(h)}: invite slam (bid 6NT with a maximum)`);
  if (combined >= 25) return mk(3, NT, `${pts(h)} plus partner’s points make game: 3NT`);
  if (which === 1 && combined >= 23) return mk(2, NT, `${pts(h)}: invite game with 2NT`);
  return pass(`${pts(h)}: not enough for game opposite partner’s ${which === 1 ? '1NT' : '2NT'}`);
}

function respondToPreempt(ctx: Ctx, f: HandFacts, op: Meaning): BidDecision {
  const P = op.suit!;
  const { h, L } = f;
  const pardPts = 8;
  const game = isMajor(P) ? 4 : 5;
  const sp = supportPoints(f.hand, P);
  const need = op.kind === 'weak-two' ? 2 : 1;
  const lv = cheapestLevel(ctx.auction, P);
  if (L[P] >= need && sp + pardPts >= 25 && lv <= game) return mk(game, P, `Support for partner and ${pts(sp)}: game`);
  if (h >= 16 && f.bal && cheapestLevel(ctx.auction, NT) <= 3) return mk(3, NT, `${pts(h)}, balanced: 3NT`);
  if (h >= 16) {
    const s = longestSuit(f.hand, SUITS.filter((x) => x !== P));
    if (L[s] >= 5 && goodSuit(f.hand, s)) return mk(cheapestLevel(ctx.auction, s), s, `${pts(h)} and good ${W[s]}: a forcing new suit`);
  }
  if (L[P] >= 3 && op.kind === 'weak-two' && lv === 3 && h <= 12) return mk(3, P, `Three-card support: raise to make it harder for the opponents`);
  return pass(`Partner’s pre-empt is weak: pass without a fit and game values`);
}

function respondTo2C(ctx: Ctx, f: HandFacts): BidDecision {
  const { h, L } = f;
  if (h >= 8) {
    const s = longestSuit(f.hand);
    if (L[s] >= 5 && goodSuit(f.hand, s)) return mk(cheapestLevel(ctx.auction, s), s, `${pts(h)} and good ${W[s]}: a positive reply`);
    if (f.bal) return mk(2, NT, `${pts(h)}, balanced: positive 2NT`);
  }
  return mk(2, DIAMONDS, `2♦ is the waiting reply: partner will describe their strong hand`);
}

// -------------------------------------------------------------------------------------------
// Responding after the opponents came in
// -------------------------------------------------------------------------------------------

function responseCompetitive(ctx: Ctx, f: HandFacts, o: Opts): BidDecision {
  const op = meaningAt(ctx, ctx.opening!);
  if (op.kind !== 'opening') return generic(ctx, f, o);
  const P = (ctx.opening!.call as { strain: Strain }).strain as Suit;
  const { h, L } = f;
  const opp = lastNonPass(ctx.auction)!;
  const sp = supportPoints(f.hand, P);
  const support = isMajor(P) ? L[P] >= 3 : L[P] >= 5;

  if (opp.call.type === 'double') {
    if (h >= 10 && legal(ctx, REDOUBLE, o)) return { call: REDOUBLE, why: `${pts(h)}: redouble to show the balance of strength` };
    if (support && h >= 5) return mk(cheapestLevel(ctx.auction, P), P, `Support for partner: raise`);
    const ones = SUITS.filter((s) => s !== P && L[s] >= 4 && cheapestLevel(ctx.auction, s) === 1);
    if (h >= 6 && ones.length) { const s = longestSuit(f.hand, ones); return mk(1, s, `${pts(h)} and ${L[s]} ${W[s]}`); }
    return pass(`${pts(h)}: nothing useful to add`);
  }
  if (opp.call.type !== 'bid') return generic(ctx, f, o);
  const O = opp.call.strain;
  if (support) {
    const lv = cheapestLevel(ctx.auction, P);
    const game = isMajor(P) ? 4 : 5;
    if (sp >= 13 && lv <= game) return mk(game, P, `${L[P]}-card support and ${pts(sp)}: bid game`);
    if (sp >= 10 && lv + 1 <= game) return mk(Math.min(lv + 1, game), P, `${L[P]}-card support and ${pts(sp)}: invite game`);
    if (sp >= 6 && lv <= 3) return mk(lv, P, `${L[P]}-card support: raise partner`);
  }
  if (O !== NT && o.allowDoubles && o.difficulty !== 'beginner' && L[O] >= 4 && honourCount(f.hand, O as Suit) >= 2 && h >= 9 && legal(ctx, DOUBLE, o)) {
    return { call: DOUBLE, why: `Four good ${W[O]} and ${pts(h)}: double for penalties` };
  }
  const stop = O === NT || hasStopper(f.hand, O as Suit);
  const ntLv = cheapestLevel(ctx.auction, NT);
  if (stop && f.bal) {
    if (h >= 13 && ntLv <= 3) return mk(3, NT, `${pts(h)} and a stopper in their suit: 3NT`);
    if (h >= 11 && ntLv <= 2) return mk(2, NT, `${pts(h)} and a stopper in their suit`);
    if (h >= 8 && ntLv === 1) return mk(1, NT, `${pts(h)} and a stopper in their suit`);
  }
  const cands = SUITS.filter((s) => s !== P && s !== O && ((cheapestLevel(ctx.auction, s) === 1 && L[s] >= 4 && h >= 6) || (cheapestLevel(ctx.auction, s) === 2 && L[s] >= 5 && h >= 10)));
  if (cands.length) { const s = longestSuit(f.hand, cands); return mk(cheapestLevel(ctx.auction, s), s, `${pts(h)} and ${L[s]} ${W[s]}`); }
  return pass(`${pts(h)}: no good bid after the interference`);
}

// -------------------------------------------------------------------------------------------
// Overcalls and takeout doubles
// -------------------------------------------------------------------------------------------

function overcall(ctx: Ctx, f: HandFacts, o: Opts): BidDecision {
  const { h, L } = f;
  const lb = lastBid(ctx.auction)!;
  const T = lb.call.strain;
  const n = ctx.auction.length;
  const balancing = n >= 3 && ctx.auction[n - 1].call.type === 'pass' && ctx.auction[n - 2].call.type === 'pass';
  const bonus = balancing ? 3 : 0;
  const theirs = oppSuits(ctx);
  const twoBids = ctx.opps.length >= 2;
  const extra = twoBids ? 2 : 0;

  if (T === NT && lb.call.level === 1) {
    if (h >= 15 && o.allowDoubles && legal(ctx, DOUBLE, o)) return { call: DOUBLE, why: `${pts(h)} over their 1NT: double for penalties` };
    const s = longestSuit(f.hand);
    if (h >= 8 && (L[s] >= 6 || (L[s] >= 5 && goodSuit(f.hand, s)))) return mk(2, s, `A long ${W[s]} suit: compete at the two level`);
    return pass(`${pts(h)}: pass over their 1NT`);
  }

  if (lb.call.level === 1 && f.bal && T !== NT && hasStopper(f.hand, T as Suit) && h >= 15 - bonus && h <= 18 - bonus && !twoBids) {
    return mk(1, NT, `${pts(h)}, balanced, with a stopper in ${W[T]}: overcall 1NT`);
  }

  const unbid = SUITS.filter((s) => !theirs.includes(s));
  const shortInTheirs = T !== NT && L[T] <= 2;
  const supportsUnbid = unbid.filter((s) => L[s] >= 3).length >= unbid.length - (h >= 15 ? 1 : 0);
  if (o.allowDoubles && T !== NT && lb.call.level <= 3 && legal(ctx, DOUBLE, o)
    && ((h >= 12 - bonus + extra && shortInTheirs && supportsUnbid) || h >= 18)) {
    return { call: DOUBLE, why: `${pts(h)}, short in ${W[T]}: takeout double asks partner to pick a suit` };
  }

  const cands = unbid.filter((s) => L[s] >= 5 && (honourCount(f.hand, s) >= 2 || L[s] >= 6));
  if (cands.length) {
    const s = longestSuit(f.hand, cands);
    const lv = cheapestLevel(ctx.auction, s);
    if (lv === 1 && h >= 8 - bonus + extra && h <= 17) return mk(1, s, `${pts(h)} and ${L[s]} ${W[s]}: overcall`);
    if (lv === 2 && h >= 11 - bonus + extra && h <= 17 && (L[s] >= 6 || goodSuit(f.hand, s))) return mk(2, s, `${pts(h)} and a good ${W[s]} suit: overcall at the two level`);
    if (lv === 3 && h >= 13 && L[s] >= 6 && goodSuit(f.hand, s)) return mk(3, s, `${pts(h)} and a strong ${W[s]} suit`);
    if (!balancing && !twoBids && lb.call.level === 1 && lv <= 2 && L[s] === 6 && h >= 5 && h <= 10 && goodSuit(f.hand, s)) {
      return mk(lv + 1, s, `Weak jump overcall: six good ${W[s]}, ${pts(h)}`);
    }
  }
  return pass(`${pts(h)}: no safe bid over the opponents`);
}

function advance(ctx: Ctx, f: HandFacts, o: Opts): BidDecision {
  const pm = lastMeaningOf(ctx, ctx.partner)!;
  const lnp = lastNonPass(ctx.auction)!;
  const free = lnp.seat !== ctx.partner; // right-hand opponent bid after partner
  const { h, L } = f;
  const theirs = oppSuits(ctx);

  if (pm.kind === 'takeout-double') {
    const T = lastBid(ctx.auction)!.call.strain;
    if (!free && T !== NT && L[T] >= 5 && honourCount(f.hand, T as Suit) >= 3 && h >= 7) {
      return pass(`Long, strong ${W[T]}: pass to defend their contract doubled`);
    }
    if (free && h < 6) return pass(`${pts(h)}: no need to bid now the opponents have bid again`);
    const unbid = SUITS.filter((s) => !theirs.includes(s));
    const majors = unbid.filter((s) => isMajor(s) && L[s] >= 4);
    const s = majors.length ? longestSuit(f.hand, majors) : longestSuit(f.hand, unbid);
    const stop = T !== NT && hasStopper(f.hand, T as Suit);
    if (!majors.length && stop && h >= 6) {
      const lv = cheapestLevel(ctx.auction, NT);
      if (h >= 13 && lv <= 3) return mk(3, NT, `${pts(h)} and a stopper in ${W[T]}: 3NT`);
      if (h >= 11 && lv <= 2) return mk(2, NT, `${pts(h)} and a stopper in ${W[T]}`);
      if (h <= 10 && lv === 1) return mk(1, NT, `${pts(h)} and a stopper in ${W[T]}`);
    }
    const lv = cheapestLevel(ctx.auction, s);
    if (h >= 12) {
      const game = isMajor(s) ? 4 : 5;
      if (isMajor(s) && L[s] >= 4 && lv <= game) return mk(game, s, `${pts(h)} and ${L[s]} ${W[s]}: game`);
      if (stop && cheapestLevel(ctx.auction, NT) <= 3) return mk(3, NT, `${pts(h)}: 3NT`);
      return mk(Math.min(lv + 1, 7), s, `${pts(h)}: jump in ${W[s]}`);
    }
    if (h >= 9 && lv + 1 <= 4) return mk(lv + 1, s, `${pts(h)}: jump to show some values`);
    return mk(lv, s, `Partner’s double asks you to bid: your best suit is ${W[s]}`);
  }

  if ((pm.kind === 'overcall' || pm.kind === 'weak-jump-overcall') && pm.suit !== undefined) {
    const P = pm.suit;
    const sp = supportPoints(f.hand, P);
    const lv = cheapestLevel(ctx.auction, P);
    const game = isMajor(P) ? 4 : 5;
    const weak = pm.kind === 'weak-jump-overcall';
    if (L[P] >= (weak ? 2 : 3)) {
      const adj = weak ? sp - 5 : sp;
      if (adj >= 13 && lv <= game) return mk(game, P, `${L[P]}-card support and ${pts(sp)}: game`);
      if (adj >= 11 && lv + 1 <= game) return mk(lv + 1, P, `${L[P]}-card support and ${pts(sp)}: invite game`);
      if (adj >= 8 && lv <= 3) return mk(lv, P, `${L[P]}-card support: raise partner`);
    }
    const T = theirs[0];
    const ntLv = cheapestLevel(ctx.auction, NT);
    if ((T === undefined || hasStopper(f.hand, T)) && f.bal) {
      if (h >= 13 && ntLv <= 3) return mk(3, NT, `${pts(h)} and their suit stopped: 3NT`);
      if (h >= 10 && ntLv <= 2) return mk(ntLv, NT, `${pts(h)} and their suit stopped`);
    }
    const cands = SUITS.filter((s) => s !== P && !theirs.includes(s) && L[s] >= 5 && goodSuit(f.hand, s));
    if (h >= 10 && cands.length) { const s = longestSuit(f.hand, cands); const l2 = cheapestLevel(ctx.auction, s); if (l2 <= 3) return mk(l2, s, `${pts(h)} and good ${W[s]}`); }
    return pass(`${pts(h)}: nothing to add to partner’s overcall`);
  }
  if (pm.kind === 'penalty-double') return pass(`Leave partner’s penalty double in`);
  if (pm.kind === 'nt-overcall' && !free) {
    const est = 16.5;
    const s5 = SUITS.filter((s) => L[s] >= 5);
    if (h + est < 23) {
      if (s5.length) { const s = longestSuit(f.hand, s5); return mk(cheapestLevel(ctx.auction, s), s, `Weak with ${L[s]} ${W[s]}: play in your suit`); }
      return pass(`${pts(h)}: not enough for game opposite partner’s 1NT overcall`);
    }
    const majors = SUITS.filter((s) => isMajor(s) && L[s] >= 6);
    if (h + est >= 25 && majors.length) return mk(4, majors[0], `Six ${W[majors[0]]} and game values`);
    if (h + est >= 25) return mk(3, NT, `${pts(h)} plus partner’s 15–18: 3NT`);
    return mk(2, NT, `${pts(h)}: invite game`);
  }
  return generic(ctx, f, o);
}

// -------------------------------------------------------------------------------------------
// Opener's second bid
// -------------------------------------------------------------------------------------------

function openerRebid(ctx: Ctx, f: HandFacts, o: Opts): BidDecision {
  const myOpen = meaningAt(ctx, ctx.my[0]);
  const pm = lastMeaningOf(ctx, ctx.partner);
  const lnp = lastNonPass(ctx.auction)!;
  const quiet = lnp.seat === ctx.partner;
  const { h, L } = f;

  if ((myOpen.kind === 'open-1nt' || myOpen.kind === 'open-2nt') && quiet && pm) {
    const base = myOpen.kind === 'open-1nt' ? 2 : 3;
    if (pm.kind === 'transfer' && pm.shows) {
      const M = pm.shows[0].suit;
      return mk(cheapestLevel(ctx.auction, M), M, `Partner’s transfer shows five+ ${W[M]}: bid ${W[M]} as asked`);
    }
    if (pm.kind === 'stayman') {
      if (L[HEARTS] >= 4) return mk(base, HEARTS, `Partner asked for a major: you have four hearts`);
      if (L[SPADES] >= 4) return mk(base, SPADES, `Partner asked for a major: you have four spades`);
      return mk(base, DIAMONDS, `Partner asked for a major: 2♦ says you have no four-card major`.replace('2♦', `${base}♦`));
    }
  }
  if (myOpen.kind === 'open-2c' && quiet && pm?.kind === 'waiting') {
    if (f.bal && h <= 24) return mk(2, NT, `${pts(h)}, balanced: 2NT shows 22–24`);
    if (f.bal && h <= 27) return mk(3, NT, `${pts(h)}, balanced: 3NT shows 25–27`);
    const s = longestSuit(f.hand);
    return mk(cheapestLevel(ctx.auction, s), s, `Show your long ${W[s]} (game forcing)`);
  }
  if (myOpen.kind === 'opening' && quiet && pm && (pm.kind === 'new-suit') && pm.suit !== undefined) {
    const O = myOpen.suit!;
    const R = pm.suit;
    if (L[R] >= 4) {
      const sp = supportPoints(f.hand, R);
      const lv = cheapestLevel(ctx.auction, R);
      const game = isMajor(R) ? 4 : 5;
      if (sp >= 19 && isMajor(R)) return mk(game, R, `Four-card support for partner and ${pts(sp)}: game`);
      if (sp >= 16) return mk(Math.min(lv + 1, game), R, `Four-card support and ${pts(sp)}: jump raise`);
      return mk(lv, R, `Four-card support for partner’s ${W[R]}`);
    }
    const ntLv = cheapestLevel(ctx.auction, NT);
    if (f.bal) {
      if (h >= 18 && h <= 19) return mk(Math.min(ntLv + 1, 3), NT, `${pts(h)}, balanced: jump in no-trumps`);
      if (h <= 14) return mk(ntLv, NT, `${pts(h)}, balanced: rebid no-trumps`);
    }
    const seconds = SUITS.filter((s) => s !== O && s !== R && L[s] >= 4);
    for (const s of seconds.sort((a, b) => L[b] - L[a])) {
      const lv = cheapestLevel(ctx.auction, s);
      const reverse = lv === 2 && s > O;
      if (lv === 1) return mk(1, s, `Show your second suit, ${W[s]}`);
      if (!reverse && lv === 2) return mk(h >= 19 ? 3 : 2, s, h >= 19 ? `${pts(h)}: jump in your second suit` : `Show your second suit, ${W[s]}`);
      if (reverse && h >= 16) return mk(2, s, `${pts(h)}: show ${W[s]} (a strong “reverse”)`);
    }
    const lvO = cheapestLevel(ctx.auction, O);
    if (L[O] >= 6) return mk(f.tp >= 16 ? lvO + 1 : lvO, O, f.tp >= 16 ? `Six ${W[O]} and ${pts(h)}: jump rebid` : `Rebid your six-card ${W[O]}`);
    if (L[O] >= 5) return mk(lvO, O, `Rebid your five-card ${W[O]}`);
    return mk(ntLv, NT, `Nothing else to show: no-trumps`);
  }
  return generic(ctx, f, o);
}

// -------------------------------------------------------------------------------------------
// Later bids
// -------------------------------------------------------------------------------------------

function later(ctx: Ctx, f: HandFacts, o: Opts): BidDecision {
  const lnp = lastNonPass(ctx.auction)!;
  const pm = lastMeaningOf(ctx, ctx.partner);
  const mm = lastMeaningOf(ctx, ctx.seat);
  const quiet = lnp.seat === ctx.partner;

  // Blackwood.
  if (pm?.kind === 'blackwood' && quiet) {
    const a = aces(f.hand);
    const strain = (a % 4) as Strain;
    return mk(5, strain, `Blackwood reply: ${5}${S[strain]} shows ${['0 or 4', '1', '2', '3'][strain]} ace${a === 1 ? '' : 's'}`);
  }
  if (mm?.kind === 'blackwood' && quiet && pm?.kind === 'blackwood-reply') return afterBlackwood(ctx, f);
  if (mm?.kind === 'blackwood-reply') return pass('Partner asked for aces and has chosen the contract');
  if (pm?.kind === 'quantitative' && quiet) {
    const open = meaningAt(ctx, ctx.my[0]);
    const max = open.maxHcp ?? 17;
    if (f.h >= max - 0.5 || f.h >= (open.minHcp ?? 15) + 2) return mk(6, NT, `Partner invited slam and you have a maximum: 6NT`);
    return pass(`Partner invited slam but you have a minimum`);
  }

  // Continuations of Stayman and transfers.
  const nt = ntContinuation(ctx, f);
  if (nt) return nt;

  return generic(ctx, f, o);
}

function afterBlackwood(ctx: Ctx, f: HandFacts): BidDecision {
  const reply = lastNonPass(ctx.auction)!.call as { strain: Strain };
  const mine = aces(f.hand);
  let theirs = reply.strain as number; // 0 = 0 or 4
  if (theirs === 0 && mine === 0) theirs = 4;
  const total = mine + theirs;
  const strain = agreedStrain(ctx, f);
  const combined = f.h + estimateHcp(ctx.info[ctx.partner]);
  const at = (lv: number) => (bidIndex(lv, strain) > bidIndex(5, reply.strain) ? lv : lv + 1);
  if (total <= 2) {
    const lv = at(5);
    return mk(lv, strain, `Two aces missing: stop below slam`);
  }
  if (total === 4 && combined >= 37) return mk(7, strain, `All four aces and lots of points: grand slam`);
  return mk(6, strain, `${total === 4 ? 'All the aces' : 'Only one ace missing'}: bid the small slam`);
}

/** The partnership's best strain: a fit of 8+ cards (majors first), else no-trumps. */
function agreedStrain(ctx: Ctx, f: HandFacts): Strain {
  const pard = ctx.info[ctx.partner];
  const fits = SUITS.filter((s) => f.L[s] + pard.minLen[s] >= 8).sort((a, b) => (isMajor(b) ? 1 : 0) - (isMajor(a) ? 1 : 0) || f.L[b] + pard.minLen[b] - (f.L[a] + pard.minLen[a]));
  return fits.length ? fits[0] : NT;
}

function ntContinuation(ctx: Ctx, f: HandFacts): BidDecision | null {
  const lnp = lastNonPass(ctx.auction)!;
  if (lnp.seat !== ctx.partner) return null; // only without interference
  const { h, L } = f;
  // Responder's second bid.
  if (ctx.my.length === 1 && ctx.pard.length === 2) {
    const first = meaningAt(ctx, ctx.my[0]);
    const open = meaningAt(ctx, ctx.pard[0]);
    const reply = meaningAt(ctx, ctx.pard[1]);
    const one = open.kind === 'open-1nt';
    if (!(one || open.kind === 'open-2nt')) return null;
    const opp = one ? 15 : 20;
    const total = h + opp;
    if (first.kind === 'transfer' && reply.kind === 'transfer-accept') {
      const M = first.shows![0].suit;
      const six = L[M] >= 6;
      if (total >= 33) return mk(6, six ? M : NT, `${pts(h)}: slam`);
      if (total >= 25) return six ? mk(4, M, `Six ${W[M]} and enough for game: 4${S[M]}`) : mk(3, NT, `Five ${W[M]} and game values: 3NT — partner picks 4${S[M]} with three-card support`);
      if (one && total >= 23) return six ? mk(3, M, `Six ${W[M]}, invite game`) : mk(2, NT, `Five ${W[M]}, invite game`);
      return pass(`Weak hand: play in ${W[M]}`);
    }
    if (first.kind === 'stayman' && reply.kind === 'stayman-reply') {
      const shown = reply.suit;
      if (shown !== undefined && L[shown] >= 4) {
        if (total >= 33) return null; // let the general slam logic take over
        if (total >= 25) return mk(4, shown, `A 4–4 fit in ${W[shown]} and game values`);
        if (total >= 23) return mk(3, shown, `A 4–4 fit in ${W[shown]}: invite game`);
        return pass(`A fit in ${W[shown]}: stop here`);
      }
      if (total >= 33) return mk(6, NT, `${pts(h)}: slam in no-trumps`);
      if (total >= 25) return mk(3, NT, `No major fit, game values: 3NT`);
      if (one && total >= 23) return mk(2, NT, `No major fit: invite game with 2NT`);
      return mk(cheapestLevel(ctx.auction, NT), NT, 'No fit');
    }
    return null;
  }
  // Opener's third bid.
  if (ctx.my.length === 2 && ctx.pard.length === 2) {
    const open = meaningAt(ctx, ctx.my[0]);
    const myReply = meaningAt(ctx, ctx.my[1]);
    const ask = meaningAt(ctx, ctx.pard[0]);
    const now = ctx.pard[1].call;
    const one = open.kind === 'open-1nt';
    if (!(one || open.kind === 'open-2nt') || now.type !== 'bid') return null;
    const max = one ? h >= 17 : h >= 21;
    if (ask.kind === 'transfer' && myReply.kind === 'transfer-accept') {
      const M = ask.shows![0].suit;
      if (now.strain === NT && now.level === 2) {
        if (L[M] >= 3) return max ? mk(4, M, `Maximum with ${W[M]} support: game`) : mk(3, M, `Minimum with ${W[M]} support`);
        return max ? mk(3, NT, `Maximum: accept the invitation`) : pass(`Minimum: decline the invitation`);
      }
      if (now.strain === NT && now.level === 3) return L[M] >= 3 ? mk(4, M, `Three-card ${W[M]} support: play the major game`) : pass(`Only two ${W[M]}: 3NT is fine`);
      if (now.strain === M && now.level === 3) return max ? mk(4, M, `Maximum: accept the invitation`) : pass(`Minimum: pass`);
      return pass('Partner has chosen the contract');
    }
    if (ask.kind === 'stayman' && myReply.kind === 'stayman-reply') {
      const shown = myReply.suit;
      const other: Suit | undefined = shown === HEARTS ? SPADES : undefined;
      if (now.strain === NT && now.level === 2) {
        if (other !== undefined && L[other] >= 4) return max ? mk(4, other, `Partner has four spades too: game in spades`) : mk(3, other, `Partner has four spades too`);
        return max ? mk(3, NT, `Maximum: accept`) : pass(`Minimum: decline`);
      }
      if (now.strain === NT && now.level === 3) return other !== undefined && L[other] >= 4 ? mk(4, other, `Partner’s Stayman showed four spades: 4♠`) : pass('Partner chose 3NT');
      if (shown !== undefined && now.strain === shown && now.level === 3) return max ? mk(4, shown, `Maximum: accept`) : pass(`Minimum: pass`);
      return pass('Partner has chosen the contract');
    }
  }
  return null;
}

// -------------------------------------------------------------------------------------------
// General bidding: estimate the partnership's points and best strain, then bid to that level.
// -------------------------------------------------------------------------------------------

function isForcedNow(ctx: Ctx): boolean {
  const lnp = lastNonPass(ctx.auction);
  const pm = lastMeaningOf(ctx, ctx.partner);
  if (!lnp || lnp.seat !== ctx.partner || !pm) return false;
  if (pm.forcing) return true;
  // Game forcing auctions: keep going until game.
  const gf = [...ctx.my, ...ctx.pard].some((e) => meaningAt(ctx, e).gameForcing);
  if (gf) {
    const lb = lastBid(ctx.auction)!;
    const game = lb.call.strain === NT ? 3 : isMajor(lb.call.strain) ? 4 : 5;
    if (sideOf(lb.seat) === ctx.side && lb.call.level < game) return true;
  }
  return false;
}

function maxLevelFor(strain: Strain, combined: number): number {
  if (combined >= 37) return 7;
  if (combined >= 33) return 6;
  if (strain === NT) return combined >= 25 ? 3 : combined >= 23 ? 2 : 1;
  if (isMajor(strain)) return combined >= 25 ? 4 : combined >= 23 ? 3 : combined >= 20 ? 2 : 1;
  return combined >= 29 ? 5 : combined >= 26 ? 4 : combined >= 23 ? 3 : combined >= 20 ? 2 : 1;
}

function generic(ctx: Ctx, f: HandFacts, o: Opts): BidDecision {
  const pard = ctx.info[ctx.partner];
  const pardShown = ctx.pard.length > 0 || pard.maxHcp < 37;
  const pp = pardShown ? estimateHcp(pard) : 6;
  const theirs = oppSuits(ctx);
  const lb = lastBid(ctx.auction);
  const lnp = lastNonPass(ctx.auction);
  const forced = isForcedNow(ctx);
  const { h, L } = f;

  // Choose a strain.
  const fits = SUITS.filter((s) => L[s] + pard.minLen[s] >= 8 && pard.minLen[s] >= 2)
    .sort((a, b) => (isMajor(b) ? 1 : 0) - (isMajor(a) ? 1 : 0) || L[b] + pard.minLen[b] - (L[a] + pard.minLen[a]));
  const stoppers = theirs.every((s) => hasStopper(f.hand, s));
  const ntPts = h + (Math.max(...L) >= 5 ? 1 : 0);
  // The long-trump hand counts length; the supporting hand counts shortness.
  const myPts = (s: Strain) => {
    if (s === NT) return ntPts;
    if (!fits.includes(s as Suit)) return f.tp;
    return L[s] > pard.minLen[s] ? f.tp : Math.max(supportPoints(f.hand, s as Suit), h);
  };
  let strain: Strain;
  let reason: string;
  const pardNT = pard.balanced;
  if (fits.length && !(isMinor(fits[0]) && stoppers && (f.bal || pardNT) && h + pp >= 25 && h + pp < 33)) {
    strain = fits[0];
    reason = `a fit in ${W[strain]}`;
  } else if ((f.bal || pardNT) && stoppers) {
    strain = NT;
    reason = theirs.length ? 'their suit is stopped' : 'no fit, balanced';
  } else {
    const own = SUITS.filter((s) => L[s] >= 6);
    const shownByMe = (s: Suit) => ctx.info[ctx.seat].minLen[s] >= 4;
    const fresh = SUITS.filter((s) => L[s] >= 4 && !shownByMe(s) && !theirs.includes(s) && pard.minLen[s] < 3);
    if (own.length) { strain = longestSuit(f.hand, own); reason = `${L[strain]} ${W[strain]}`; }
    else if (fresh.length && (forced || (lb && lb.call.level <= 2 && h + pp >= 25))) { strain = longestSuit(f.hand, fresh); reason = `${L[strain]} ${W[strain]} still to show`; }
    else if (fits.length) { strain = fits[0]; reason = `a fit in ${W[strain]}`; }
    else { strain = NT; reason = 'no fit'; }
  }

  const combined = myPts(strain) + pp;
  let target = maxLevelFor(strain, combined);
  if (o.difficulty === 'beginner' && target >= 6 && combined < 35) target = strain === NT ? 3 : isMajor(strain) ? 4 : 5;
  // In a competitive part-score battle, compete to the level of the fit (law of total tricks).
  const fitLen = strain !== NT ? L[strain] + pard.minLen[strain] : 0;
  if (theirs.length && strain !== NT && target < 4) target = Math.max(target, Math.min(3, fitLen - 6));
  const lv = cheapestLevel(ctx.auction, strain);
  const meLimited = ctx.info[ctx.seat].maxHcp <= 12 && ctx.my.length > 0;
  const pardLastBid = [...ctx.pard].reverse().find((e) => e.call.type === 'bid');
  if (meLimited && !forced && theirs.length && pardLastBid && lb && lb.seat === ctx.partner) {
    const pc = pardLastBid.call as { level: number; strain: Strain };
    const before = ctx.auction.slice(0, ctx.auction.indexOf(pardLastBid));
    if (pc.level === cheapestLevel(before, pc.strain)) target = Math.min(target, pc.level);
  }
  const desc = `${pts(h)}, partner about ${Math.round(pp)}: ${reason}`;

  // Slam: check for aces first when a suit is agreed.
  if (target >= 6 && strain !== NT && o.difficulty !== 'beginner' && !ourBlackwoodUsed(ctx) && fits.includes(strain as Suit)) {
    if (!lb || bidIndex(lb.call.level, lb.call.strain) < bidIndex(4, NT)) return mk(4, NT, `${desc} — slam is possible, so ask for aces (Blackwood)`);
  }

  if (lv <= target && lv <= 7) {
    const game = strain === NT ? 3 : isMajor(strain) ? 4 : 5;
    let level = lv;
    if (target >= 6) level = Math.max(lv, target);
    else if (target >= game) level = Math.max(lv, game);
    else if (lv < target && !forced) level = lv; // bid cheaply, partner can raise
    const ourLast = lb && sideOf(lb.seat) === ctx.side && lb.call.strain === strain && lb.call.level >= level;
    if (!ourLast) {
      const what = level >= 6 ? 'slam' : level >= game ? 'game' : level === target ? 'as high as is safe' : 'keep the bidding low';
      return mk(level, strain, `${desc}: ${level}${S[strain]} (${what})`);
    }
  }

  // Penalty double / redouble.
  if (o.allowDoubles && o.difficulty !== 'beginner' && lnp && sideOf(lnp.seat) !== ctx.side) {
    if (lnp.call.type === 'bid' && legal(ctx, DOUBLE, o)) {
      const L2 = lnp.call.level;
      const st = lnp.call.strain;
      const ourHcp = h + pp;
      const theirHcp = 40 - ourHcp;
      const trumpOK = st === NT ? ourHcp >= 25 : L[st] >= 3 && honourCount(f.hand, st as Suit) >= 1 || L[st] >= 4;
      if (L2 >= 2 && ourHcp >= 22 && trumpOK && theirHcp + 3 < NEED[L2] + (L2 >= 4 ? 2 : 0)) {
        return { call: DOUBLE, why: `${pts(h)} and partner about ${Math.round(pp)}: they have bid too high — double for penalties` };
      }
    }
    if (lnp.call.type === 'double' && legal(ctx, REDOUBLE, o) && lb && sideOf(lb.seat) === ctx.side) {
      if (h >= 8 && h + pp >= Math.max(NEED[lb.call.level], 20) + 4) return { call: REDOUBLE, why: `Plenty of points: redouble, you expect to make it` };
    }
  }

  if (forced && lv <= 7) {
    // Must say something: the cheapest sensible bid (never an accidental 4NT).
    let s = strain;
    let l = lv;
    if (l > 4 && s !== NT) { s = NT; l = cheapestLevel(ctx.auction, NT); }
    if (s === NT && l === 4) { const alt = fits[0] ?? longestSuit(f.hand); s = alt; l = cheapestLevel(ctx.auction, alt); }
    if (l <= 5) return mk(l, s, `Partner’s bid is forcing: ${l}${S[s]}`);
  }
  if (lb && sideOf(lb.seat) === ctx.side) return pass(`${desc} — the contract is high enough`);
  return pass(`${desc} — not enough to bid higher`);
}

export { contextFor };
export type { Meaning };
export const _internals = { generic, maxLevelFor, partnerOf };
