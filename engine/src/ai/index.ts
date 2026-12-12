/**
 * Computer players: one entry point for every decision, three difficulty levels,
 * hints, and playing a whole deal out (the "other table" in Duplicate).
 *
 * Decisions are deterministic for a given (state, seed), so the server can
 * replay a game exactly.
 */
import { CardId, Seat, Strain, NT, SUITS, SEATS, hcp, isMajor, suitLength, sideOf, partnerOf, suitOf, rankOf, cardsInSuit, isBalanced, STRAIN_NAMES } from '../cards';
import { HandAction, HandConfig, HandState, applyAction, cloneHand, controllerOf, legalCardsNow, newHand, seatToAct } from '../hand';
import { Hands } from '../deal';
import { createRng, Rng } from '../rng';
import { beats, legalCards, trickWinner } from '../play';
import { chooseCall, Difficulty } from './bidding';
import { heuristicCard, makeView, PlayDecision } from './cardplay';
import { interpretAuction, SeatInfo } from './auctionInfo';

export type { Difficulty } from './bidding';

export interface AiOptions {
  difficulty: Difficulty;
  /** Seed for the computer's random choices (derived from the deal's seed). */
  seed: string;
  /** Expert: number of layouts sampled per decision. */
  samples?: number;
}

export interface AiDecision {
  action: HandAction;
  why: string;
}

const rngFor = (s: HandState, seed: string): Rng => createRng(`ai:${seed}:${s.actions.length}`);

/** The computer's action for whoever is to act now. */
export function computerAction(s: HandState, opts: AiOptions): AiDecision {
  const seat = seatToAct(s);
  if (seat === null) throw new Error('The hand is over');
  const rng = rngFor(s, opts.seed);
  switch (s.phase) {
    case 'auction': {
      const d = chooseCall(s.config.dealer, s.auction, s.hands[seat], { allowDoubles: s.config.allowDoubles, difficulty: opts.difficulty });
      return { action: { type: 'call', seat, call: d.call }, why: d.why };
    }
    case 'choose': {
      const c = chooseContract(s);
      return { action: { type: 'choose', seat, strain: c.strain, game: c.game }, why: c.why };
    }
    case 'play': {
      const d = chooseCard(s, opts, rng);
      return { action: { type: 'card', seat, card: d.card }, why: d.why };
    }
    default:
      throw new Error('The hand is over');
  }
}

/** A hint for the player who must decide now. Uses the strongest play engine. */
export function hint(s: HandState, seed = 'hint'): AiDecision {
  return computerAction(s, { difficulty: 'expert', seed, samples: 24 });
}

export function chooseCard(s: HandState, opts: AiOptions, rng: Rng = rngFor(s, opts.seed)): PlayDecision {
  const legal = legalCardsNow(s);
  if (legal.length === 1) return { card: legal[0], why: 'The only legal card' };
  const info = s.config.minibridge ? undefined : interpretAuction(s.config.dealer, s.auction).info;
  // Beginner: rules of thumb, with the odd careless card.
  if (opts.difficulty === 'beginner') {
    if (rng.next() < 0.15) return { card: rng.pick(legal), why: 'A quick guess' };
    return heuristicCard(s, info);
  }
  // Normal: a light look-ahead. Expert: a deeper one that also uses the bidding.
  if (opts.difficulty === 'normal') return monteCarloCard(s, undefined, rng, opts.samples ?? 6);
  return monteCarloCard(s, info, rng, opts.samples ?? 20);
}

// -------------------------------------------------------------------------------------------
// Expert: sample possible layouts of the unseen cards and look ahead.
// -------------------------------------------------------------------------------------------

