import { Seat, Strain, STRAIN_SYMBOLS, STRAIN_NAMES, nextSeat, sideOf } from './cards';

export type Call =
  | { type: 'pass' }
  | { type: 'double' }
  | { type: 'redouble' }
  | { type: 'bid'; level: number; strain: Strain };

export const PASS: Call = { type: 'pass' };
export const DOUBLE: Call = { type: 'double' };
export const REDOUBLE: Call = { type: 'redouble' };
export const bid = (level: number, strain: Strain): Call => ({ type: 'bid', level, strain });

/** A bid's position in the bidding ladder: 1♣ = 0 … 7NT = 34. */
export const bidIndex = (level: number, strain: Strain): number => (level - 1) * 5 + strain;

export interface AuctionEntry {
  seat: Seat;
  call: Call;
}

export interface Contract {
  level: number; // 1–7
  strain: Strain;
  declarer: Seat;
  /** 0 = undoubled, 1 = doubled, 2 = redoubled */
  doubled: 0 | 1 | 2;
}

export const callsEqual = (a: Call, b: Call): boolean =>
  a.type === b.type && (a.type !== 'bid' || (b.type === 'bid' && a.level === b.level && a.strain === b.strain));

export function callLabel(c: Call): string {
  switch (c.type) {
    case 'pass': return 'Pass';
    case 'double': return 'X';
    case 'redouble': return 'XX';
    case 'bid': return `${c.level}${STRAIN_SYMBOLS[c.strain]}`;
  }
}

export function callName(c: Call): string {
  switch (c.type) {
    case 'pass': return 'Pass';
    case 'double': return 'Double';
    case 'redouble': return 'Redouble';
    case 'bid': return `${c.level} ${c.level === 1 && c.strain < 4 ? STRAIN_NAMES[c.strain].slice(0, -1) : STRAIN_NAMES[c.strain]}`;
  }
}

/** Parse "P", "Pass", "X", "XX", "1C", "3NT", "4♠". */
export function parseCall(text: string): Call {
  const t = text.trim().toUpperCase();
  if (t === 'P' || t === 'PASS') return PASS;
  if (t === 'X' || t === 'DBL' || t === 'DOUBLE') return DOUBLE;
  if (t === 'XX' || t === 'RDBL' || t === 'REDOUBLE') return REDOUBLE;
  const level = Number(t[0]);
  const rest = t.slice(1);
  const strainMap: Record<string, Strain> = { C: 0, D: 1, H: 2, S: 3, N: 4, NT: 4, '♣': 0, '♦': 1, '♥': 2, '♠': 3 };
  const strain = strainMap[rest];
  if (!(level >= 1 && level <= 7) || strain === undefined) throw new Error(`Bad call: ${text}`);
  return bid(level, strain);
}

export function contractLabel(c: Contract | null): string {
  if (!c) return 'Passed out';
  return `${c.level}${STRAIN_SYMBOLS[c.strain]}${c.doubled === 1 ? 'X' : c.doubled === 2 ? 'XX' : ''}`;
}

/** Last bid (not pass/double/redouble) in the auction. */
export function lastBid(auction: readonly AuctionEntry[]): (AuctionEntry & { call: { type: 'bid'; level: number; strain: Strain } }) | null {
  for (let i = auction.length - 1; i >= 0; i--) {
    const e = auction[i];
    if (e.call.type === 'bid') return e as AuctionEntry & { call: { type: 'bid'; level: number; strain: Strain } };
  }
  return null;
}

/** Last call that was not a pass. */
export function lastNonPass(auction: readonly AuctionEntry[]): AuctionEntry | null {
  for (let i = auction.length - 1; i >= 0; i--) if (auction[i].call.type !== 'pass') return auction[i];
  return null;
}

export function seatToCall(dealer: Seat, auction: readonly AuctionEntry[]): Seat {
  return nextSeat(dealer, auction.length);
}

export function isAuctionComplete(auction: readonly AuctionEntry[]): boolean {
  if (auction.length < 4) return false;
  if (!lastBid(auction)) return auction.length >= 4; // four passes
  const n = auction.length;
  return auction[n - 1].call.type === 'pass' && auction[n - 2].call.type === 'pass' && auction[n - 3].call.type === 'pass';
}

