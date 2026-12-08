/**
 * Capsa Susun — arrangements, fouls, special hands, royalties and pairwise scoring.
 */
import type { PCard } from './cards';
import { HAND, compareHands, evaluate, type HandValue } from './hands';

export interface Arrangement {
  front: PCard[]; // 3 cards
  middle: PCard[]; // 5 cards
  back: PCard[]; // 5 cards
}

export const ROWS = ['front', 'middle', 'back'] as const;
export type Row = (typeof ROWS)[number];

export interface RowValues { front: HandValue; middle: HandValue; back: HandValue }

export function rowValues(a: Arrangement): RowValues {
  return { front: evaluate(a.front), middle: evaluate(a.middle), back: evaluate(a.back) };
}

/** "Mati": the back must beat or equal the middle, and the middle the front. */
export function isFoul(v: RowValues): boolean {
  return compareHands(v.back, v.middle) < 0 || compareHands(v.middle, v.front) < 0;
}

/** Bonus points for strong rows (only paid when the arrangement is not foul). */
export const ROYALTIES: { row: Row; cat: number; points: number }[] = [
  { row: 'front', cat: HAND.trips, points: 3 },
  { row: 'middle', cat: HAND.fullHouse, points: 2 },
  { row: 'middle', cat: HAND.quads, points: 8 },
  { row: 'middle', cat: HAND.straightFlush, points: 10 },
  { row: 'back', cat: HAND.quads, points: 4 },
  { row: 'back', cat: HAND.straightFlush, points: 5 }
];

export function royaltyOf(row: Row, v: HandValue): number {
  return ROYALTIES.find(r => r.row === row && r.cat === v.cat)?.points ?? 0;
}

export function royalties(v: RowValues): Record<Row, number> {
  return { front: royaltyOf('front', v.front), middle: royaltyOf('middle', v.middle), back: royaltyOf('back', v.back) };
}

/* ------------------------------------------------------------------------- */
/* Special hands (win outright, no row comparison)                            */
/* ------------------------------------------------------------------------- */

export type NaturalKey = 'dragon' | 'sixPairs' | 'threeFlush' | 'threeStraight';
export const NATURAL_POINTS: Record<NaturalKey, number> = { dragon: 13, sixPairs: 3, threeFlush: 3, threeStraight: 3 };

/** Special hand of 13 cards as dealt (dragon, six pairs) or as arranged (three flushes / straights). */
export function naturalOf(cards: readonly PCard[], a?: Arrangement): NaturalKey | null {
  const ranks = new Set(cards.map(c => c.rank));
  if (ranks.size === 13) return 'dragon';
  const count = new Map<number, number>();
  for (const c of cards) count.set(c.rank, (count.get(c.rank) ?? 0) + 1);
  const pairs = [...count.values()].reduce((s, n) => s + Math.floor(n / 2), 0);
  if (pairs >= 6) return 'sixPairs';
  if (a) {
    const flush = (r: PCard[]) => r.every(c => c.suit === r[0].suit);
    if (flush(a.front) && flush(a.middle) && flush(a.back)) return 'threeFlush';
    const straight3 = (r: PCard[]) => {
      const s = r.map(c => c.rank).sort((x, y) => x - y);
      return (s[1] === s[0] + 1 && s[2] === s[1] + 1) || s.join() === '2,3,14';
    };
    const v = rowValues(a);
    if (straight3(a.front) && v.middle.cat === HAND.straight && v.back.cat === HAND.straight) return 'threeStraight';
  }
  return null;
}

/* ------------------------------------------------------------------------- */
/* One player against another                                                */
/* ------------------------------------------------------------------------- */

export interface Matchup {
  /** Per row: +1 A wins, -1 B wins, 0 tie (from A's point of view). */
  rows: Record<Row, number>;
  /** All three rows won by one side (score doubled). */
  sweep: 'a' | 'b' | null;
  /** Points A gets from B (negative = A pays B). */
  points: number;
  reason: 'normal' | 'foulA' | 'foulB' | 'bothFoul' | 'naturalA' | 'naturalB' | 'bothNatural';
}

