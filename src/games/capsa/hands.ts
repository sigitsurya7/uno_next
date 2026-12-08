/**
 * Capsa Susun — hand evaluation for the 3-card front row and the 5-card rows.
 * Both use one scale, so "back >= middle >= front" can be checked directly.
 */
import type { PCard } from './cards';

export const HAND = {
  high: 0,
  pair: 1,
  twoPair: 2,
  trips: 3,
  straight: 4,
  flush: 5,
  fullHouse: 6,
  quads: 7,
  straightFlush: 8
} as const;
export type HandCategory = (typeof HAND)[keyof typeof HAND];

export const HAND_KEYS = ['high', 'pair', 'twoPair', 'trips', 'straight', 'flush', 'fullHouse', 'quads', 'straightFlush'] as const;
export type HandKey = (typeof HAND_KEYS)[number];

export interface HandValue {
  cat: HandCategory;
  /** Tie-breakers, most significant first (ranks). */
  kick: number[];
  /** Royal flush (A-K-Q-J-10 of one suit) — shown by name, scored as a straight flush. */
  royal?: boolean;
}

/** Ranks grouped by how many times they appear, biggest groups first, then by rank. */
function groups(cards: readonly PCard[]): [number, number][] {
  const count = new Map<number, number>();
  for (const c of cards) count.set(c.rank, (count.get(c.rank) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
}

/** Highest card of a straight in these 5 distinct ranks, or 0. A-2-3-4-5 counts (5 high). */
function straightHigh(ranksDesc: number[]): number {
  if (ranksDesc.length !== 5) return 0;
  if (ranksDesc[0] - ranksDesc[4] === 4) return ranksDesc[0];
  if (ranksDesc.join() === '14,5,4,3,2') return 5;
  return 0;
}

export function evaluate(cards: readonly PCard[]): HandValue {
  const g = groups(cards);
  if (cards.length === 3) {
    if (g[0][1] === 3) return { cat: HAND.trips, kick: [g[0][0]] };
    if (g[0][1] === 2) return { cat: HAND.pair, kick: [g[0][0], g[1][0]] };
    return { cat: HAND.high, kick: g.map(x => x[0]) };
  }
  const flush = cards.every(c => c.suit === cards[0].suit);
  const distinct = g.map(x => x[0]);
  const sHigh = g.length === 5 ? straightHigh(distinct) : 0;
  if (flush && sHigh) return { cat: HAND.straightFlush, kick: [sHigh], royal: sHigh === 14 };
  if (g[0][1] === 4) return { cat: HAND.quads, kick: [g[0][0], g[1][0]] };
  if (g[0][1] === 3 && g[1][1] === 2) return { cat: HAND.fullHouse, kick: [g[0][0], g[1][0]] };
  if (flush) return { cat: HAND.flush, kick: distinct };
  if (sHigh) return { cat: HAND.straight, kick: [sHigh] };
  if (g[0][1] === 3) return { cat: HAND.trips, kick: [g[0][0], ...g.slice(1).map(x => x[0])] };
  if (g[0][1] === 2 && g[1][1] === 2) return { cat: HAND.twoPair, kick: [g[0][0], g[1][0], g[2][0]] };
  if (g[0][1] === 2) return { cat: HAND.pair, kick: distinct };
  return { cat: HAND.high, kick: distinct };
}

/** > 0 when a is stronger, < 0 when b is stronger, 0 on a tie. */
export function compareHands(a: HandValue, b: HandValue): number {
  if (a.cat !== b.cat) return a.cat - b.cat;
  const n = Math.min(a.kick.length, b.kick.length);
  for (let i = 0; i < n; i++) if (a.kick[i] !== b.kick[i]) return a.kick[i] - b.kick[i];
  return 0;
}

export function handKey(v: HandValue): HandKey | 'royalFlush' {
  return v.royal ? 'royalFlush' : HAND_KEYS[v.cat];
}
