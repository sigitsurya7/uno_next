import type { Card, PlayerState } from '../types';

/** Official point values; extended wilds are worth 40 as in the original. */
export function cardPoints(card: Pick<Card, 'type' | 'value'>): number {
  switch (card.type) {
    case 'number': return Number(card.value) || 0;
    case 'skip':
    case 'reverse':
    case 'draw2': return 20;
    case 'wild':
    case 'wild4': return 50;
    case 'swap':
    case 'shuffle':
    case 'custom': return 40;
    default: return 0;
  }
}

export function handPoints(hand: readonly Pick<Card, 'type' | 'value'>[]): number {
  return hand.reduce((sum, c) => sum + cardPoints(c), 0);
}

/** The round winner scores the total of every opponent's remaining hand. */
export function roundScore(players: readonly PlayerState[], winnerId: string): number {
  // Knocked-out players' hands (Extreme hand limit) still count for the winner.
  return players.filter(p => p.id !== winnerId).reduce((sum, p) => sum + handPoints(p.hand) + (p.eliminatedPoints ?? 0), 0);
}

/** targetScore 0 means "single round": the first round winner wins the match. */
export function isMatchWon(totalScore: number, targetScore: number): boolean {
  return targetScore === 0 || totalScore >= targetScore;
}
