/**
 * Reading the auction: what each call shows, and what each player is known to hold.
 *
 * The meanings here are the same simple system the computer bids with:
 * natural bidding, 15–17 1NT, 20–21 2NT, strong artificial 2♣, weak twos,
 * Stayman and Jacoby transfers over 1NT/2NT, Blackwood, takeout doubles
 * (low-level doubles before partner has bid) and penalty doubles otherwise.
 */
import { Seat, Side, Suit, Strain, NT, CLUBS, DIAMONDS, HEARTS, SPADES, partnerOf, sideOf, isMajor, nextSeat } from '../cards';
import { AuctionEntry, Call, bidIndex, lastBid, lastNonPass } from '../auction';

export type MeaningKind =
  | 'pass' | 'opening' | 'open-1nt' | 'open-2nt' | 'open-3nt' | 'open-2c' | 'weak-two' | 'preempt'
  | 'raise' | 'limit-raise' | 'game-raise' | 'new-suit' | 'jump-shift' | 'nt-response'
  | 'stayman' | 'transfer' | 'stayman-reply' | 'transfer-accept' | 'waiting' | 'positive'
  | 'overcall' | 'weak-jump-overcall' | 'nt-overcall' | 'takeout-double' | 'penalty-double' | 'redouble'
  | 'advance' | 'penalty-pass' | 'blackwood' | 'blackwood-reply' | 'quantitative' | 'cuebid' | 'rebid';

export interface Meaning {
  kind: MeaningKind;
  minHcp?: number;
  maxHcp?: number;
  /** Natural suit shown and its minimum length. */
  suit?: Suit;
  minLen?: number;
  /** Extra suit lengths shown (e.g. a transfer shows the next suit up). */
  shows?: { suit: Suit; minLen: number }[];
  balanced?: boolean;
  /** Partner must not pass. */
  forcing?: boolean;
  /** The partnership must reach game. */
  gameForcing?: boolean;
  /** The bid's strain is not a suit the bidder holds. */
  artificial?: boolean;
  /** Short description for hints, e.g. "15–17 points, balanced". */
  text: string;
}

export interface SeatInfo {
  minHcp: number;
  maxHcp: number;
  minLen: number[];
  balanced: boolean;
  /** Has passed when they could have opened. */
  passedHand: boolean;
}

export type Category = 'opening' | 'opener-rebid' | 'response' | 'response-competitive' | 'overcall' | 'advance' | 'later';

/** Everything about the auction so far from one seat's point of view. */
export interface Ctx {
  dealer: Seat;
  /** Calls made before this seat's turn. */
  auction: AuctionEntry[];
  seat: Seat;
  partner: Seat;
  side: Side;
  /** Non-pass calls by me, partner and the opponents. */
  my: AuctionEntry[];
  pard: AuctionEntry[];
  opps: AuctionEntry[];
  opening: AuctionEntry | null;
  category: Category;
  meanings: Meaning[];
  info: SeatInfo[];
}

const SUIT_WORD = ['clubs', 'diamonds', 'hearts', 'spades'];
const STRAIN_SHORT = ['♣', '♦', '♥', '♠', 'NT'];

export const isBidCall = (c: Call): c is { type: 'bid'; level: number; strain: Strain } => c.type === 'bid';

/** The cheapest level at which a strain can be bid now. */
export function cheapestLevel(auction: readonly AuctionEntry[], strain: Strain): number {
  const lb = lastBid(auction);
  if (!lb) return 1;
  let lv = lb.call.level;
  if (bidIndex(lv, strain) <= bidIndex(lb.call.level, lb.call.strain)) lv++;
  return lv;
}

export function freshInfo(): SeatInfo {
  return { minHcp: 0, maxHcp: 37, minLen: [0, 0, 0, 0], balanced: false, passedHand: false };
}