export interface Seat {
  arrangement: Arrangement;
  values: RowValues;
  foul: boolean;
  natural: NaturalKey | null;
}

export function seatOf(cards: readonly PCard[], arrangement: Arrangement): Seat {
  const values = rowValues(arrangement);
  const foul = isFoul(values);
  return { arrangement, values, foul, natural: naturalOf(cards, foul ? undefined : arrangement) };
}

export function matchup(a: Seat, b: Seat): Matchup {
  const none: Record<Row, number> = { front: 0, middle: 0, back: 0 };
  if (a.natural || b.natural) {
    const pa = a.natural ? NATURAL_POINTS[a.natural] : 0;
    const pb = b.natural ? NATURAL_POINTS[b.natural] : 0;
    return { rows: none, sweep: null, points: pa - pb, reason: a.natural && b.natural ? 'bothNatural' : a.natural ? 'naturalA' : 'naturalB' };
  }
  if (a.foul && b.foul) return { rows: none, sweep: null, points: 0, reason: 'bothFoul' };
  if (a.foul || b.foul) {
    // A foul loses every row and is swept (x2); the other side also collects its bonuses.
    const winner = a.foul ? b : a;
    const r = royalties(winner.values);
    const pts = 3 * 2 + r.front + r.middle + r.back;
    const sign = a.foul ? -1 : 1;
    return { rows: { front: sign, middle: sign, back: sign }, sweep: a.foul ? 'b' : 'a', points: sign * pts, reason: a.foul ? 'foulA' : 'foulB' };
  }
  const rows = {} as Record<Row, number>;
  let sum = 0;
  for (const row of ['front', 'middle', 'back'] as Row[]) {
    const c = compareHands(a.values[row], b.values[row]);
    rows[row] = c > 0 ? 1 : c < 0 ? -1 : 0;
    sum += rows[row];
  }
  const sweep = sum === 3 ? 'a' : sum === -3 ? 'b' : null;
  if (sweep) sum *= 2;
  const ra = royalties(a.values);
  const rb = royalties(b.values);
  sum += ra.front + ra.middle + ra.back - (rb.front + rb.middle + rb.back);
  return { rows, sweep, points: sum, reason: 'normal' };
}

/* ------------------------------------------------------------------------- */
/* Chips                                                                     */
/* ------------------------------------------------------------------------- */

/**
 * Settles one round in chips. Every pair pays `points x chipPerPoint`, but nobody
 * can lose more than they have: a short player's payments are scaled down
 * proportionally, so the total stays zero-sum and nobody goes below 0.
 */
export function settleChips(
  ids: string[],
  chips: Record<string, number>,
  pairPoints: (a: string, b: string) => number,
  chipPerPoint: number
): Record<string, number> {
  type Debt = { from: string; to: string; amount: number };
  const debts: Debt[] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const p = pairPoints(ids[i], ids[j]) * chipPerPoint;
      if (p > 0) debts.push({ from: ids[j], to: ids[i], amount: p });
      else if (p < 0) debts.push({ from: ids[i], to: ids[j], amount: -p });
    }
  }
  // Scale down what each short player pays (a few passes settle the knock-on effects).
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    for (const id of ids) {
      const out = debts.filter(d => d.from === id).reduce((s, d) => s + d.amount, 0);
      const inc = debts.filter(d => d.to === id).reduce((s, d) => s + d.amount, 0);
      const can = chips[id] + inc;
      if (out > can + 1e-9 && out > 0) {
        const f = Math.max(0, can) / out;
        for (const d of debts) if (d.from === id) d.amount *= f;
        changed = true;
      }
    }
    if (!changed) break;
  }
  const delta: Record<string, number> = Object.fromEntries(ids.map(id => [id, 0]));
  for (const d of debts) {
    const amt = Math.floor(d.amount);
    delta[d.from] -= amt;
    delta[d.to] += amt;
  }
  for (const id of ids) if (chips[id] + delta[id] < 0) delta[id] = -chips[id]; // rounding guard
  return delta;
}
