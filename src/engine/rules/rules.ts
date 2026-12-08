import type { Card, ExtremeToggles, GameConfig, GameState, Intensity } from '../types';

export function topCard(state: GameState): Card | undefined {
  return state.discardPile[state.discardPile.length - 1];
}

/**
 * Original matching rule: any wild-colored card is always playable; otherwise
 * match the active color, the same number, or the same action type.
 * Wild +4 legality is not enforced here; it is decided by the challenge.
 */
export function canPlayCard(card: Card, state: GameState): boolean {
  const top = topCard(state);
  if (!top || state.activeColor === null) return false;
  // Kemarau event: only the active color may be played (no wilds, no number/symbol matches).
  if (state.activeEvent?.event === 'kemarau') return card.color === state.activeColor;
  if (card.color === 'wild') return true;
  if (card.color === state.activeColor) return true;
  if (card.type === 'number' && top.type === 'number' && card.value === top.value) return true;
  if (card.type !== 'number' && card.type === top.type) return true;
  return false;
}

/** Wild +4 is legal only if the player holds no other card of the active color. */
export function wild4WasIllegal(hand: readonly Card[], playedId: string, activeColor: string | null): boolean {
  return hand.some(c => c.id !== playedId && c.color === activeColor);
}

/** Penalty table per intensity (Task: extreme modes). Deck copies keep the draw pile healthy. */
export const INTENSITY: Record<Intensity, { draw2: number; wild4: number; decks: number }> = {
  normal: { draw2: 2, wild4: 4, decks: 1 },
  extreme: { draw2: 4, wild4: 8, decks: 2 },
  superExtreme: { draw2: 8, wild4: 16, decks: 3 }
};

/**
 * Everything that makes Extreme "menyiksa" and Super Extreme "sangat menyiksa".
 * One table so the engine, the server, the UI and the docs agree.
 */
export interface ModeRules {
  /** Turn timer in ms (null = no timer) and cards drawn when it runs out. */
  turnTimerMs: number | null;
  timeoutDraw: number;
  /** Penalty for being caught without calling UNO. */
  unoCatch: number;
  /** Dealer quiz: time per question, rewards per step, penalty after 3 misses, difficulty 1-3. */
  quizTimerMs: number;
  quizRewards: [number, number, number];
  quizFailPenalty: number;
  quizDifficulty: 1 | 2 | 3;
  /** Round losers lose this share of their own remaining hand's points (0 = off). */
  losersPayRate: number;
  /** Scores may go below zero ("bangkrut"). */
  allowNegative: boolean;
  /** The last card of a hand must be a number card. */
  lastCardNumber: boolean;
  /** Opponents' card counts are hidden until they hold one card. */
  hideCounts: boolean;
  /** Holding more cards than this knocks a player out of the round (null = no limit). */
  handLimit: number | null;
  /** Chance of a Nusantara event per full table rotation (when events are on). */
  /** Turn timer when the only human is up against bots (more forgiving). */
  turnTimerBotsMs: number | null;
}

export const MODE_RULES: Record<Intensity, ModeRules> = {
  normal: {
    turnTimerMs: null, timeoutDraw: 0, unoCatch: 2,
    quizTimerMs: 10_000, quizRewards: [7, 5, 3], quizFailPenalty: 7, quizDifficulty: 1,
    losersPayRate: 0, allowNegative: false, lastCardNumber: false, hideCounts: false, handLimit: null,
    turnTimerBotsMs: null
  },
  extreme: {
    turnTimerMs: 15_000, timeoutDraw: 2, unoCatch: 4,
    quizTimerMs: 8_000, quizRewards: [7, 5, 3], quizFailPenalty: 14, quizDifficulty: 2,
    losersPayRate: 0.5, allowNegative: true, lastCardNumber: true, hideCounts: true, handLimit: 30,
    turnTimerBotsMs: 20_000
  },
  superExtreme: {
    turnTimerMs: 8_000, timeoutDraw: 4, unoCatch: 8,
    quizTimerMs: 6_000, quizRewards: [7, 5, 3], quizFailPenalty: 28, quizDifficulty: 3,
    losersPayRate: 0.75, allowNegative: true, lastCardNumber: true, hideCounts: true, handLimit: 25,
    turnTimerBotsMs: 12_000
  }
};

export const DEFAULT_EXTREME: ExtremeToggles = {
  turnTimer: true, bigUnoCatch: true, losersPay: true, lastCardNumber: true, hideCounts: true, handLimit: true
};