export function buildCtx(dealer: Seat, auction: readonly AuctionEntry[], meanings: Meaning[], info: SeatInfo[]): Ctx {
  const seat = nextSeat(dealer, auction.length);
  const partner = partnerOf(seat);
  const side = sideOf(seat);
  const np = auction.filter((e) => e.call.type !== 'pass');
  const my = np.filter((e) => e.seat === seat);
  const pard = np.filter((e) => e.seat === partner);
  const opps = np.filter((e) => sideOf(e.seat) !== side);
  const opening = auction.find((e) => e.call.type === 'bid') ?? null;
  let category: Category;
  if (!opening) category = 'opening';
  else if (sideOf(opening.seat) === side) {
    if (opening.seat === seat) category = my.length === 1 ? 'opener-rebid' : 'later';
    else if (my.length === 0) category = opps.length ? 'response-competitive' : 'response';
    else category = 'later';
  } else {
    if (my.length === 0 && pard.length === 0) category = 'overcall';
    else if (my.length === 0) category = 'advance';
    else category = 'later';
  }
  return { dealer, auction: [...auction], seat, partner, side, my, pard, opps, opening, category, meanings, info };
}

/** The meaning of the last non-pass call made by a seat (or null). */
export function lastMeaningOf(ctx: Ctx, seat: Seat): Meaning | null {
  for (let i = ctx.auction.length - 1; i >= 0; i--) {
    if (ctx.auction[i].seat === seat && ctx.auction[i].call.type !== 'pass') return ctx.meanings[i];
  }
  return null;
}

export function meaningAt(ctx: Ctx, entry: AuctionEntry): Meaning {
  return ctx.meanings[ctx.auction.indexOf(entry)];
}

/** Suits bid naturally by the opponents. */
export function oppSuits(ctx: Ctx): Suit[] {
  const out: Suit[] = [];
  for (const e of ctx.opps) {
    const m = meaningAt(ctx, e);
    if (e.call.type === 'bid' && e.call.strain !== NT && !m.artificial && !out.includes(e.call.strain as Suit)) out.push(e.call.strain as Suit);
  }
  return out;
}

/** Has our side found a natural fit / made a natural suit bid that partner can play in? */
export function ourBlackwoodUsed(ctx: Ctx): boolean {
  return [...ctx.my, ...ctx.pard].some((e) => meaningAt(ctx, e).kind === 'blackwood');
}

/** Points a seat's call implies at a given level (used for later, natural bids). */
export const NEED = [0, 0, 20, 23, 26, 29, 33, 37];

/** Rough midpoint estimate of a seat's high-card points from what they have shown. */
export function estimateHcp(i: SeatInfo): number {
  const hi = Math.min(i.maxHcp, i.minHcp + 4);
  if (i.maxHcp - i.minHcp >= 8) return i.minHcp + 2;
  return (i.minHcp + hi) / 2;
}

const range = (lo: number, hi?: number) => (hi === undefined ? `${lo}+ points` : `${lo}–${hi} points`);

/**
 * What a call means in this context. Works for any call (computer or human).
 */
export function describe(ctx: Ctx, call: Call): Meaning {
  const m = describeRaw(ctx, call);
  if (call.type === 'bid' && !m.artificial && m.forcing) {
    const game = call.strain === NT ? 3 : isMajor(call.strain) ? 4 : 5;
    if (call.level >= game) return { ...m, forcing: false };
  }
  return m;
}