/** Group cards that are equivalent (touching in rank once played cards are removed). */
function distinctCandidates(s: HandState, legal: CardId[], played: Set<CardId>): CardId[] {
  const seat = seatToAct(s)!;
  const hand = new Set(s.hands[seat]);
  const out: CardId[] = [];
  const sorted = [...legal].sort((a, b) => a - b);
  for (const c of sorted) {
    const prev = out[out.length - 1];
    if (prev !== undefined && suitOf(prev) === suitOf(c)) {
      let touching = true;
      for (let r = rankOf(prev) + 1; r < rankOf(c); r++) {
        const id = suitOf(c) * 13 + r - 2;
        if (!hand.has(id) && !played.has(id)) { touching = false; break; }
      }
      if (touching) continue; // equivalent to prev (keep the lower)
    }
    out.push(c);
  }
  return out;
}

/** Play a card in place (fast, no checks) — for look-ahead only. */
function playInPlace(s: HandState, seat: Seat, card: CardId): void {
  s.hands[seat] = s.hands[seat].filter((c) => c !== card);
  const t = s.trick!;
  t.cards.push({ seat, card });
  if (t.cards.length === 4) {
    const w = trickWinner(t.cards, s.contract!.strain);
    t.winner = w;
    s.tricks.push(t);
    s.tricksWon[sideOf(w)]++;
    if (s.tricks.length === 13) { s.trick = null; s.phase = 'done'; }
    else s.trick = { leader: w, cards: [] };
  }
}

function rollout(s: HandState, info?: SeatInfo[]): void {
  let guard = 0;
  while (s.phase === 'play' && guard++ < 60) {
    const seat = seatToAct(s)!;
    const legal = legalCards(s.hands[seat], s.trick!.cards);
    const card = legal.length === 1 ? legal[0] : heuristicCard(s, info).card;
    playInPlace(s, seat, card);
  }
}

/** Deal the unseen cards to the hidden hands, consistent with what is known. */
function sampleLayout(s: HandState, v: ReturnType<typeof makeView>, info: SeatInfo[] | undefined, rng: Rng): Hands | null {
  const hidden = SEATS.filter((x) => !v.visible[x]);
  if (!hidden.length) return s.hands.map((h) => [...h]) as Hands;
  const pool: CardId[] = [];
  for (const x of hidden) pool.push(...s.hands[x]); // only used as the set of unseen cards
  const playedBy: CardId[][] = [[], [], [], []];
  for (const t of s.trick ? [...s.tricks, s.trick] : s.tricks) for (const tc of t.cards) playedBy[tc.seat].push(tc.card);

  const ok = (seat: Seat, cards: CardId[], strict: number): boolean => {
    for (const su of SUITS) if (v.void[seat][su] && cards.some((c) => suitOf(c) === su)) return false;
    if (strict >= 2 || !info) return true;
    const i = info[seat];
    const orig = [...cards, ...playedBy[seat]];
    const p = hcp(orig);
    const slack = strict === 0 ? 1 : 3;
    if (p < i.minHcp - slack || p > i.maxHcp + slack) return false;
    if (strict === 0) for (const su of SUITS) if (i.minLen[su] > 0 && suitLength(orig, su) < i.minLen[su]) return false;
    return true;
  };

  for (let attempt = 0; attempt < 240; attempt++) {
    const strict = attempt < 120 ? 0 : attempt < 200 ? 1 : 2;
    const deck = rng.shuffle([...pool]);
    const hands = s.hands.map((h) => [...h]) as Hands;
    // Respect voids: give each hidden seat cards only from suits it may hold.
    let k = 0;
    let fail = false;
    const counts = hidden.map((x) => s.hands[x].length);
    const assign: CardId[][] = hidden.map(() => []);
    for (const card of deck) {
      const allowed = hidden.map((x, i) => (assign[i].length < counts[i] && !v.void[x][suitOf(card)] ? i : -1)).filter((i) => i >= 0);
      if (!allowed.length) { fail = true; break; }
      assign[allowed[rng.int(allowed.length)]].push(card);
      k++;
    }
    if (fail) continue;
    hidden.forEach((x, i) => { hands[x] = assign[i]; });
    if (hidden.every((x, i) => ok(x, assign[i], strict))) return hands;
  }
  return null;
}

