/**
 * Capsa Susun — finding a good arrangement (bots and the "Arrange for me" button).
 * Tries every back row (C(13,5) = 1287) x middle row (C(8,5) = 56) = 72,072 splits,
 * keeps the legal ones and picks the best by a strength estimate per row.
 */
import { sortCards, type PCard } from './cards';
import { HAND, compareHands, evaluate, type HandValue } from './hands';
import { naturalOf, royaltyOf, type Arrangement } from './scoring';

function combos(n: number, k: number): number[][] {
  const out: number[][] = [];
  const cur: number[] = [];
  const rec = (start: number) => {
    if (cur.length === k) { out.push(cur.slice()); return; }
    for (let i = start; i <= n - (k - cur.length); i++) { cur.push(i); rec(i + 1); cur.pop(); }
  };
  rec(0);
  return out;
}
const C13_5 = combos(13, 5);
const C8_5 = combos(8, 5);

/**
 * Rough chance (0..1) that a row beats an average opponent row in the same
 * position. Front rows are judged on a 3-card scale, back rows face strong hands.
 */
function strength(v: HandValue, row: 'front' | 'middle' | 'back'): number {
  const hi = (v.kick[0] ?? 2) - 2; // 0..12
  if (row === 'front') {
    if (v.cat === HAND.trips) return 0.97 + hi * 0.002;
    if (v.cat === HAND.pair) return 0.45 + hi * 0.04;
    return 0.05 + hi * 0.025;
  }
  const base = row === 'middle'
    ? [0.05, 0.3, 0.6, 0.72, 0.82, 0.88, 0.94, 0.985, 0.995]
    : [0.0, 0.08, 0.28, 0.42, 0.55, 0.66, 0.8, 0.95, 0.99];
  const next = base[Math.min(8, v.cat + 1)] ?? 1;
  return base[v.cat] + (next - base[v.cat]) * (hi / 13);
}

/**
 * Best legal arrangement of 13 cards. Every 5-card and 3-card subset is evaluated
 * once (1287 + 286, keyed by bitmask) and the 72,072 splits are just lookups.
 */
export function bestArrangement(cards: readonly PCard[]): Arrangement {
  const hand = sortCards(cards);
  const five = new Map<number, HandValue>();
  for (const k of C13_5) five.set(k.reduce((m, i) => m | (1 << i), 0), evaluate(k.map(i => hand[i])));
  const three = new Map<number, HandValue>();
  const front3 = new Map<number, number>();
  const strengthCache = new Map<number, number>();
  const full = (1 << 13) - 1;
  let best: { back: number; middle: number; s: number } | null = null;
  for (const [backMask, backV] of five) {
    const sBack = strength(backV, 'back');
    const rest: number[] = [];
    for (let i = 0; i < 13; i++) if (!(backMask & (1 << i))) rest.push(i);
    for (const m of C8_5) {
      const midMask = (1 << rest[m[0]]) | (1 << rest[m[1]]) | (1 << rest[m[2]]) | (1 << rest[m[3]]) | (1 << rest[m[4]]);
      const midV = five.get(midMask) as HandValue;
      if (compareHands(backV, midV) < 0) continue;
      const frontMask = full & ~backMask & ~midMask;
      let frontV = three.get(frontMask);
      if (!frontV) {
        const idx: number[] = [];
        for (let i = 0; i < 13; i++) if (frontMask & (1 << i)) idx.push(i);
        frontV = evaluate(idx.map(i => hand[i]));
        three.set(frontMask, frontV);
        front3.set(frontMask, strength(frontV, 'front'));
      }
      if (compareHands(midV, frontV) < 0) continue;
      let sMid = strengthCache.get(midMask);
      if (sMid === undefined) { sMid = strength(midV, 'middle'); strengthCache.set(midMask, sMid); }
      const sFront = front3.get(frontMask) as number;
      const bonus = royaltyOf('front', frontV) + royaltyOf('middle', midV) + royaltyOf('back', backV);
      const s = sFront + sMid + sBack + Math.min(sFront, sMid, sBack) * 0.6 + bonus * 0.35;
      if (!best || s > best.s) best = { back: backMask, middle: midMask, s };
    }
  }
  const pick = (mask: number) => hand.filter((_, i) => mask & (1 << i));
  if (!best) return { back: hand.slice(0, 5), middle: hand.slice(5, 10), front: hand.slice(10) };
  return { back: pick(best.back), middle: pick(best.middle), front: pick(full & ~best.back & ~best.middle) };
}

/** Simple starting layout for a human: strongest cards at the back, sorted. */
export function initialLayout(cards: readonly PCard[]): Arrangement {
  const hand = sortCards(cards);
  return { back: hand.slice(0, 5), middle: hand.slice(5, 10), front: hand.slice(10) };
}

export { naturalOf };
