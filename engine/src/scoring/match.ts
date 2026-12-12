import { Seat, Side, nextSeat, sideOf } from '../cards';
import { Contract } from '../auction';
import { HandConfig, HandState } from '../hand';
import { ContractScore, PART_SCORE_BONUS, duplicateScore, gameBonus, scoreContract } from './contract';
import { boardDealer, boardVulnerability, chicagoVulnerability, honours, toImps } from './tables';

/** The six ways to play. */
export type GameType = 'easy' | 'rubber' | 'chicago' | 'duplicate' | 'mini' | 'honeymoon';
/** How a game is scored. Bridge for two (honeymoon) uses one of the others. */
export type ScoringMethod = 'easy' | 'rubber' | 'chicago' | 'duplicate' | 'mini';

export interface MatchConfig {
  type: GameType;
  /** Scoring for Bridge for two. Default 'easy'. */
  honeymoonScoring?: Exclude<ScoringMethod, 'mini'>;
  /** Dealer of the first hand (not used in Duplicate, where the board decides). Default North. */
  firstDealer?: Seat;
}

export const scoringOf = (c: MatchConfig): ScoringMethod =>
  c.type === 'honeymoon' ? c.honeymoonScoring ?? 'easy' : c.type;

export type ScoreKind =
  | 'contract' // trick points for the contract
  | 'overtricks'
  | 'insult'
  | 'slam'
  | 'game'
  | 'part-score'
  | 'undertricks'
  | 'honours'
  | 'rubber' // rubber bonus
  | 'unfinished-part-score'; // Chicago: +100 after deal 4

export const SCORE_KIND_LABELS: Record<ScoreKind, string> = {
  contract: 'Contract',
  overtricks: 'Overtricks',
  insult: 'Making a doubled contract',
  slam: 'Slam bonus',
  game: 'Game bonus',
  'part-score': 'Part-score bonus',
  undertricks: 'Undertricks',
  honours: 'Honours',
  rubber: 'Rubber bonus',
  'unfinished-part-score': 'Part-score at end of round',
};

export interface ScoreEntry {
  side: Side;
  points: number;
  kind: ScoreKind;
  /** Rubber/Chicago score sheet: trick points go below the line, everything else above. */
  line: 'above' | 'below';
}

export interface OtherTableResult {
  contract: Contract | null;
  /** Tricks taken by the declaring side. */
  tricks: number;
  /** Score from North–South's point of view. */
  nsScore: number;
}

export interface HandResult {
  /** 1-based count of hands that were played (passed-out redeals are not counted, except in Duplicate). */
  handNumber: number;
  board?: number;
  dealer: Seat;
  vulnerable: [boolean, boolean];
  contract: Contract | null;
  /** Tricks taken by declarer's side. */
  tricks: number;
  score: ContractScore | null;
  entries: ScoreEntry[];
  /** Points each side scored on this hand. */
  handPoints: [number, number];
  /** Duplicate-style score of this table from North–South's view. */
  nsScore: number;
  /** Duplicate only. */
  otherTable?: OtherTableResult;
  /** Duplicate only: IMPs from North–South's view. */
  imps?: number;
  /** The side that "won the hand" (more points, or IMPs in Duplicate); null if level. */
  winner: Side | null;
  /** Set when this hand finished a rubber (Rubber) or a round of four (Chicago). */
  completed?: { kind: 'rubber' | 'round'; number: number; totals: [number, number] };
}

export interface MatchState {
  config: MatchConfig;
  scoring: ScoringMethod;
  /** Dealer and setup of the next hand. */
  dealer: Seat;
  /** Duplicate: next board number. */
  board: number;
  /** Hands played so far (scored hands). */
  handsPlayed: number;
  rubber: { games: [number, number]; below: [number, number]; number: number; totals: [number, number] };
  chicago: { deal: number; below: [number, number]; round: number; totals: [number, number] };
  /** Running total of points for each side over the whole session. */
  totals: [number, number];
  /** Duplicate: running IMPs for each side. */
  imps: [number, number];
  history: HandResult[];
}