function monteCarloCard(s: HandState, info: SeatInfo[] | undefined, rng: Rng, samples: number): PlayDecision {
  const legal = legalCardsNow(s);
  const v = makeView(s, info);
  const cands = distinctCandidates(s, legal, v.played);
  const base = heuristicCard(s, info);
  if (cands.length === 1) return { card: cands[0], why: base.card === cands[0] ? base.why : 'These cards are all the same' };
  const seat = seatToAct(s)!;
  const side = sideOf(seat);
  const declSide = sideOf(s.contract!.declarer);
  const need = s.contract!.level + 6;
  const score = new Map<CardId, number>(cands.map((c) => [c, 0]));
  let n = 0;
  for (let i = 0; i < samples; i++) {
    const hands = sampleLayout(s, v, info, rng);
    if (!hands) break;
    n++;
    for (const c of cands) {
      const w = cloneHand(s);
      w.hands = hands.map((h) => [...h]) as Hands;
      playInPlace(w, seat, c);
      rollout(w, info);
      const mine = w.tricksWon[side];
      const goal = side === declSide ? w.tricksWon[declSide] >= need : w.tricksWon[declSide] < need;
      score.set(c, score.get(c)! + mine + (goal ? 2 : 0));
    }
  }
  if (!n) return base;
  // Prefer the heuristic's card on ties (it is also the explanation).
  const baseRep = cands.find((c) => c === base.card) ?? cands.find((c) => suitOf(c) === suitOf(base.card) && Math.abs(rankOf(c) - rankOf(base.card)) <= 1);
  let best = baseRep ?? cands[0];
  for (const c of cands) if (score.get(c)! > score.get(best)! + 0.001) best = c;
  if (best === baseRep) return { card: base.card, why: base.why };
  return { card: best, why: 'Looking ahead at many possible layouts, this card wins the most tricks' };
}

// -------------------------------------------------------------------------------------------
// Minibridge: declarer chooses the contract.
// -------------------------------------------------------------------------------------------

export function chooseContract(s: HandState): { strain: Strain; game: boolean; why: string } {
  const d = s.contract!.declarer;
  const both = [...s.hands[d], ...s.hands[partnerOf(d)]];
  const pts = hcp(s.hands[d]) + hcp(s.hands[partnerOf(d)]);
  const fits = SUITS.filter((x) => cardsInSuit(both, x).length >= 8)
    .sort((a, b) => (isMajor(b) ? 1 : 0) - (isMajor(a) ? 1 : 0) || cardsInSuit(both, b).length - cardsInSuit(both, a).length);
  const bal = isBalanced(s.hands[d]) && isBalanced(s.hands[partnerOf(d)]);
  let strain: Strain = fits.length ? fits[0] : NT;
  if (strain !== NT && !isMajor(strain) && pts >= 25 && pts < 29 && bal) strain = NT;
  const game = pts >= 25 && (strain === NT || isMajor(strain) || pts >= 28);
  const why = `${pts} points between you and dummy${fits.length ? `, ${cardsInSuit(both, fits[0]).length} ${STRAIN_NAMES[fits[0]]}` : ''}: choose ${STRAIN_NAMES[strain]}${game ? ' and go for game' : ' as a part-score'}`;
  return { strain, game, why };
}

// -------------------------------------------------------------------------------------------
// Whole deals.
// -------------------------------------------------------------------------------------------

/** Let four computer players bid and play a deal (the other table in Duplicate). */
export function playOutWithComputers(config: HandConfig, hands: Hands, opts: AiOptions): HandState {
  let s = newHand(config, hands);
  let guard = 0;
  while (s.phase !== 'done' && guard++ < 200) s = applyAction(s, computerAction(s, opts).action);
  return s;
}

/** Let the computer finish the play ("Play out the rest"). */
export function playOutRest(s: HandState, opts: AiOptions): HandState {
  let st = s;
  let guard = 0;
  while (st.phase === 'play' && guard++ < 60) st = applyAction(st, computerAction(st, opts).action);
  return st;
}

export { controllerOf, beats };