function describeRaw(ctx: Ctx, call: Call): Meaning {
  const lb = lastBid(ctx.auction);
  const lnp = lastNonPass(ctx.auction);
  const pardLast = lastMeaningOf(ctx, ctx.partner);
  const myLast = lastMeaningOf(ctx, ctx.seat);

  // ---------- Pass ----------
  if (call.type === 'pass') {
    switch (ctx.category) {
      case 'opening': return { kind: 'pass', maxHcp: 11, text: 'Not enough to open (fewer than 12 points)' };
      case 'response': return { kind: 'pass', maxHcp: 5, text: 'Fewer than 6 points' };
      case 'overcall': return { kind: 'pass', maxHcp: 16, text: 'No good bid over the opponents' };
      case 'advance':
        if (pardLast?.kind === 'takeout-double' && lnp && lnp.seat !== ctx.seat && sideOf(lnp.seat) !== ctx.side && ctx.auction[ctx.auction.length - 1].call.type === 'pass') {
          return { kind: 'penalty-pass', minHcp: 7, text: 'Converts partner’s takeout double to penalties (long, strong trumps)' };
        }
        return { kind: 'pass', maxHcp: 7, text: 'Nothing more to say' };
      default: return { kind: 'pass', text: 'Pass' };
    }
  }

  // ---------- Double / Redouble ----------
  if (call.type === 'double') {
    const target = lnp!; // an opponent's bid
    const tb = target.call as { type: 'bid'; level: number; strain: Strain };
    const takeoutContext = (ctx.category === 'overcall' || ctx.category === 'advance' && pardLast?.kind === 'pass')
      && tb.level <= 3 && tb.strain !== NT && ctx.pard.length === 0;
    if (takeoutContext) {
      return {
        kind: 'takeout-double', minHcp: 12, forcing: true, artificial: true,
        text: `Takeout double: opening values, short in ${SUIT_WORD[tb.strain]}, asks partner to bid`,
      };
    }
    if (ctx.category === 'overcall' && tb.strain === NT && tb.level === 1) {
      return { kind: 'penalty-double', minHcp: 15, text: 'Penalty double of 1NT: 15+ points' };
    }
    return { kind: 'penalty-double', minHcp: 8, text: 'Penalty double: expects to defeat the contract' };
  }
  if (call.type === 'redouble') {
    if (ctx.category === 'response-competitive') return { kind: 'redouble', minHcp: 10, text: 'Redouble: 10+ points after partner’s opening was doubled' };
    return { kind: 'redouble', minHcp: 8, text: 'Redouble: expects to make the doubled contract' };
  }

  // ---------- Bids ----------
  const { level, strain } = call;
  const suit = strain as Suit;
  const jumpBy = level - cheapestLevel(ctx.auction, strain);
  const nat = (kind: MeaningKind, minLen: number, minHcp?: number, maxHcp?: number, extra: Partial<Meaning> = {}): Meaning => ({
    kind,
    ...(strain !== NT ? { suit, minLen } : { balanced: true }),
    ...(minHcp !== undefined ? { minHcp } : {}),
    ...(maxHcp !== undefined ? { maxHcp } : {}),
    text: `${strain !== NT ? `${minLen}+ ${SUIT_WORD[suit]}, ` : 'balanced, '}${range(minHcp ?? 0, maxHcp)}`,
    ...extra,
  });

  // Cuebid of the opponents' natural suit: strong and forcing.
  if (strain !== NT && oppSuits(ctx).includes(suit) && ctx.category !== 'opening') {
    return { kind: 'cuebid', minHcp: 12, forcing: true, artificial: true, text: `Cuebid in the opponents’ suit: strong, forcing` };
  }

  // Blackwood and replies.
  if (level === 4 && strain === NT && ctx.category !== 'opening' && ctx.category !== 'overcall') {
    const partnerLastBid = [...ctx.pard].reverse().find((e) => e.call.type === 'bid');
    const pardNT = partnerLastBid && (partnerLastBid.call as { strain: Strain }).strain === NT && !meaningAt(ctx, partnerLastBid).artificial;
    if (pardNT && (ctx.category === 'response' || pardLast?.kind === 'open-1nt' || pardLast?.kind === 'open-2nt' || pardLast?.kind === 'nt-response')) {
      return { kind: 'quantitative', minHcp: 16, text: 'Invites 6NT: bid it with a maximum' };
    }
    return { kind: 'blackwood', forcing: true, artificial: true, text: 'Blackwood: asks partner how many aces they hold' };
  }
  if (pardLast?.kind === 'blackwood' && lnp?.seat === ctx.partner && level === 5 && strain !== NT) {
    const n = ['0 or 4', '1', '2', '3'][strain];
    return { kind: 'blackwood-reply', artificial: true, text: `Shows ${n} ace${n === '1' ? '' : 's'}` };
  }

  switch (ctx.category) {
    case 'opening': {
      if (strain === NT) {
        if (level === 1) return { kind: 'open-1nt', minHcp: 15, maxHcp: 17, balanced: true, text: '15–17 points, balanced' };
        if (level === 2) return { kind: 'open-2nt', minHcp: 20, maxHcp: 21, balanced: true, text: '20–21 points, balanced' };
        if (level === 3) return { kind: 'open-3nt', minHcp: 25, maxHcp: 27, balanced: true, text: '25–27 points, balanced' };
        return { kind: 'opening', minHcp: 25, text: 'Very strong hand' };
      }
      if (level === 1) return nat('opening', isMajor(suit) ? 5 : 3, 11, 21);
      if (level === 2 && suit === CLUBS) return { kind: 'open-2c', minHcp: 22, forcing: true, gameForcing: true, artificial: true, text: 'Strong 2♣: 22+ points, forcing' };
      if (level === 2) return { ...nat('weak-two', 6, 5, 10), text: `Weak two: six ${SUIT_WORD[suit]}, 5–10 points` };
      return { ...nat('preempt', level === 3 ? 7 : 8, 5, 10), text: `Pre-empt: long ${SUIT_WORD[suit]}, 5–10 points` };
    }

    case 'opener-rebid': {
      // Replies inside our no-trump system.
      if (pardLast?.kind === 'stayman' && lnp?.seat === ctx.partner) {
        if (strain === DIAMONDS) return { kind: 'stayman-reply', artificial: true, text: 'No four-card major' };
        if (strain === HEARTS || strain === SPADES) return { kind: 'stayman-reply', suit, minLen: 4, text: `Four ${SUIT_WORD[suit]}` };
      }
      if (pardLast?.kind === 'transfer' && lnp?.seat === ctx.partner && pardLast.shows && strain === pardLast.shows[0].suit && jumpBy === 0) {
        return { kind: 'transfer-accept', artificial: true, text: `Completes the transfer to ${SUIT_WORD[strain]}` };
      }
      return rebidMeaning(ctx, call, jumpBy, true);
    }

    case 'response': {
      const op = meaningAt(ctx, ctx.opening!);
      const oc = ctx.opening!.call as { level: number; strain: Strain };
      if (op.kind === 'open-1nt' || op.kind === 'open-2nt') {
        const base = op.kind === 'open-1nt' ? 2 : 3;
        if (level === base && strain === CLUBS) return { kind: 'stayman', minHcp: op.kind === 'open-1nt' ? 8 : 4, forcing: true, artificial: true, text: 'Stayman: asks opener for a four-card major' };
        if (level === base && (strain === DIAMONDS || strain === HEARTS)) {
          const to = (strain + 1) as Suit;
          return { kind: 'transfer', forcing: true, artificial: true, shows: [{ suit: to, minLen: 5 }], text: `Transfer: shows five or more ${SUIT_WORD[to]}` };
        }
        if (strain === NT) {
          const lo = op.kind === 'open-1nt' ? { 2: 8, 3: 10, 6: 18, 7: 20 } : { 3: 4, 6: 13, 7: 17 };
          const hi = op.kind === 'open-1nt' ? { 2: 9, 3: 15, 6: 19 } : { 3: 10, 6: 16 };
          return { kind: 'nt-response', balanced: true, minHcp: (lo as Record<number, number>)[level] ?? 8, maxHcp: (hi as Record<number, number>)[level], text: 'Natural no-trump raise' };
        }
        if (level === base) return { ...nat('new-suit', 5, 0, 7), text: `Weak: long ${SUIT_WORD[suit]}, wants to play there` };
        return nat('new-suit', isMajor(suit) ? 6 : 6, 10, undefined, { forcing: level < 4 });
      }
      if (op.kind === 'open-2c') {
        if (level === 2 && strain === DIAMONDS) return { kind: 'waiting', artificial: true, maxHcp: 7, text: 'Waiting: fewer than 8 points' };
        return nat('positive', strain === NT ? 0 : 5, 8, undefined, { gameForcing: true, forcing: true });
      }
      if (op.kind === 'weak-two' || op.kind === 'preempt') {
        if (strain === oc.strain) return nat('raise', 3, 0);
        if (strain === NT) return nat('nt-response', 0, 15);
        return nat('new-suit', 5, 16, undefined, { forcing: true });
      }
      // Partner opened one of a suit.
      if (strain === oc.strain) {
        const supp = isMajor(suit) ? 3 : 4;
        if (jumpBy === 0) return { ...nat('raise', supp, 6, 9), text: `Support for partner, 6–9 points` };
        if (jumpBy === 1) return { ...nat('limit-raise', supp, 10, 12), text: `Support for partner, 10–12 points` };
        return { ...nat('game-raise', supp + 1, 13, 16), text: `Support for partner, enough for game` };
      }
      if (strain === NT) {
        if (level === 1) return { kind: 'nt-response', minHcp: 6, maxHcp: 10, text: '6–10 points, no suit to show' };
        if (level === 2) return { kind: 'nt-response', minHcp: 11, maxHcp: 12, balanced: true, text: '11–12 points, balanced' };
        return { kind: 'nt-response', minHcp: 13, maxHcp: 15, balanced: true, text: '13–15 points, balanced' };
      }
      if (jumpBy >= 1) return nat('jump-shift', 5, 17, undefined, { forcing: true, gameForcing: true });
      if (level === 1) return nat('new-suit', 4, 6, undefined, { forcing: true });
      return nat('new-suit', 4, 10, undefined, { forcing: true });
    }

    case 'response-competitive': {
      const oc = ctx.opening!.call as { level: number; strain: Strain };
      if (strain === oc.strain) {
        if (jumpBy === 0) return nat('raise', 3, 6, 9);
        if (jumpBy === 1) return nat('limit-raise', 3, 10, 12);
        return nat('game-raise', 4, 13);
      }
      if (strain === NT) {
        if (level === 1) return nat('nt-response', 0, 8, 10);
        if (level === 2) return nat('nt-response', 0, 11, 12);
        return nat('nt-response', 0, 13, 15);
      }
      if (level === 1) return nat('new-suit', 4, 6, undefined, { forcing: true });
      return nat('new-suit', 5, 10, undefined, { forcing: true });
    }

    case 'overcall': {
      if (strain === NT) {
        if (level === 1) return { kind: 'nt-overcall', minHcp: 15, maxHcp: 18, balanced: true, text: '15–18 points, balanced, a stopper in their suit' };
        return { kind: 'nt-overcall', minHcp: 16, balanced: true, text: 'Strong, balanced, stoppers in their suit' };
      }
      if (jumpBy >= 1) return { ...nat('weak-jump-overcall', 6, 5, 10), text: `Weak jump overcall: six ${SUIT_WORD[suit]}, 5–10 points` };
      if (level === 1) return nat('overcall', 5, 8, 16);
      return nat('overcall', 5, 11, 16);
    }

    case 'advance': {
      if (pardLast?.kind === 'nt-overcall') {
        if (strain === NT) return nat('advance', 0, level >= 3 ? 9 : 7, level >= 3 ? undefined : 8);
        if (level >= 4) return nat('advance', 6, 9);
        return { ...nat('advance', 5, 0, 7), text: `Weak: long ${SUIT_WORD[suit]}, wants to play there` };
      }
      if (pardLast?.kind === 'takeout-double') {
        if (strain === NT) return nat('advance', 0, jumpBy ? 11 : 6, jumpBy ? 12 : 10);
        if (jumpBy >= 2) return nat('advance', 4, 12);
        if (jumpBy === 1) return nat('advance', 4, 9, 11);
        return nat('advance', 4, 0, 8);
      }
      const pardSuit = pardLast?.suit;
      if (pardSuit !== undefined && strain === pardSuit) {
        if (jumpBy === 0) return nat('raise', 3, 8, 10);
        if (jumpBy === 1) return nat('limit-raise', 3, 11, 12);
        return nat('game-raise', 3, 13);
      }
      if (strain === NT) return nat('advance', 0, level >= 3 ? 13 : 9);
      return nat('advance', 5, 10);
    }

    case 'later':
      return rebidMeaning(ctx, call, jumpBy, false);
  }
}

