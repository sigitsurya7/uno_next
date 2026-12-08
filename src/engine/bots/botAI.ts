import { CHALLENGE_PANEL_MS, isStackGroup, playableCardIds, violatesLastCard } from '../rules/rules';
import { cardPoints } from '../scoring/scoring';
import type { Card, GameAction, GameState, PlayerState } from '../types';
import type { RandomFn } from '../cards/deck';
import { chooseBotColor } from './botColor';

export { chooseBotColor };

export interface BotDecision {
  action: GameAction;
  /** Declare UNO right before playing down to one card (about 80% of the time). */
  callUnoFirst?: boolean;
}

/** Share of quiz questions a bot dealer gets right. */
export const BOT_QUIZ_ACCURACY = 0.7;

/**
 * Ported bot heuristics from the original:
 * resolve own prompt; 50% chance to catch a forgotten UNO; play the highest-point
 * non-wild card, otherwise a wild; otherwise draw. Always plays a playable drawn card.
 * Challenges a Wild +4 35% of the time; swaps with the opponent holding the fewest cards.
 * Respects the Extreme rules (last card must be a number) and answers the dealer quiz.
 */
export function decideBotMove(state: GameState, botId: string, rand: RandomFn = Math.random): BotDecision | null {
  const bot = state.players.find(p => p.id === botId);
  if (!bot || bot.eliminated) return null;
  const pending = state.pendingAction;

  const pick = state.dealerPick;
  if (pick) {
    if (pick.stage !== 'pick' || !pick.contenders.includes(botId) || pick.picks[botId] !== undefined) return null;
    const taken = new Set([...pick.used, ...Object.values(pick.picks)]);
    const free = pick.slots.map((_, i) => i).filter(i => !taken.has(i));
    if (!free.length) return null;
    return { action: { type: 'PICK_DEALER_CARD', playerId: botId, slot: free[Math.floor(rand() * free.length)] } };
  }

  if (state.quiz) {
    if (state.quiz.dealerId !== botId) return null;
    const q = state.quiz.question;
    const right = q.answer >= 0 && rand() < BOT_QUIZ_ACCURACY;
    const wrong = q.options.map((_, i) => i).filter(i => i !== q.answer);
    const choice = right ? q.answer : wrong[Math.floor(rand() * wrong.length)] ?? 0;
    return { action: { type: 'QUIZ_ANSWER', playerId: botId, choice } };
  }

  if (state.phase === 'choose_color' && pending && pending.type !== 'challenge_wild4' && pending.playerId === botId) {
    return { action: { type: 'CHOOSE_COLOR', playerId: botId, color: chooseBotColor(bot.hand) } };
  }
  if (state.phase === 'choose_swap' && pending?.type === 'swap' && pending.playerId === botId) {
    const target = state.players
      .filter(p => p.id !== botId && !p.eliminated)
      .sort((a, b) => a.hand.length - b.hand.length)[0];
    return target ? { action: { type: 'CHOOSE_SWAP_TARGET', playerId: botId, targetId: target.id } } : null;
  }
  if (state.phase === 'challenge_wild4' && pending?.type === 'challenge_wild4' && pending.challengerId === botId) {
    return { action: { type: 'RESOLVE_CHALLENGE', playerId: botId, challenge: rand() < 0.35 } };
  }
  const legalIds = new Set(playableCardIds(state, botId));
  if (state.phase === 'drawn_decision' && pending?.type === 'drawn_decision' && pending.playerId === botId) {
    return legalIds.has(pending.cardId)
      ? playDecision(bot, [pending.cardId], rand)
      : { action: { type: 'KEEP_DRAWN', playerId: botId } };
  }
  if (state.phase === 'penalty_stack' && pending?.type === 'penalty_stack' && pending.playerId === botId) {
    // Pass the penalty on when possible (all Draw Twos at once), otherwise take it.
    const draw2s = bot.hand.filter(c => legalIds.has(c.id) && c.type === 'draw2');
    const group = trimForLastCard(state, bot, draw2s);
    if (group.length) return playDecision(bot, group.map(c => c.id), rand);
    const w4 = bot.hand.find(c => legalIds.has(c.id) && c.type === 'wild4');
    if (w4) return playDecision(bot, [w4.id], rand);
    return { action: { type: 'ACCEPT_PENALTY', playerId: botId } };
  }
  if (state.phase !== 'playing' || state.players[state.currentPlayerIndex]?.id !== botId) return null;

  const vulnerable = state.unoVulnerableId ? state.players.find(p => p.id === state.unoVulnerableId) : null;
  if (vulnerable && vulnerable.id !== botId && vulnerable.hand.length === 1 && !vulnerable.unoCalled && rand() < 0.5) {
    return { action: { type: 'CATCH_UNO', playerId: botId, targetId: vulnerable.id } };
  }

  const playable = bot.hand.filter(c => legalIds.has(c.id));
  if (!playable.length) return { action: { type: 'DRAW_CARD', playerId: botId } };

  const nonWild = playable.filter(c => c.color !== 'wild');
  const pool = (nonWild.length ? nonWild : playable).slice().sort((a, b) => cardPoints(b) - cardPoints(a));
  const lead = pool[0];
  if (state.config.stacking && rand() < 0.75) {
    // Dump every card of the same number / action with it. The lead card goes first (it is
    // the one that matches the pile); the last card sets the new color, so finish on the
    // color the bot holds most of afterwards.
    const companions = bot.hand.filter(c => c.id !== lead.id && isStackGroup([lead, c]));
    const groupIds = new Set([lead.id, ...companions.map(c => c.id)]);
    const left = bot.hand.filter(c => !groupIds.has(c.id) && c.color !== 'wild');
    const weight = (color: string) => left.filter(c => c.color === color).length;
    companions.sort((a, b) => weight(a.color) - weight(b.color));
    const group = trimForLastCard(state, bot, [lead, ...companions]);
    if (group.length > 1) return playDecision(bot, group.map(c => c.id), rand);
  }
  return playDecision(bot, [lead.id], rand);
}

