import { COLORS } from '../cards/deck';
import type { CardColor, PlayerState } from '../types';

/** Pick the color the player holds most of (ties resolve red, blue, green, yellow). */
export function chooseBotColor(hand: PlayerState['hand']): CardColor {
  const counts: Record<CardColor, number> = { red: 0, blue: 0, green: 0, yellow: 0 };
  for (const c of hand) if (c.color !== 'wild') counts[c.color]++;
  let best: CardColor = COLORS[0];
  for (const color of COLORS) if (counts[color] > counts[best]) best = color;
  return best;
}