export function newMatch(config: MatchConfig): MatchState {
  const scoring = scoringOf(config);
  return {
    config: { ...config },
    scoring,
    dealer: scoring === 'duplicate' ? 0 : config.firstDealer ?? 0,
    board: 1,
    handsPlayed: 0,
    rubber: { games: [0, 0], below: [0, 0], number: 1, totals: [0, 0] },
    chicago: { deal: 1, below: [0, 0], round: 1, totals: [0, 0] },
    totals: [0, 0],
    imps: [0, 0],
    history: [],
  };
}

/** Rules settings for the next hand of the match. */
export function nextHandConfig(m: MatchState): HandConfig & { board?: number; chicagoDeal?: number } {
  const s = m.scoring;
  let vulnerable: [boolean, boolean] = [false, false];
  let dealer = m.dealer;
  if (s === 'duplicate') {
    dealer = boardDealer(m.board);
    vulnerable = boardVulnerability(m.board);
  } else if (s === 'rubber') {
    vulnerable = [m.rubber.games[0] > 0, m.rubber.games[1] > 0];
  } else if (s === 'chicago') {
    vulnerable = chicagoVulnerability(m.chicago.deal, dealer);
  }
  return {
    dealer,
    vulnerable,
    allowDoubles: s === 'rubber' || s === 'chicago' || s === 'duplicate',
    minibridge: s === 'mini',
    ...(s === 'duplicate' ? { board: m.board } : {}),
    ...(s === 'chicago' ? { chicagoDeal: m.chicago.deal } : {}),
  };
}

function cloneMatch(m: MatchState): MatchState {
  return {
    ...m,
    config: { ...m.config },
    rubber: { ...m.rubber, games: [...m.rubber.games] as [number, number], below: [...m.rubber.below] as [number, number], totals: [...m.rubber.totals] as [number, number] },
    chicago: { ...m.chicago, below: [...m.chicago.below] as [number, number], totals: [...m.chicago.totals] as [number, number] },
    totals: [...m.totals] as [number, number],
    imps: [...m.imps] as [number, number],
    history: [...m.history],
  };
}

export interface RecordOutcome {
  match: MatchState;
  /** null when the hand is simply redealt (passed out, or Minibridge 20–20) and not scored. */
  result: HandResult | null;
}

/**
 * Score a finished hand and move the match on to the next deal.
 * Duplicate needs the result of the same board at the other table.
 */