/** Extreme modes: never empty the hand with a non-number card (keep one back if needed). */
function trimForLastCard(state: GameState, bot: PlayerState, cards: Card[]): Card[] {
  let group = cards;
  while (group.length && violatesLastCard(state.config, bot.hand.length, group)) group = group.slice(0, -1);
  return group;
}

function playDecision(bot: PlayerState, cardIds: string[], rand: RandomFn): BotDecision {
  const remaining = bot.hand.length - cardIds.length;
  return {
    action: cardIds.length > 1
      ? { type: 'PLAY_CARDS', playerId: bot.id, cardIds }
      : { type: 'PLAY_CARD', playerId: bot.id, cardId: cardIds[0] },
    callUnoFirst: remaining === 1 && !bot.unoCalled && rand() < 0.8
  };
}

/**
 * How long a bot "thinks" before moving, so a human can follow the table:
 * 1.5-3 s for a normal turn, about 1 s when there is only one sensible move,
 * a little longer for quiz questions and right after a challenge result.
 */
export function botThinkMs(state: GameState, botId: string, rand: RandomFn = Math.random): number {
  const span = (min: number, max: number) => min + rand() * (max - min);
  if (state.dealerPick) return span(900, 2600);
  if (state.quiz) return span(1800, 3500);
  let ms: number;
  const pending = state.pendingAction;
  if (pending && pending.type !== 'penalty_stack' && pending.type !== 'drawn_decision') {
    ms = span(1000, 1800); // color / swap target / challenge decisions
  } else {
    const options = playableCardIds(state, botId).length;
    ms = options <= 1 ? span(900, 1400) : span(1500, 3000);
  }
  // Leave the challenge explanation on screen long enough to be read.
  if (state.lastChallenge && state.lastChallenge.key === state.version) ms += CHALLENGE_PANEL_MS;
  return ms;
}