/** Meaning of a natural bid later in the auction. */
function rebidMeaning(ctx: Ctx, call: { type: 'bid'; level: number; strain: Strain }, jumpBy: number, openerRebid: boolean): Meaning {
  const { level, strain } = call;
  const suit = strain as Suit;
  const me = ctx.info[ctx.seat];
  const pard = ctx.info[ctx.partner];
  // Strength implied by choosing this level, given what partner has shown.
  const implied = Math.max(0, (NEED[Math.min(level, 7)] ?? 0) - Math.round(estimateHcp(pard)) - (jumpBy > 0 ? 0 : 3));
  let minHcp = Math.max(me.minHcp, Math.min(implied, me.maxHcp));
  if (openerRebid && jumpBy >= 1) minHcp = Math.max(minHcp, 16);
  const already = [...ctx.my].some((e) => e.call.type === 'bid' && (e.call as { strain: Strain }).strain === strain && !meaningAt(ctx, e).artificial);
  const pardShown = strain !== NT && pard.minLen[suit] >= 3;
  if (strain === NT) return { kind: 'rebid', minHcp, balanced: true, text: `No-trumps, ${range(minHcp)}` };
  if (pardShown) {
    const ml = Math.max(8 - pard.minLen[suit], 3);
    return { kind: 'rebid', suit, minLen: ml, minHcp, text: `Supports partner’s ${SUIT_WORD[suit]}` };
  }
  if (already) return { kind: 'rebid', suit, minLen: Math.max(me.minLen[suit] + 1, 6), minHcp, text: `Long ${SUIT_WORD[suit]} (six or more)` };
  return { kind: 'rebid', suit, minLen: 4, minHcp, forcing: level < 4 && ctx.opening?.seat === ctx.partner, text: `A new suit: four or more ${SUIT_WORD[suit]}` };
}