export function recordHand(prev: MatchState, hand: HandState, otherTable?: OtherTableResult): RecordOutcome {
  if (hand.phase !== 'done') throw new Error('The hand is not finished');
  const m = cloneMatch(prev);
  const s = m.scoring;
  const { dealer, vulnerable } = hand.config;

  // A redeal: no score (except Duplicate, where a passed-out board scores 0).
  if (hand.noPlay && s !== 'duplicate') {
    // Chicago: the same dealer deals again. Otherwise the deal passes on.
    if (s !== 'chicago') m.dealer = nextSeat(m.dealer);
    return { match: m, result: null };
  }

  const entries: ScoreEntry[] = [];
  const add = (side: Side, points: number, kind: ScoreKind, line: 'above' | 'below' = 'above') => {
    if (points > 0) entries.push({ side, points, kind, line });
  };

  const c = hand.contract && !hand.noPlay ? hand.contract : null;
  let score: ContractScore | null = null;
  let tricks = 0;
  let nsScore = 0;
  let completed: HandResult['completed'];

  if (c) {
    const side = sideOf(c.declarer);
    const vul = vulnerable[side];
    tricks = hand.tricksWon[side];
    score = scoreContract(c, tricks, vul);
    const dup = duplicateScore(c, tricks, vul);
    nsScore = side === 0 ? dup : -dup;
    if (!score.made) add((1 - side) as Side, score.undertrickPoints, 'undertricks');
    else {
      add(side, score.trickPoints, 'contract', 'below');
      add(side, score.overtrickPoints, 'overtricks');
      add(side, score.insult, 'insult');
      add(side, score.slamBonus, 'slam');
    }

    if (s === 'easy' || s === 'mini' || s === 'duplicate') {
      if (score.made) {
        if (score.trickPoints >= 100) add(side, gameBonus(vul), 'game');
        else add(side, PART_SCORE_BONUS, 'part-score');
      }
    } else if (s === 'rubber') {
      const hn = honours(c.strain, hand.original);
      if (hn) add(hn.side, hn.points, 'honours');
      if (score.made) {
        m.rubber.below[side] += score.trickPoints;
        if (m.rubber.below[side] >= 100) {
          m.rubber.games[side]++;
          m.rubber.below = [0, 0];
          if (m.rubber.games[side] === 2) {
            add(side, m.rubber.games[1 - side] === 0 ? 700 : 500, 'rubber');
          }
        }
      }
    } else if (s === 'chicago') {
      if (score.made) {
        m.chicago.below[side] += score.trickPoints;
        if (m.chicago.below[side] >= 100) {
          add(side, gameBonus(vul), 'game');
          m.chicago.below = [0, 0];
        }
      }
    }
  }

  // Chicago: after deal 4, +100 to a side with an unconverted part-score.
  if (s === 'chicago' && m.chicago.deal === 4) {
    for (const sd of [0, 1] as Side[]) if (m.chicago.below[sd] > 0) add(sd, 100, 'unfinished-part-score');
  }

  const handPoints: [number, number] = [0, 0];
  for (const e of entries) handPoints[e.side] += e.points;
  m.totals[0] += handPoints[0];
  m.totals[1] += handPoints[1];

  let imps: number | undefined;
  let winner: Side | null = handPoints[0] > handPoints[1] ? 0 : handPoints[1] > handPoints[0] ? 1 : null;

  if (s === 'duplicate') {
    if (!otherTable) throw new Error('Duplicate needs the other table’s result');
    if (!c) nsScore = 0;
    imps = toImps(nsScore - otherTable.nsScore);
    if (imps > 0) m.imps[0] += imps;
    else if (imps < 0) m.imps[1] -= imps;
    winner = imps > 0 ? 0 : imps < 0 ? 1 : null;
  }

  if (s === 'rubber') {
    m.rubber.totals[0] += handPoints[0];
    m.rubber.totals[1] += handPoints[1];
    if (entries.some((e) => e.kind === 'rubber')) {
      completed = { kind: 'rubber', number: m.rubber.number, totals: [...m.rubber.totals] as [number, number] };
      m.rubber = { games: [0, 0], below: [0, 0], number: m.rubber.number + 1, totals: [0, 0] };
    }
  }
  if (s === 'chicago') {
    m.chicago.totals[0] += handPoints[0];
    m.chicago.totals[1] += handPoints[1];
    if (m.chicago.deal === 4) {
      completed = { kind: 'round', number: m.chicago.round, totals: [...m.chicago.totals] as [number, number] };
      m.chicago = { deal: 1, below: [0, 0], round: m.chicago.round + 1, totals: [0, 0] };
    } else {
      m.chicago.deal++;
    }
  }

  m.handsPlayed++;
  const result: HandResult = {
    handNumber: m.handsPlayed,
    ...(s === 'duplicate' ? { board: m.board, otherTable, imps } : {}),
    dealer,
    vulnerable: [...vulnerable] as [boolean, boolean],
    contract: c ? { ...c } : null,
    tricks,
    score,
    entries,
    handPoints,
    nsScore,
    winner,
    ...(completed ? { completed } : {}),
  };
  m.history.push(result);
  if (s === 'duplicate') m.board++;
  m.dealer = s === 'duplicate' ? boardDealer(m.board) : nextSeat(m.dealer);
  return { match: m, result };
}
