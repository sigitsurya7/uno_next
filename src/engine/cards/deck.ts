import type { Card, CardColor, CardColorOrWild, CardType, DeckVariant } from '../types';

export const COLORS: readonly CardColor[] = ['red', 'blue', 'green', 'yellow'];

export type RandomFn = () => number;

/** Linear congruential generator, identical to the original seeded shuffle. */
export function seededRandom(seed: number): RandomFn {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Fisher-Yates. Returns a new array. */
export function shuffle<T>(items: readonly T[], rand: RandomFn = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Classic: 108 cards (per color: one 0, two each of 1-9, two Skip/Reverse/Draw Two; 4 Wild; 4 Wild +4).
 * Extended: classic + 1 Swap Hands, 1 Shuffle Hands, 2 Custom = 112 cards.
 */
export interface DeckOptions {
  /** Number of full decks shuffled together (extreme modes use 2 or 3). */
  copies?: number;
  /** Penalty printed on Draw Two cards (2 normal, 4 extreme, 8 super extreme). */
  draw2Value?: number;
  /** Penalty printed on Wild +4 cards (4, 8 or 16). */
  wild4Value?: number;
}

export function createDeck(variant: DeckVariant = 'classic', rand: RandomFn = Math.random, opts: DeckOptions = {}): Card[] {
  const cards: Card[] = [];
  const copies = Math.max(1, Math.min(3, Math.floor(opts.copies ?? 1)));
  for (let copy = 0; copy < copies; copy++) addOneDeck(cards, variant, copy, opts.draw2Value ?? 2, opts.wild4Value ?? 4);
  return shuffle(cards, rand);
}

function addOneDeck(cards: Card[], variant: DeckVariant, copy: number, draw2Value: number, wild4Value: number): void {
  let uid = 0;
  // The penalty card's value holds its printed amount (+2/+4/+8/+16); scoring still uses the type.
  const push = (color: CardColorOrWild, type: CardType, value: number | null = null) => {
    const v = type === 'draw2' ? draw2Value : type === 'wild4' ? wild4Value : value;
    cards.push({ id: `c${copy}_${uid++}_${color}_${type}_${value ?? ''}`, color, type, value: v });
  };

  for (const color of COLORS) {
    push(color, 'number', 0);
    for (let n = 1; n <= 9; n++) {
      push(color, 'number', n);
      push(color, 'number', n);
    }
    for (let i = 0; i < 2; i++) {
      push(color, 'skip');
      push(color, 'reverse');
      push(color, 'draw2');
    }
  }
  for (let i = 0; i < 4; i++) {
    push('wild', 'wild');
    push('wild', 'wild4');
  }
  if (variant === 'extended') {
    push('wild', 'swap');
    push('wild', 'shuffle');
    push('wild', 'custom');
    push('wild', 'custom');
  }
}

const COLOR_RANK: Record<CardColorOrWild, number> = { red: 0, yellow: 1, green: 2, blue: 3, wild: 4 };
const TYPE_RANK: Record<CardType, number> = {
  number: 0, skip: 10, reverse: 11, draw2: 12, wild: 13, wild4: 14, swap: 15, shuffle: 16, custom: 17
};

/** Auto-sort order from the original: color, then number value, then action type. */
export function sortHand(hand: readonly Card[]): Card[] {
  return [...hand].sort((a, b) => {
    if (COLOR_RANK[a.color] !== COLOR_RANK[b.color]) return COLOR_RANK[a.color] - COLOR_RANK[b.color];
    const ta = a.type === 'number' ? (a.value ?? 0) : TYPE_RANK[a.type];
    const tb = b.type === 'number' ? (b.value ?? 0) : TYPE_RANK[b.type];
    return ta - tb;
  });
}

export function isWildType(type: CardType): boolean {
  return type === 'wild' || type === 'wild4' || type === 'swap' || type === 'shuffle' || type === 'custom';
}