/** Apply a meaning to what is known about a seat. */
export function applyMeaning(i: SeatInfo, m: Meaning, kind?: Category): SeatInfo {
  const n: SeatInfo = { ...i, minLen: [...i.minLen] };
  if (m.minHcp !== undefined) n.minHcp = Math.max(n.minHcp, Math.min(m.minHcp, n.maxHcp));
  if (m.maxHcp !== undefined) n.maxHcp = Math.max(n.minHcp, Math.min(n.maxHcp, m.maxHcp));
  if (m.suit !== undefined && m.minLen) n.minLen[m.suit] = Math.max(n.minLen[m.suit], m.minLen);
  for (const s of m.shows ?? []) n.minLen[s.suit] = Math.max(n.minLen[s.suit], s.minLen);
  if (m.balanced) n.balanced = true;
  if (kind === 'opening' && m.kind === 'pass') n.passedHand = true;
  return n;
}

/** Interpret a whole auction. */
export function interpretAuction(dealer: Seat, auction: readonly AuctionEntry[]): { meanings: Meaning[]; info: SeatInfo[] } {
  const meanings: Meaning[] = [];
  let info: SeatInfo[] = [freshInfo(), freshInfo(), freshInfo(), freshInfo()];
  for (let k = 0; k < auction.length; k++) {
    const ctx = buildCtx(dealer, auction.slice(0, k), meanings, info);
    const m = describe(ctx, auction[k].call);
    meanings.push(m);
    info = info.map((x, s) => (s === auction[k].seat ? applyMeaning(x, m, ctx.category) : x));
  }
  return { meanings, info };
}

/** Context for the seat whose turn it is. */
export function contextFor(dealer: Seat, auction: readonly AuctionEntry[]): Ctx {
  const { meanings, info } = interpretAuction(dealer, auction);
  return buildCtx(dealer, auction, meanings, info);
}

export { STRAIN_SHORT, SUIT_WORD };