/** The mode's rules with the setup switches applied (Extreme features can be turned off one by one). */
export function rulesOf(config: Pick<GameConfig, 'intensity'> & { extreme?: Partial<ExtremeToggles> }): ModeRules {
  const base = MODE_RULES[config.intensity ?? 'normal'];
  if ((config.intensity ?? 'normal') === 'normal') return base;
  const t = { ...DEFAULT_EXTREME, ...(config.extreme ?? {}) };
  return {
    ...base,
    turnTimerMs: t.turnTimer ? base.turnTimerMs : null,
    turnTimerBotsMs: t.turnTimer ? base.turnTimerBotsMs : null,
    timeoutDraw: t.turnTimer ? base.timeoutDraw : 0,
    unoCatch: t.bigUnoCatch ? base.unoCatch : 2,
    losersPayRate: t.losersPay ? base.losersPayRate : 0,
    lastCardNumber: t.lastCardNumber && base.lastCardNumber,
    hideCounts: t.hideCounts && base.hideCounts,
    handLimit: t.handLimit ? base.handLimit : null
  };
}

/** Extreme modes: a hand may only be emptied with a number card. */
export function violatesLastCard(config: Pick<GameConfig, 'intensity'> & { extreme?: Partial<ExtremeToggles> }, handSize: number, played: readonly Card[]): boolean {
  if (!rulesOf(config).lastCardNumber || played.length === 0 || handSize !== played.length) return false;
  return played[played.length - 1].type !== 'number';
}

export function penaltyOf(config: Pick<GameConfig, 'intensity'>, type: 'draw2' | 'wild4'): number {
  return INTENSITY[config.intensity ?? 'normal'][type];
}

/** Failed Wild +4 challenge: the +4 amount plus the +2 amount (official 4 + 2 = 6; scales with intensity). */
export function failedChallengePenalty(config: Pick<GameConfig, 'intensity'>): number {
  return penaltyOf(config, 'wild4') + penaltyOf(config, 'draw2');
}

/** Card types that may be played together under the stacking house rule. */
const GROUPABLE = new Set(['number', 'skip', 'reverse', 'draw2']);

/** True when every card is the same number (any colors) or the same colored action. */
export function isStackGroup(cards: readonly Card[]): boolean {
  if (cards.length < 2) return cards.length === 1;
  const first = cards[0];
  if (!GROUPABLE.has(first.type)) return false;
  return cards.every(c => c.type === first.type && (first.type !== 'number' || c.value === first.value));
}

/** Ids of the cards `playerId` may play right now (single-card plays). */
export function playableCardIds(state: GameState, playerId: string): string[] {
  const me = state.players.find(p => p.id === playerId);
  if (!me || me.eliminated || state.quiz || state.players[state.currentPlayerIndex]?.id !== playerId) return [];
  const pending = state.pendingAction;
  const legal = (c: Card) => !violatesLastCard(state.config, me.hand.length, [c]);
  if (state.phase === 'playing') return me.hand.filter(c => canPlayCard(c, state) && legal(c)).map(c => c.id);
  if (state.phase === 'drawn_decision' && pending?.type === 'drawn_decision' && pending.playerId === playerId) {
    const c = me.hand.find(x => x.id === pending.cardId);
    return c && legal(c) ? [c.id] : [];
  }
  if (state.phase === 'penalty_stack' && pending?.type === 'penalty_stack' && pending.playerId === playerId) {
    return me.hand.filter(c => ((c.type === 'draw2' && pending.lastType === 'draw2') || c.type === 'wild4') && legal(c)).map(c => c.id);
  }
  return [];
}

/** Stacking house rule: other cards in hand that may be played together with `lead`. */
export function stackCompanionIds(state: GameState, hand: readonly Card[], lead: Card): string[] {
  if (!state.config.stacking || state.phase === 'drawn_decision') return [];
  return hand.filter(c => c.id !== lead.id && isStackGroup([lead, c])).map(c => c.id);
}

/** Nusantara events: the gap to the next one is random (3-10 full laps); each lasts one lap. */
export const EVENT_MIN_LAPS = 3;
export const EVENT_MAX_LAPS = 10;
/** Turns until the next Nusantara event: a random 3-10 laps of the players still in. */
export function nextEventGap(rand: () => number, players: number): number {
  const laps = EVENT_MIN_LAPS + Math.floor(rand() * (EVENT_MAX_LAPS - EVENT_MIN_LAPS + 1));
  return laps * Math.max(1, players);
}
/** Extra time added to every turn clock so card animations never eat into it. */
export const TURN_GRACE_MS = 1200;
/** Time everyone gets to read a challenge result before play goes on. */
export const CHALLENGE_PANEL_MS = 4000;
/** First-dealer pick: time to choose a card, and how long the picked cards stay face up. */
export const DEALER_PICK_MS = 10_000;
export const DEALER_REVEAL_MS = 2800;

/**
 * Turn timer for this table: the mode's timer, or the more forgiving one when the
 * only human plays against bots (a single human cannot keep up with instant bots).
 */
export function turnTimerFor(state: Pick<GameState, 'config' | 'players'>): number | null {
  const rules = rulesOf(state.config);
  if (!rules.turnTimerMs) return null;
  const humans = state.players.filter(p => !p.isBot).length;
  return humans <= 1 && rules.turnTimerBotsMs ? rules.turnTimerBotsMs : rules.turnTimerMs;
}
