/**
 * Capsa Susun — playing cards. Pure, framework-free.
 * Ranks 2..14 (11 J, 12 Q, 13 K, 14 A); suits ♠ ♥ ♣ ♦.
 */

export type Suit = 'S' | 'H' | 'C' | 'D';

export interface PCard {
  id: string;
  rank: number;
  suit: Suit;
}

export const SUITS: Suit[] = ['S', 'H', 'C', 'D'];
/** Suit symbols (text glyphs, not emoji). */
export const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', C: '♣', D: '♦' };
export const RED_SUITS = new Set<Suit>(['H', 'D']);

export function rankLabel(rank: number): string {
  return rank <= 10 ? String(rank) : ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' } as Record<number, string>)[rank];
}

export type RandomFn = () => number;

export function newDeck(): PCard[] {
  const deck: PCard[] = [];
  for (const suit of SUITS) for (let rank = 2; rank <= 14; rank++) deck.push({ id: `${rank}${suit}`, rank, suit });
  return deck;
}

export function shuffle<T>(list: T[], rand: RandomFn): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Strong to weak: rank first, then suit (♠ ♥ ♣ ♦). */
export function sortCards(cards: readonly PCard[]): PCard[] {
  const suitOrder: Record<Suit, number> = { S: 0, H: 1, C: 2, D: 3 };
  return cards.slice().sort((a, b) => b.rank - a.rank || suitOrder[a.suit] - suitOrder[b.suit]);
}