export const isPassedOut = (auction: readonly AuctionEntry[]): boolean =>
  auction.length >= 4 && !lastBid(auction);

export type CallError = 'auction-over' | 'not-your-turn' | 'insufficient-bid' | 'cannot-double' | 'cannot-redouble' | 'doubles-not-allowed' | 'bad-bid';

/** Why a call is illegal, or null if it is legal. */
export function checkCall(
  dealer: Seat,
  auction: readonly AuctionEntry[],
  seat: Seat,
  call: Call,
  allowDoubles = true,
): CallError | null {
  if (isAuctionComplete(auction)) return 'auction-over';
  if (seat !== seatToCall(dealer, auction)) return 'not-your-turn';
  switch (call.type) {
    case 'pass':
      return null;
    case 'bid': {
      if (!Number.isInteger(call.level) || call.level < 1 || call.level > 7 || ![0, 1, 2, 3, 4].includes(call.strain)) return 'bad-bid';
      const lb = lastBid(auction);
      if (lb && bidIndex(call.level, call.strain) <= bidIndex(lb.call.level, lb.call.strain)) return 'insufficient-bid';
      return null;
    }
    case 'double': {
      if (!allowDoubles) return 'doubles-not-allowed';
      const l = lastNonPass(auction);
      // Only an opponent's bid, and not one that is already doubled.
      if (!l || l.call.type !== 'bid' || sideOf(l.seat) === sideOf(seat)) return 'cannot-double';
      return null;
    }
    case 'redouble': {
      if (!allowDoubles) return 'doubles-not-allowed';
      const l = lastNonPass(auction);
      // Only an opponent's double of our side's bid.
      if (!l || l.call.type !== 'double' || sideOf(l.seat) === sideOf(seat)) return 'cannot-redouble';
      return null;
    }
  }
}

/** Every legal call for the seat whose turn it is. */
export function legalCalls(dealer: Seat, auction: readonly AuctionEntry[], allowDoubles = true): Call[] {
  if (isAuctionComplete(auction)) return [];
  const seat = seatToCall(dealer, auction);
  const out: Call[] = [PASS];
  if (checkCall(dealer, auction, seat, DOUBLE, allowDoubles) === null) out.push(DOUBLE);
  if (checkCall(dealer, auction, seat, REDOUBLE, allowDoubles) === null) out.push(REDOUBLE);
  const lb = lastBid(auction);
  const from = lb ? bidIndex(lb.call.level, lb.call.strain) + 1 : 0;
  for (let i = from; i < 35; i++) out.push(bid(Math.floor(i / 5) + 1, (i % 5) as Strain));
  return out;
}

/**
 * The final contract once the auction is over (null if passed out).
 * Declarer is the first player of the winning side to have named the final strain.
 */
export function finalContract(auction: readonly AuctionEntry[]): Contract | null {
  const lb = lastBid(auction);
  if (!lb) return null;
  const side = sideOf(lb.seat);
  const first = auction.find((e) => e.call.type === 'bid' && e.call.strain === lb.call.strain && sideOf(e.seat) === side)!;
  const after = auction.slice(auction.indexOf(lb) + 1);
  const doubled = after.some((e) => e.call.type === 'redouble') ? 2 : after.some((e) => e.call.type === 'double') ? 1 : 0;
  return { level: lb.call.level, strain: lb.call.strain, declarer: first.seat, doubled };
}

/** Lay the auction out in four columns W N E S (as on a score card), starting with the dealer's column. */
export function auctionGrid(dealer: Seat, auction: readonly AuctionEntry[], columns: Seat[] = [3, 0, 1, 2]): (AuctionEntry | null)[][] {
  const rows: (AuctionEntry | null)[][] = [];
  let col = columns.indexOf(dealer);
  let row: (AuctionEntry | null)[] = Array(col).fill(null);
  for (const e of auction) {
    row.push(e);
    col++;
    if (col === 4) { rows.push(row); row = []; col = 0; }
  }
  if (row.length) rows.push([...row, ...Array(4 - row.length).fill(null)]);
  return rows;
}
