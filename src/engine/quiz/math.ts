import type { RandomFn } from '../cards/deck';

/**
 * Mixed-operation arithmetic for the dealer quiz ("1 × 3 + 5", not just "1 + 5").
 * Every expression has an exact integer answer. One distractor is always the
 * result of the classic mistake of evaluating left-to-right (ignoring "kali dulu").
 */
export interface MathItem { expr: string; answer: number; trap: number | null }

const int = (rand: RandomFn, min: number, max: number) => min + Math.floor(rand() * (max - min + 1));

function level1(rand: RandomFn): MathItem {
  const a = int(rand, 2, 9), b = int(rand, 2, 9), c = int(rand, 1, 9);
  switch (int(rand, 0, 3)) {
    case 0: return { expr: `${a} × ${b} + ${c}`, answer: a * b + c, trap: null };
    case 1: return { expr: `${c} + ${a} × ${b}`, answer: c + a * b, trap: (c + a) * b };
    case 2: return { expr: `(${c} + ${a}) × ${b}`, answer: (c + a) * b, trap: c + a * b };
    default: {
      const big = a * b + c;
      return { expr: `${big} − ${a} × ${b}`, answer: big - a * b, trap: (big - a) * b };
    }
  }
}

function level2(rand: RandomFn): MathItem {
  switch (int(rand, 0, 3)) {
    case 0: {
      const a = int(rand, 3, 12), b = int(rand, 2, 9), c = int(rand, 2, 6), d = int(rand, 2, 6);
      return { expr: `${a} × ${b} − ${c} × ${d}`, answer: a * b - c * d, trap: (a * b - c) * d };
    }
    case 1: {
      const a = int(rand, 2, 9), b = int(rand, 2, 9), d = int(rand, 1, 6), c = d + int(rand, 1, 6);
      return { expr: `(${a} + ${b}) × (${c} − ${d})`, answer: (a + b) * (c - d), trap: a + b * c - d };
    }
    case 2: {
      const b = int(rand, 2, 9), q = int(rand, 2, 9), c = int(rand, 2, 9), d = int(rand, 2, 6);
      const x = b * q;
      return { expr: `${x} ÷ ${b} + ${c} × ${d}`, answer: q + c * d, trap: (q + c) * d };
    }
    default: {
      const a = int(rand, 2, 9), b = int(rand, 2, 9), c = int(rand, 2, 9), d = int(rand, 1, 9);
      return { expr: `${a} × (${b} + ${c}) − ${d}`, answer: a * (b + c) - d, trap: a * b + c - d };
    }
  }
}

function level3(rand: RandomFn): MathItem {
  switch (int(rand, 0, 3)) {
    case 0: {
      const a = int(rand, 3, 15), b = int(rand, 2, 9), c = int(rand, 2, 9), d = int(rand, 2, 9), e = int(rand, 2, 9);
      return { expr: `${a} × (${b} + ${c}) − ${d} × ${e}`, answer: a * (b + c) - d * e, trap: (a * (b + c) - d) * e };
    }
    case 1: {
      const d = int(rand, 3, 9), q = int(rand, 4, 15), a = int(rand, 2, 6), b = int(rand, 2, 6);
      const total = d * q;
      const c = total - a * b;
      if (c <= 0) return level2(rand);
      return { expr: `(${a} × ${b} + ${c}) ÷ ${d}`, answer: q, trap: a * b + c / d === Math.floor(a * b + c / d) ? a * b + c / d : null };
    }
    case 2: {
      const a = int(rand, 4, 15), b = int(rand, 2, 12), c = int(rand, 2, 9);
      return { expr: `${a}² + ${b} × ${c}`, answer: a * a + b * c, trap: (a * a + b) * c };
    }
    default: {
      const e = int(rand, 2, 6), q = int(rand, 3, 12), a = int(rand, 10, 20), b = int(rand, 1, 9);
      const product = e * q; // (a − b) × c must equal product: pick c from a divisor
      const c = int(rand, 2, 9);
      return { expr: `${product} ÷ ${e} + (${a} − ${b}) × ${c}`, answer: q + (a - b) * c, trap: (q + a - b) * c };
    }
  }
}

export function makeMathItem(level: 1 | 2 | 3, rand: RandomFn): MathItem {
  return level === 1 ? level1(rand) : level === 2 ? level2(rand) : level3(rand);
}

/** Four distinct numeric options, the right one at a random index. */
export function mathOptions(item: MathItem, rand: RandomFn): { options: number[]; answer: number } {
  const set = new Set<number>([item.answer]);
  if (item.trap !== null && item.trap !== item.answer && Number.isInteger(item.trap)) set.add(item.trap);
  const offsets = [1, -1, 2, -2, 3, -3, 5, -5, 10, -10, 4, -4];
  while (set.size < 4) {
    const off = offsets[Math.floor(rand() * offsets.length)];
    set.add(item.answer + off);
  }
  const options = [...set];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return { options, answer: options.indexOf(item.answer) };
}
