import { COLORS, createDeck, shuffle, type RandomFn } from '../cards/deck';
import {
  CHALLENGE_PANEL_MS, DEALER_PICK_MS, DEALER_REVEAL_MS, DEFAULT_EXTREME, INTENSITY, TURN_GRACE_MS, nextEventGap,
  canPlayCard, failedChallengePenalty, isStackGroup, penaltyOf, rulesOf, turnTimerFor, violatesLastCard, wild4WasIllegal
} from '../rules/rules';
import { handPoints, isMatchWon, roundScore } from '../scoring/scoring';
import { actingPlayerId, activeCount, nextIndex } from '../turns/turns';
import { makeQuestion } from '../quiz/quiz';
import { chooseBotColor } from '../bots/botColor';
import type {
  Card,
  CardColor,
  EngineErrorKey,
  EngineResult,
  GameAction,
  GameConfig,
  GameEffect,
  GameState,
  DealerDraw,
  DealerPickState,
  NusantaraEvent,
  PlayerSeed,
  PlayerState
} from '../types';

export interface EngineOptions {
  /** If set, the action is rejected unless it matches state.version (prevents stale commits). */
  expectedVersion?: number;
  rand?: RandomFn;
  /** Current time (ms epoch) for deadlines; defaults to Date.now(). */
  now?: number;
}

const fail = (error: EngineErrorKey): EngineResult => ({ ok: false, error });

function clone<T>(v: T): T {
  return typeof structuredClone === 'function' ? structuredClone(v) : (JSON.parse(JSON.stringify(v)) as T);
}

export function normalizeConfig(config: Partial<GameConfig> = {}): GameConfig {
  const deckVariant = config.deckVariant === 'extended' ? 'extended' : 'classic';
  return {
    deckVariant,
    targetScore: Number.isFinite(Number(config.targetScore)) ? Math.max(0, Number(config.targetScore ?? 500)) : 500,
    customRule: config.customRule === 'allDraw1' ? 'allDraw1' : 'draw3',
    intensity: config.intensity === 'extreme' || config.intensity === 'superExtreme' ? config.intensity : 'normal',
    // The stacking house rule lives with the Extended deck options (as requested).
    stacking: deckVariant === 'extended' && config.stacking === true,
    quiz: config.quiz !== false,
    // Nusantara events: off by default in Normal, on by default in the Extreme modes.
    events: config.events === undefined
      ? config.intensity === 'extreme' || config.intensity === 'superExtreme'
      : config.events === true,
    extreme: Object.fromEntries(
      Object.entries(DEFAULT_EXTREME).map(([k, v]) => [k, typeof config.extreme?.[k as keyof typeof DEFAULT_EXTREME] === 'boolean' ? config.extreme[k as keyof typeof DEFAULT_EXTREME] : v])
    ) as GameConfig['extreme']
  };
}

/** Share of a hand's points a round loser pays (Extreme 50%, Super Extreme 75%). */
function loserCharge(state: GameState, points: number): number {
  return Math.round(points * rulesOf(state.config).losersPayRate);
}

/** Adds a score change; Normal mode never goes below zero (Extreme modes may: "bangkrut"). */
function addScore(state: GameState, p: PlayerState, delta: number): number {
  const before = p.score;
  p.score += delta;
  if (!rulesOf(state.config).allowNegative && p.score < 0) p.score = 0;
  return p.score - before;
}

/* ------------------------------------------------------------------------- */
/* Pile helpers                                                              */
/* ------------------------------------------------------------------------- */

/** Recycles the discard pile (keeping its top card) when the draw pile is short. */
function ensureDrawPile(state: GameState, needed: number, rand: RandomFn): boolean {
  if (state.drawPile.length >= needed) return false;
  if (state.discardPile.length <= 1) return false;
  const top = state.discardPile.pop() as Card;
  state.drawPile.unshift(...shuffle(state.discardPile, rand));
  state.discardPile = [top];
  return true;
}

function drawCards(state: GameState, count: number, rand: RandomFn, effects: GameEffect[]): Card[] {
  const drawn: Card[] = [];
  for (let i = 0; i < count; i++) {
    if (ensureDrawPile(state, 1, rand)) effects.push({ kind: 'recycled' });
    const card = state.drawPile.pop();
    if (!card) break;
    drawn.push(card);
  }
  return drawn;
}

function givePenalty(state: GameState, player: PlayerState, count: number, rand: RandomFn, effects: GameEffect[]): void {
  const drawn = drawCards(state, count, rand, effects);
  player.hand.push(...drawn);
  player.unoCalled = false;
  if (state.unoVulnerableId === player.id) state.unoVulnerableId = null;
  if (drawn.length) effects.push({ kind: 'penalty', targetId: player.id, count: drawn.length });
}

/* ------------------------------------------------------------------------- */
/* Round creation                                                            */
/* ------------------------------------------------------------------------- */

export interface CreateRoundOptions {
  roundNumber?: number;
  /** Dealer seat. When omitted, the first dealer is picked by "draw the highest card". */
  dealerIndex?: number;
  matchId?: string;
  rand?: RandomFn;
  now?: number;
  /** Time before play (and turn timers) can start: dealer reveal + deal animation. */
  startDelayMs?: number;
  /** Time before the first quiz question starts counting (the quiz runs during the deal). */
  quizDelayMs?: number;
  /**
   * First round of a session with no dealer given: let the players pick the dealer
   * from a face-down spread (nothing is dealt and there is no quiz that round).
   * Without it, the first dealer is drawn automatically (tests, legacy callers).
   */
  pickDealer?: boolean;
}

/** "Draw the highest card": everyone shows a number card; ties among the highest draw again. */
export function pickFirstDealer(playerIds: readonly string[], rand: RandomFn): DealerDraw {
  const colors: CardColor[] = ['red', 'blue', 'green', 'yellow'];
  let candidates = [...playerIds];
  const rounds: DealerDraw['rounds'] = [];
  for (let r = 0; r < 20; r++) {
    const draws = candidates.map((playerId, i) => {
      const value = Math.floor(rand() * 10);
      const color = colors[Math.floor(rand() * 4)];
      return { playerId, card: { id: `dd_${r}_${i}`, color, type: 'number' as const, value } };
    });
    rounds.push(draws);
    const top = Math.max(...draws.map(d => d.card.value ?? 0));
    candidates = draws.filter(d => d.card.value === top).map(d => d.playerId);
    if (candidates.length === 1) break;
  }
  return { rounds, dealerId: candidates[0] };
}

const EXTENDED_WILDS = new Set(['wild4', 'swap', 'shuffle', 'custom']);

export function createRound(
  seeds: readonly PlayerSeed[],
  configInput: Partial<GameConfig> = {},
  opts: CreateRoundOptions = {}
): { state: GameState; effects: GameEffect[] } {
  if (seeds.length < 2 || seeds.length > 10) throw new Error('UNO needs 2-10 players');
  const rand = opts.rand ?? Math.random;
  const config = normalizeConfig(configInput);
  const table = INTENSITY[config.intensity];
  const deck = createDeck(config.deckVariant, rand, { copies: table.decks, draw2Value: table.draw2, wild4Value: table.wild4 });

  const players: PlayerState[] = seeds.map(p => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    isBot: Boolean(p.isBot),
    connected: true,
    score: Number(p.score ?? 0),
    hand: [],
    unoCalled: false,
    eliminated: false,
    eliminatedPoints: 0
  }));
  const now = opts.now ?? Date.now();

  const state: GameState = {
    matchId: opts.matchId ?? `m_${Date.now().toString(36)}_${Math.floor(rand() * 1e6).toString(36)}`,
    version: 0,
    roundNumber: opts.roundNumber ?? 1,
    config,
    players,
    drawPile: deck,
    discardPile: [],
    activeColor: null,
    direction: 1,
    currentPlayerIndex: 0,
    startingPlayerIndex: 0,
    phase: 'playing',
    pendingAction: null,
    roundResult: null,
    lastEvent: null,
    unoVulnerableId: null,
    dealerIndex: 0,
    dealerDraw: null,
    dealerPick: null,
    lastChallenge: null,
    quiz: null,
    lastQuiz: null,
    turnDeadline: null,
    playStartsAt: now,
    activeEvent: null,
    eventCountdown: 0,
    lastNusantara: null
  };

  if (opts.dealerIndex === undefined && opts.pickDealer) {
    // The players pick the first dealer themselves; the deal follows the reveal.
    state.dealerPick = newDealerPick(players.map(p => p.id), players.length + 4, rand, now, opts.startDelayMs ?? 0);
    return { state, effects: [] };
  }

  if (opts.dealerIndex === undefined) {
    state.dealerDraw = pickFirstDealer(players.map(p => p.id), rand);
    state.dealerIndex = players.findIndex(p => p.id === state.dealerDraw!.dealerId);
  } else {
    state.dealerIndex = ((opts.dealerIndex % players.length) + players.length) % players.length;
  }
  const effects = dealRound(state, rand, now, opts.startDelayMs ?? 0, config.quiz ? opts.quizDelayMs ?? 0 : null);
  return { state, effects };
}

/** Face-down spread for the first-dealer pick. */
function newDealerPick(ids: string[], size: number, rand: RandomFn, now: number, startDelayMs: number): DealerPickState {
  return {
    stage: 'pick',
    slots: makePickSlots(size, rand, 0),
    picks: {},
    used: [],
    contenders: ids,
    history: [],
    deadline: now + DEALER_PICK_MS,
    winnerId: null,
    startDelayMs
  };
}

function makePickSlots(size: number, rand: RandomFn, offset: number): Card[] {
  return Array.from({ length: size }, (_, i) => ({
    id: `pick_${offset + i}`,
    color: COLORS[Math.floor(rand() * 4)],
    type: 'number' as const,
    value: Math.floor(rand() * 10)
  }));
}

/**
 * Deals 7 cards each from the dealer's left, flips the first discard and starts
 * the round. `quizDelayMs` null = no dealer quiz this round.
 */
function dealRound(state: GameState, rand: RandomFn, now: number, startDelayMs: number, quizDelayMs: number | null): GameEffect[] {
  const effects: GameEffect[] = [];
  const players = state.players;
  const deck = state.drawPile;
  const rules = rulesOf(state.config);
  const table = INTENSITY[state.config.intensity];
  const dealerIndex = state.dealerIndex;

  for (let c = 0; c < 7; c++) {
    for (const p of players) p.hand.push(deck.pop() as Card);
  }

  // Wild +4 and extended wilds may not start the discard pile: bury and flip again.
  let first = deck.pop() as Card;
  let guard = 0;
  while (EXTENDED_WILDS.has(first.type) && guard < 50) {
    deck.unshift(first);
    first = deck.pop() as Card;
    guard++;
  }

  // The player to the dealer's left starts.
  const start = (dealerIndex + 1) % players.length;
  state.discardPile = [first];
  state.activeColor = first.color === 'wild' ? null : first.color;
  state.currentPlayerIndex = start;
  state.startingPlayerIndex = start;
  state.phase = 'playing';
  state.pendingAction = null;
  state.lastEvent = first.color === 'wild' ? null : { key: 'evGameStart', color: first.color };
  state.playStartsAt = now + startDelayMs;
  state.eventCountdown = nextEventGap(rand, players.length);
  state.quiz = quizDelayMs !== null
    ? { dealerId: players[dealerIndex].id, step: 0, question: makeQuestion(rules.quizDifficulty, rand), deadline: now + quizDelayMs + rules.quizTimerMs }
    : null;

  const starter = players[start];
  if (first.type === 'wild') {
    state.phase = 'choose_color';
    state.pendingAction = { type: 'initial_wild', playerId: starter.id };
    state.lastEvent = { key: 'evStartWild', actor: starter.name };
  } else if (first.type === 'skip') {
    state.currentPlayerIndex = nextIndex(state, start, 1);
    state.lastEvent = { key: 'evSkip', actor: null, target: starter.name };
    effects.push({ kind: 'skip', targetId: starter.id });
  } else if (first.type === 'reverse') {
    if (players.length === 2) {
      state.currentPlayerIndex = nextIndex(state, start, 1);
    } else {
      state.direction = -1;
      state.currentPlayerIndex = nextIndex(state, start, 1);
    }
    state.lastEvent = { key: 'evReverse', actor: null };
    effects.push({ kind: 'reverse' });
  } else if (first.type === 'draw2') {
    givePenalty(state, starter, table.draw2, rand, effects);
    state.currentPlayerIndex = nextIndex(state, start, 1);
    state.lastEvent = { key: 'evDraw2', actor: null, target: starter.name, count: table.draw2 };
  }
  const timer = turnTimerFor(state);
  state.turnDeadline = !state.quiz && timer ? state.playStartsAt + timer + TURN_GRACE_MS : null;
  return effects;
}

/* ------------------------------------------------------------------------- */
/* First-dealer pick                                                         */
/* ------------------------------------------------------------------------- */

function pickDealerCard(state: GameState, playerId: string, slot: number): EngineResult {
  const pick = state.dealerPick;
  if (!pick || pick.stage !== 'pick') return fail('errCannotPlay');
  if (!pick.contenders.includes(playerId) || pick.picks[playerId] !== undefined) return fail('errNotTurn');
  if (!Number.isInteger(slot) || slot < 0 || slot >= pick.slots.length) return fail('errInvalidTarget');
  if (pick.used.includes(slot) || Object.values(pick.picks).includes(slot)) return fail('errInvalidTarget');
  pick.picks[playerId] = slot;
  const effects: GameEffect[] = [{ kind: 'pick', playerId }];
  maybeRevealPick(state, effects);
  return { ok: true, state, effects };
}

/** Once every contender has a card, flip them all and find the highest. */
function maybeRevealPick(state: GameState, effects: GameEffect[], now?: number): void {
  const pick = state.dealerPick as DealerPickState;
  if (pick.contenders.some(id => pick.picks[id] === undefined)) return;
  const values = pick.contenders.map(id => pick.slots[pick.picks[id]].value ?? 0);
  const top = Math.max(...values);
  const best = pick.contenders.filter((_, i) => values[i] === top);
  pick.stage = 'reveal';
  pick.winnerId = best.length === 1 ? best[0] : null;
  pick.deadline = (now ?? Date.now()) + DEALER_REVEAL_MS;
  effects.push({ kind: 'dealerReveal', tie: best.length > 1, winnerId: pick.winnerId });
}

/** Picks a random free slot for everyone who let the clock run out. */
function autoPick(state: GameState, rand: RandomFn): void {
  const pick = state.dealerPick as DealerPickState;
  for (const id of pick.contenders) {
    if (pick.picks[id] !== undefined) continue;
    const taken = new Set([...pick.used, ...Object.values(pick.picks)]);
    const free = pick.slots.map((_, i) => i).filter(i => !taken.has(i));
    pick.picks[id] = free[Math.floor(rand() * free.length)];
  }
}

/** After the reveal: either the tied players pick again, or the dealer deals. */
function finishPickReveal(state: GameState, rand: RandomFn, now: number): GameEffect[] {
  const pick = state.dealerPick as DealerPickState;
  const round = pick.contenders.map(id => ({ playerId: id, card: pick.slots[pick.picks[id]] }));
  pick.history.push(round);
  if (!pick.winnerId) {
    const top = Math.max(...round.map(r => r.card.value ?? 0));
    pick.used.push(...Object.values(pick.picks));
    pick.contenders = round.filter(r => r.card.value === top).map(r => r.playerId);
    pick.picks = {};
    pick.stage = 'pick';
    pick.deadline = now + DEALER_PICK_MS;
    // Not enough face-down cards left for the tie-break: spread a fresh row.
    if (pick.slots.length - pick.used.length < pick.contenders.length + 2) {
      pick.slots = makePickSlots(pick.contenders.length + 4, rand, pick.slots.length + pick.history.length * 100);
      pick.used = [];
    }
    return [];
  }
  const dealerId = pick.winnerId;
  state.dealerDraw = { rounds: pick.history, dealerId };
  state.dealerIndex = state.players.findIndex(p => p.id === dealerId);
  const startDelay = pick.startDelayMs;
  state.dealerPick = null;
  // The round where the dealer was picked has no quiz (it starts from the next round).
  const effects = dealRound(state, rand, now, startDelay, null);
  state.lastEvent = state.lastEvent ?? { key: 'evDealerChosen', actor: state.players[state.dealerIndex].name };
  return [{ kind: 'dealt' }, ...effects];
}

/**
 * Next round (scores kept) or a new match (scores reset) after a round ends.
 * The starting seat rotates one position each round.
 */
export function createNextRound(
  prev: GameState,
  opts: { newMatch?: boolean; rand?: RandomFn; now?: number; startDelayMs?: number; quizDelayMs?: number } = {}
): { state: GameState; effects: GameEffect[] } {
  const newMatch = opts.newMatch ?? prev.phase === 'match_over';
  const seeds: PlayerSeed[] = prev.players.map(p => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    isBot: p.isBot,
    score: newMatch ? 0 : p.score
  }));
  const res = createRound(seeds, prev.config, {
    roundNumber: newMatch ? 1 : prev.roundNumber + 1,
    // The dealer moves one seat each round, and keeps moving into a new match.
    dealerIndex: (prev.dealerIndex + 1) % prev.players.length,
    matchId: newMatch ? undefined : prev.matchId,
    rand: opts.rand,
    now: opts.now,
    startDelayMs: opts.startDelayMs,
    quizDelayMs: opts.quizDelayMs
  });
  // Presence is carried over (a disconnected human stays bot-controlled).
  res.state.players.forEach((p, i) => { p.connected = prev.players[i].connected; });
  res.state.version = prev.version + 1;
  return res;
}

/* ------------------------------------------------------------------------- */
/* Round end                                                                 */
/* ------------------------------------------------------------------------- */

function finishRound(state: GameState, winnerIdx: number, effects: GameEffect[]): void {
  const winner = state.players[winnerIdx];
  const pts = roundScore(state.players, winner.id);
  const rules = rulesOf(state.config);
  const deltas: Record<string, number> = {};
  deltas[winner.id] = addScore(state, winner, pts);
  for (const p of state.players) {
    if (p.id === winner.id) continue;
    if (p.eliminated) {
      deltas[p.id] = rules.losersPayRate > 0 ? -loserCharge(state, p.eliminatedPoints) : 0; // charged when knocked out
    } else {
      // Extreme modes: losers pay a share of their own remaining hand (50% / 75%).
      deltas[p.id] = rules.losersPayRate > 0 ? addScore(state, p, -loserCharge(state, handPoints(p.hand))) : 0;
    }
  }
  const matchWon = isMatchWon(winner.score, state.config.targetScore);
  state.phase = matchWon ? 'match_over' : 'round_over';
  state.pendingAction = null;
  state.unoVulnerableId = null;
  state.roundResult = {
    winnerId: winner.id,
    winnerName: winner.name,
    winnerAvatar: winner.avatar,
    pointsEarned: pts,
    totalScore: winner.score,
    isMatchWin: matchWon,
    deltas,
    eliminated: state.players.filter(p => p.eliminated).map(p => p.id)
  };
  state.quiz = null;
  state.turnDeadline = null;
  state.activeEvent = null;
  state.lastEvent = { key: 'evRoundWon', actor: winner.name, points: pts };
  effects.push({ kind: 'roundWon', winnerId: winner.id, points: pts, matchWon });
}

/** Wild Custom house rule. Returns the index of the next player to act. */
function applyCustomRule(state: GameState, actorIdx: number, rand: RandomFn, effects: GameEffect[]): number {
  const actor = state.players[actorIdx];
  if (state.config.customRule === 'allDraw1') {
    for (const p of state.players) {
      if (p.id !== actor.id) givePenalty(state, p, 1, rand, effects);
    }
    state.lastEvent = { key: 'evCustom', actor: actor.name, rule: 'allDraw1' };
    return nextIndex(state, actorIdx, 1);
  }
  const target = state.players[nextIndex(state, actorIdx, 1)];
  givePenalty(state, target, 3, rand, effects);
  effects.push({ kind: 'skip', targetId: target.id });
  state.lastEvent = { key: 'evCustom', actor: actor.name, rule: 'draw3' };
  return nextIndex(state, actorIdx, 2);
}

/* ------------------------------------------------------------------------- */
/* Actions                                                                   */
/* ------------------------------------------------------------------------- */

/** A player starting their turn closes the UNO catch window on someone else. */
function closeCatchWindow(state: GameState, actorId: string): void {
  if (state.unoVulnerableId && state.unoVulnerableId !== actorId) state.unoVulnerableId = null;
}

/**
 * Plays one card, or several under the stacking house rule. With stacking the
 * cards must share a number (any colors) or a colored action type; their effects
 * add up and the last card ends on top. While a penalty is being stacked on the
 * player, only Draw Two (on a Draw Two) or a Wild +4 may be played.
 */
function playCards(state: GameState, playerId: string, cardIds: readonly string[], rand: RandomFn): EngineResult {
  const pIdx = state.players.findIndex(p => p.id === playerId);
  if (pIdx === -1 || pIdx !== state.currentPlayerIndex) return fail('errNotTurn');
  if (state.phase !== 'playing' && state.phase !== 'drawn_decision' && state.phase !== 'penalty_stack') return fail('errCannotPlay');
  if (!cardIds.length || new Set(cardIds).size !== cardIds.length) return fail('errInvalidStack');
  if (cardIds.length > 1 && !state.config.stacking) return fail('errInvalidStack');

  const pending = state.pendingAction;
  if (state.phase === 'drawn_decision') {
    if (!pending || pending.type !== 'drawn_decision' || cardIds.length !== 1 || pending.cardId !== cardIds[0]) return fail('errCannotPlay');
  }

  const player = state.players[pIdx];
  const cards: Card[] = [];
  for (const id of cardIds) {
    const c = player.hand.find(h => h.id === id);
    if (!c) return fail('errCannotPlay');
    cards.push(c);
  }
  if (!isStackGroup(cards)) return fail('errInvalidStack');
  if (violatesLastCard(state.config, player.hand.length, cards)) return fail('errLastCardNumber');
  const first = cards[0];

  let stackBase = 0;
  if (state.phase === 'penalty_stack') {
    if (!pending || pending.type !== 'penalty_stack' || pending.playerId !== playerId) return fail('errNotTurn');
    const ok = (first.type === 'draw2' && pending.lastType === 'draw2') || (first.type === 'wild4' && cards.length === 1);
    if (!ok) return fail('errInvalidStack');
    stackBase = pending.total;
  } else if (!canPlayCard(first, state)) {
    return fail('errNoMatch');
  }

  // Wild +4 legality is judged on the hand BEFORE the card leaves it (not when answering a stack).
  const wasIllegal = first.type === 'wild4' && stackBase === 0 && wild4WasIllegal(player.hand, first.id, state.activeColor);
  const previousColor = (state.activeColor ?? 'red') as CardColor;

  const effects: GameEffect[] = [];
  closeCatchWindow(state, playerId);
  const played = new Set(cardIds);
  player.hand = player.hand.filter(c => !played.has(c.id));
  state.discardPile.push(...cards);
  state.pendingAction = null;
  state.phase = 'playing';
  if (player.hand.length !== 1) player.unoCalled = false;
  if (player.hand.length === 1 && !player.unoCalled) state.unoVulnerableId = player.id;
  for (const c of cards) effects.push({ kind: 'play', actorId: playerId, card: c });

  const last = cards[cards.length - 1];
  const k = cards.length;
  state.lastEvent = k > 1
    ? { key: 'evPlayedMany', actor: player.name, card: last, count: k }
    : { key: 'evPlayed', actor: player.name, card: last };

  const nIdx = nextIndex(state, pIdx, 1);
  const next = state.players[nIdx];
  const isLast = player.hand.length === 0;

  if (last.color !== 'wild') state.activeColor = last.color;

  switch (first.type) {
    case 'number':
      if (isLast) { finishRound(state, pIdx, effects); break; }
      state.currentPlayerIndex = nIdx;
      break;

    case 'skip': {
      const active = activeCount(state);
      if (active <= 2) {
        // Two players left: a Skip (or a stack of them) means the same player goes again.
        state.lastEvent = { key: 'evAgainSkip', actor: player.name, target: next.name, count: k };
        effects.push({ kind: 'skip', targetId: next.id });
        if (isLast) { finishRound(state, pIdx, effects); break; }
        state.currentPlayerIndex = pIdx;
        break;
      }
      // k Skips jump k players, but never all the way round back to the player who
      // played them: at most (players - 2), so the turn always goes to an opponent.
      const jumps = Math.min(k, active - 2);
      state.lastEvent = { key: 'evSkip', actor: player.name, target: next.name, count: k };
      for (let i = 1; i <= jumps; i++) {
        effects.push({ kind: 'skip', targetId: state.players[nextIndex(state, pIdx, i)].id });
      }
      if (isLast) { finishRound(state, pIdx, effects); break; }
      state.currentPlayerIndex = nextIndex(state, pIdx, jumps + 1);
      break;
    }

    case 'reverse':
      state.lastEvent = { key: 'evReverse', actor: player.name, count: k };
      effects.push({ kind: 'reverse' });
      if (isLast) { finishRound(state, pIdx, effects); break; }
      if (activeCount(state) === 2) {
        state.currentPlayerIndex = pIdx; // 2-player: each Reverse acts as Skip
        state.lastEvent = { key: 'evAgainReverse', actor: player.name, count: k };
      } else {
        if (k % 2 === 1) state.direction = state.direction === 1 ? -1 : 1; // k Reverses flip k times
        state.currentPlayerIndex = nextIndex(state, pIdx, 1);
      }
      break;

    case 'draw2': {
      const total = stackBase + k * penaltyOf(state.config, 'draw2');
      state.lastEvent = { key: 'evDraw2', actor: player.name, target: next.name, count: total };
      if (isLast) {
        givePenalty(state, next, total, rand, effects);
        finishRound(state, pIdx, effects);
        break;
      }
      if (state.config.stacking) {
        passStack(state, pIdx, total, 'draw2', effects);
        break;
      }
      givePenalty(state, next, total, rand, effects);
      state.currentPlayerIndex = nextIndex(state, pIdx, 2);
      break;
    }

    case 'wild':
      if (isLast) { finishRound(state, pIdx, effects); break; }
      state.phase = 'choose_color';
      state.pendingAction = { type: 'wild', playerId };
      break;

    case 'wild4':
      // Even as a last card the +4 goes through color choice (and the challenge),
      // so the penalty counts toward the winner's score (original behaviour).
      state.phase = 'choose_color';
      state.pendingAction = { type: 'wild4', playerId, previousColor, wasIllegal, isWinningPlay: isLast, stackTotal: stackBase };
      break;

    case 'swap':
      if (isLast) { finishRound(state, pIdx, effects); break; }
      state.phase = 'choose_swap';
      state.pendingAction = { type: 'swap', playerId };
      break;

    case 'shuffle': {
      if (isLast) { finishRound(state, pIdx, effects); break; }
      const pool = state.players.flatMap(p => p.hand);
      state.players.forEach(p => { p.hand = []; });
      const shuffled = shuffle(pool, rand);
      let dealIdx = nIdx; // nextIndex skips eliminated players
      while (shuffled.length) {
        state.players[dealIdx].hand.push(shuffled.pop() as Card);
        dealIdx = nextIndex(state, dealIdx, 1);
      }
      // Fix: a player dealt a single card is not at fault and is protected.
      state.players.forEach(p => { p.unoCalled = p.hand.length === 1; });
      state.unoVulnerableId = null;
      state.phase = 'choose_color';
      state.pendingAction = { type: 'shuffle', playerId };
      state.lastEvent = { key: 'evShuffle', actor: player.name };
      effects.push({ kind: 'shuffle' });
      break;
    }

    case 'custom':
      if (isLast) {
        // Fix: the house-rule draw still applies before scoring, like Draw Two.
        applyCustomRule(state, pIdx, rand, effects);
        finishRound(state, pIdx, effects);
        break;
      }
      state.phase = 'choose_color';
      state.pendingAction = { type: 'custom', playerId };
      break;
  }

  return { ok: true, state, effects };
}

/** Stacking house rule: hand the accumulated penalty to the next player, who may stack or accept. */
function passStack(state: GameState, fromIdx: number, total: number, lastType: 'draw2' | 'wild4', effects: GameEffect[]): void {
  const nIdx = nextIndex(state, fromIdx, 1);
  const target = state.players[nIdx];
  state.phase = 'penalty_stack';
  state.pendingAction = { type: 'penalty_stack', playerId: target.id, sourceId: state.players[fromIdx].id, total, lastType };
  state.currentPlayerIndex = nIdx;
  effects.push({ kind: 'stack', targetId: target.id, total });
}

function acceptPenalty(state: GameState, playerId: string, rand: RandomFn): EngineResult {
  const pending = state.pendingAction;
  if (state.phase !== 'penalty_stack' || !pending || pending.type !== 'penalty_stack' || pending.playerId !== playerId) {
    return fail('errNotTurn');
  }
  const pIdx = state.players.findIndex(p => p.id === playerId);
  const effects: GameEffect[] = [];
  closeCatchWindow(state, playerId);
  givePenalty(state, state.players[pIdx], pending.total, rand, effects);
  state.phase = 'playing';
  state.pendingAction = null;
  state.currentPlayerIndex = nextIndex(state, pIdx, 1);
  state.lastEvent = { key: 'evPenaltyAccepted', actor: state.players[pIdx].name, count: pending.total };
  return { ok: true, state, effects };
}

function drawCard(state: GameState, playerId: string, rand: RandomFn): EngineResult {
  const pIdx = state.players.findIndex(p => p.id === playerId);
  if (pIdx === -1 || pIdx !== state.currentPlayerIndex) return fail('errNotTurn');
  if (state.phase !== 'playing') return fail('errCannotPlay');

  const effects: GameEffect[] = [];
  closeCatchWindow(state, playerId);
  const player = state.players[pIdx];
  const drawn = drawCards(state, 1, rand, effects);
  if (!drawn.length) {
    state.currentPlayerIndex = nextIndex(state, pIdx, 1);
    return { ok: true, state, effects };
  }
  const card = drawn[0];
  player.hand.push(card);
  player.unoCalled = false;
  state.lastEvent = { key: 'evDrewCard', actor: player.name };
  effects.push({ kind: 'draw', actorId: playerId, count: 1 });

  if (canPlayCard(card, state)) {
    state.phase = 'drawn_decision';
    state.pendingAction = { type: 'drawn_decision', playerId, cardId: card.id };
  } else {
    state.currentPlayerIndex = nextIndex(state, pIdx, 1);
  }
  return { ok: true, state, effects };
}

function keepDrawn(state: GameState, playerId: string): EngineResult {
  const p = state.pendingAction;
  if (state.phase !== 'drawn_decision' || !p || p.type !== 'drawn_decision' || p.playerId !== playerId) {
    return fail('errCannotPlay');
  }
  const pIdx = state.players.findIndex(pl => pl.id === playerId);
  state.phase = 'playing';
  state.pendingAction = null;
  state.currentPlayerIndex = nextIndex(state, pIdx, 1);
  return { ok: true, state, effects: [] };
}

function chooseColor(state: GameState, playerId: string, color: CardColor, rand: RandomFn): EngineResult {
  if (!COLORS.includes(color)) return fail('errInvalidColor');
  const pending = state.pendingAction;
  if (state.phase !== 'choose_color' || !pending || pending.type === 'challenge_wild4' || pending.playerId !== playerId) {
    return fail('errNotTurn');
  }
  const pIdx = state.players.findIndex(p => p.id === playerId);
  const actor = state.players[pIdx];
  const effects: GameEffect[] = [{ kind: 'color', color }];
  state.activeColor = color;

  switch (pending.type) {
    case 'initial_wild':
      state.phase = 'playing';
      state.pendingAction = null;
      state.lastEvent = { key: 'evWild', actor: actor.name, color };
      break;

    case 'wild4': {
      const nIdx = nextIndex(state, pIdx, 1);
      if (state.config.stacking) {
        // Stacking house rule: no challenge; the penalty is passed on (or applied if it was the last card).
        const total = pending.stackTotal + penaltyOf(state.config, 'wild4');
        state.lastEvent = { key: 'evWild', actor: actor.name, color };
        if (pending.isWinningPlay) {
          givePenalty(state, state.players[nIdx], total, rand, effects);
          finishRound(state, pIdx, effects);
        } else {
          passStack(state, pIdx, total, 'wild4', effects);
        }
        break;
      }
      const challenger = state.players[nIdx];
      state.phase = 'challenge_wild4';
      state.pendingAction = {
        type: 'challenge_wild4',
        actorId: actor.id,
        challengerId: challenger.id,
        previousColor: pending.previousColor,
        wasIllegal: pending.wasIllegal,
        isWinningPlay: pending.isWinningPlay
      };
      state.lastEvent = { key: 'evWild', actor: actor.name, color };
      break;
    }

    case 'custom':
      state.phase = 'playing';
      state.pendingAction = null;
      state.currentPlayerIndex = applyCustomRule(state, pIdx, rand, effects);
      break;

    case 'wild':
    case 'swap_color':
    case 'shuffle':
      state.phase = 'playing';
      state.pendingAction = null;
      state.currentPlayerIndex = nextIndex(state, pIdx, 1);
      state.lastEvent = { key: 'evWild', actor: actor.name, color };
      break;

    default:
      return fail('errCannotPlay');
  }
  return { ok: true, state, effects };
}

function chooseSwapTarget(state: GameState, playerId: string, targetId: string): EngineResult {
  const pending = state.pendingAction;
  if (state.phase !== 'choose_swap' || !pending || pending.type !== 'swap' || pending.playerId !== playerId) {
    return fail('errNotTurn');
  }
  const actor = state.players.find(p => p.id === playerId);
  const target = state.players.find(p => p.id === targetId && p.id !== playerId);
  if (!actor || !target) return fail('errInvalidTarget');

  [actor.hand, target.hand] = [target.hand, actor.hand];
  // Original behaviour: whoever ends up holding one card is protected by the swap.
  actor.unoCalled = actor.hand.length === 1;
  target.unoCalled = target.hand.length === 1;
  state.unoVulnerableId = null;
  state.phase = 'choose_color';
  state.pendingAction = { type: 'swap_color', playerId, targetId };
  state.lastEvent = { key: 'evSwap', actor: actor.name, target: target.name };
  return { ok: true, state, effects: [{ kind: 'swap', actorId: playerId, targetId }] };
}

function resolveChallenge(state: GameState, playerId: string, doChallenge: boolean, rand: RandomFn): EngineResult {
  const pending = state.pendingAction;
  if (state.phase !== 'challenge_wild4' || !pending || pending.type !== 'challenge_wild4' || pending.challengerId !== playerId) {
    return fail('errNotTurn');
  }
  const actorIdx = state.players.findIndex(p => p.id === pending.actorId);
  const chalIdx = state.players.findIndex(p => p.id === playerId);
  const actor = state.players[actorIdx];
  const challenger = state.players[chalIdx];
  const effects: GameEffect[] = [];

  closeCatchWindow(state, playerId);
  state.phase = 'playing';
  state.pendingAction = null;

  if (!doChallenge) {
    givePenalty(state, challenger, penaltyOf(state.config, 'wild4'), rand, effects);
    state.lastEvent = { key: 'evWild4Accepted', target: challenger.name, color: state.activeColor ?? undefined };
    if (pending.isWinningPlay) { finishRound(state, actorIdx, effects); return { ok: true, state, effects }; }
    state.currentPlayerIndex = nextIndex(state, chalIdx, 1);
    return { ok: true, state, effects };
  }

  const evidence = actor.hand.filter(c => c.color === pending.previousColor);
  const result = (success: boolean, penalizedId: string, penalty: number) => {
    state.lastChallenge = {
      key: state.version + 1, actorId: actor.id, challengerId: challenger.id, success,
      previousColor: pending.previousColor, evidence: success ? evidence : [], penalizedId, penalty
    };
    effects.push({ kind: 'challenge', result: state.lastChallenge });
  };

  if (pending.wasIllegal) {
    // Bluff caught: the offender draws 4 and the challenger takes their turn.
    result(true, actor.id, penaltyOf(state.config, 'wild4'));
    givePenalty(state, actor, penaltyOf(state.config, 'wild4'), rand, effects);
    state.currentPlayerIndex = chalIdx;
    state.lastEvent = { key: 'evChallengeWon', actor: actor.name };
    return { ok: true, state, effects };
  }

  // Challenge failed: challenger draws the +4 amount plus the +2 amount (6 in normal mode).
  const failed = failedChallengePenalty(state.config);
  result(false, challenger.id, failed);
  givePenalty(state, challenger, failed, rand, effects);
  state.lastEvent = { key: 'evChallengeLost', challenger: challenger.name, count: failed };
  if (pending.isWinningPlay) { finishRound(state, actorIdx, effects); return { ok: true, state, effects }; }
  state.currentPlayerIndex = nextIndex(state, chalIdx, 1);
  return { ok: true, state, effects };
}

function callUno(state: GameState, playerId: string): EngineResult {
  const player = state.players.find(p => p.id === playerId);
  // Pre-calling while holding two cards is allowed, as in the original. With stacking,
  // the current player may pre-call with more cards (they may dump several at once).
  if (!player || player.hand.length === 0 || player.unoCalled) return fail('errInvalidUno');
  const myTurn = state.players[state.currentPlayerIndex]?.id === playerId;
  if (player.hand.length > 2 && !(state.config.stacking && myTurn)) return fail('errInvalidUno');
  player.unoCalled = true;
  if (state.unoVulnerableId === playerId) state.unoVulnerableId = null;
  state.lastEvent = { key: 'evUnoCalled', actor: player.name };
  return { ok: true, state, effects: [{ kind: 'uno', actorId: playerId }] };
}

function catchUno(state: GameState, catcherId: string, targetId: string, rand: RandomFn): EngineResult {
  const catcher = state.players.find(p => p.id === catcherId);
  const target = state.players.find(p => p.id === targetId);
  if (!catcher || !target || catcher.id === target.id) return fail('errInvalidTarget');
  if (state.unoVulnerableId !== targetId || target.hand.length !== 1 || target.unoCalled) return fail('errInvalidTarget');
  const effects: GameEffect[] = [{ kind: 'catch', catcherId, targetId }];
  givePenalty(state, target, rulesOf(state.config).unoCatch, rand, effects);
  state.unoVulnerableId = null;
  state.lastEvent = { key: 'evUnoCaught', catcher: catcher.name, target: target.name, count: rulesOf(state.config).unoCatch };
  return { ok: true, state, effects };
}

/* ------------------------------------------------------------------------- */
/* Dealer quiz                                                               */
/* ------------------------------------------------------------------------- */

function answerQuiz(state: GameState, playerId: string, choice: number, rand: RandomFn, now: number): EngineResult {
  const quiz = state.quiz;
  if (!quiz || quiz.dealerId !== playerId) return fail('errNotTurn');
  if (!Number.isInteger(choice) || choice < -1 || choice >= quiz.question.options.length) return fail('errCannotPlay');
  const rules = rulesOf(state.config);
  const dealer = state.players.find(p => p.id === playerId) as PlayerState;
  const correct = choice >= 0 && choice === quiz.question.answer;
  const base = { dealerId: playerId, step: quiz.step, choice, answer: quiz.question.answer, question: quiz.question };

  if (correct) {
    const delta = addScore(state, dealer, rules.quizRewards[quiz.step]);
    state.lastQuiz = { ...base, correct: true, delta };
    state.quiz = null;
    state.lastEvent = { key: 'evQuizCorrect', actor: dealer.name, points: delta };
    return { ok: true, state, effects: [{ kind: 'quiz', dealerId: playerId, correct: true, delta, finished: true }] };
  }
  if (quiz.step < 2) {
    state.lastQuiz = { ...base, correct: false, delta: 0 };
    state.quiz = {
      ...quiz,
      step: quiz.step + 1,
      question: makeQuestion(rules.quizDifficulty, rand, [quiz.question.id]),
      deadline: now + rules.quizTimerMs
    };
    return { ok: true, state, effects: [{ kind: 'quiz', dealerId: playerId, correct: false, delta: 0, finished: false }] };
  }
  const delta = addScore(state, dealer, -rules.quizFailPenalty);
  state.lastQuiz = { ...base, correct: false, delta };
  state.quiz = null;
  state.lastEvent = { key: 'evQuizFailed', actor: dealer.name, points: delta };
  return { ok: true, state, effects: [{ kind: 'quiz', dealerId: playerId, correct: false, delta, finished: true }] };
}

/* ------------------------------------------------------------------------- */
/* Timeouts (issued by the authority when a deadline passes)                 */
/* ------------------------------------------------------------------------- */

/** The deadline currently running, if any (quiz first, then the turn timer). */
export function currentDeadline(state: GameState): number | null {
  if (state.phase === 'round_over' || state.phase === 'match_over') return null;
  if (state.dealerPick) return state.dealerPick.deadline;
  return state.quiz ? state.quiz.deadline : state.turnDeadline;
}

function timeout(state: GameState, playerId: string, rand: RandomFn, now: number): EngineResult {
  const deadline = currentDeadline(state);
  if (deadline === null || now < deadline) return fail('errTooEarly');
  if (state.dealerPick) {
    // Picking time is up (unpicked players get a random card), or the reveal is over.
    if (state.dealerPick.stage === 'pick') {
      autoPick(state, rand);
      const effects: GameEffect[] = [];
      maybeRevealPick(state, effects, now);
      return { ok: true, state, effects };
    }
    return { ok: true, state, effects: finishPickReveal(state, rand, now) };
  }
  if (actingPlayerId(state) !== playerId) return fail('errNotTurn');
  if (state.quiz) return answerQuiz(state, playerId, -1, rand, now); // time up = wrong answer

  const rules = rulesOf(state.config);
  const pIdx = state.players.findIndex(p => p.id === playerId);
  const player = state.players[pIdx];
  const effects: GameEffect[] = [{ kind: 'timeout', playerId }];
  const pending = state.pendingAction;
  let res: EngineResult | null = null;

  // Prompts resolve the way a cautious bot would; a plain turn just passes.
  switch (state.phase) {
    case 'choose_color': res = chooseColor(state, playerId, chooseBotColor(player.hand), rand); break;
    case 'choose_swap': {
      const target = state.players.filter(p => p.id !== playerId && !p.eliminated).sort((a, b) => a.hand.length - b.hand.length)[0];
      res = target ? chooseSwapTarget(state, playerId, target.id) : null;
      break;
    }
    case 'challenge_wild4': res = resolveChallenge(state, playerId, false, rand); break;
    case 'penalty_stack': res = acceptPenalty(state, playerId, rand); break;
    case 'drawn_decision': res = keepDrawn(state, playerId); break;
    case 'playing':
      closeCatchWindow(state, playerId);
      state.currentPlayerIndex = nextIndex(state, pIdx, 1);
      res = { ok: true, state, effects: [] };
      break;
  }
  if (!res || !res.ok) return res ?? fail('errCannotPlay');
  // Running out the clock on your own turn costs cards.
  if ((state.phase === 'playing' && !pending) || pending?.type === 'drawn_decision') {
    if (rules.timeoutDraw > 0) givePenalty(res.state, player, rules.timeoutDraw, rand, effects);
  }
  res.state.lastEvent = { key: 'evTimeout', actor: player.name, count: rules.timeoutDraw };
  return { ok: true, state: res.state, effects: [...effects, ...res.effects] };
}

/* ------------------------------------------------------------------------- */
/* Extreme: hand limit, Nusantara events                                     */
/* ------------------------------------------------------------------------- */

function checkEliminations(state: GameState, rand: RandomFn, effects: GameEffect[]): void {
  const limit = rulesOf(state.config).handLimit;
  if (!limit || state.phase === 'round_over' || state.phase === 'match_over') return;
  for (const p of state.players) {
    if (p.eliminated || p.hand.length <= limit) continue;
    const pts = handPoints(p.hand);
    p.eliminated = true;
    p.eliminatedPoints = pts;
    if (rulesOf(state.config).losersPayRate > 0) addScore(state, p, -loserCharge(state, pts));
    // The hand goes back under the draw pile.
    state.drawPile.unshift(...shuffle(p.hand, rand));
    p.hand = [];
    p.unoCalled = false;
    if (state.unoVulnerableId === p.id) state.unoVulnerableId = null;
    effects.push({ kind: 'eliminated', playerId: p.id, points: pts });
    state.lastEvent = { key: 'evEliminated', actor: p.name, count: pts };
  }
  const alive = state.players.filter(p => !p.eliminated);
  if (alive.length === 1) {
    finishRound(state, state.players.indexOf(alive[0]), effects);
    return;
  }
  // A prompt owned by a knocked-out player is dropped; the turn moves on.
  const pending = state.pendingAction;
  const ownerId = pending ? (pending.type === 'challenge_wild4' ? pending.challengerId : pending.playerId) : null;
  const owner = ownerId ? state.players.findIndex(p => p.id === ownerId) : -1;
  if (owner >= 0 && state.players[owner].eliminated) {
    if (state.activeColor === null) state.activeColor = 'red';
    state.pendingAction = null;
    state.phase = 'playing';
    state.currentPlayerIndex = nextIndex(state, owner, 1);
  }
  if (state.players[state.currentPlayerIndex]?.eliminated) {
    state.currentPlayerIndex = nextIndex(state, state.currentPlayerIndex, 1);
  }
}

const EVENTS: NusantaraEvent[] = ['gempa', 'banjir', 'mudik', 'pasarMalam', 'kemarau'];

function applyEvent(state: GameState, event: NusantaraEvent, rand: RandomFn, effects: GameEffect[]): void {
  const alive = state.players.map((p, i) => i).filter(i => !state.players[i].eliminated);
  switch (event) {
    case 'gempa': { // everyone passes their whole hand to the next player
      const hands = state.players.map(p => p.hand);
      for (const i of alive) state.players[nextIndex(state, i, 1)].hand = hands[i];
      break;
    }
    case 'banjir': // everyone draws 2
      for (const i of alive) givePenalty(state, state.players[i], 2, rand, effects);
      break;
    case 'mudik': // the direction turns around
      state.direction = state.direction === 1 ? -1 : 1;
      break;
    case 'pasarMalam': // everyone sells their biggest number card
      for (const i of alive) {
        const p = state.players[i];
        if (p.hand.length < 2) continue;
        const nums = p.hand.filter(c => c.type === 'number');
        if (!nums.length) continue;
        const big = nums.reduce((m, c) => ((c.value ?? 0) > (m.value ?? 0) ? c : m));
        p.hand = p.hand.filter(c => c.id !== big.id);
        // Sold cards go to the bottom of the discard pile, so the visible top cards stay the real play history.
        state.discardPile.unshift(big);
      }
      break;
    case 'kemarau': // one full lap: only the active color (rule checked in canPlayCard)
      break;
  }
  // Every event stays on the table for one full lap so everyone can see what is going on.
  state.activeEvent = { event, turnsLeft: alive.length, turns: alive.length };
  state.lastNusantara = event;
  state.eventCountdown = nextEventGap(rand, alive.length);
  // Nobody is at fault for holding one card after an event.
  for (const p of state.players) p.unoCalled = p.hand.length === 1;
  state.unoVulnerableId = null;
  effects.push({ kind: 'event', event });
  state.lastEvent = { key: 'evEvent', event };
}

/**
 * Single authoritative entry point. Never mutates `prev`.
 */
export function applyAction(prev: GameState, action: GameAction, opts: EngineOptions = {}): EngineResult {
  if (opts.expectedVersion !== undefined && opts.expectedVersion !== prev.version) return fail('errStale');
  if (prev.phase === 'round_over' || prev.phase === 'match_over') return fail('errRoundOver');
  // While the first dealer is being picked, only picks (and the authority's timeouts) count.
  if (prev.dealerPick && action.type !== 'PICK_DEALER_CARD' && action.type !== 'TIMEOUT') return fail('errCannotPlay');
  if (!prev.dealerPick && action.type === 'PICK_DEALER_CARD') return fail('errCannotPlay');
  // While the dealer quiz runs, only the quiz may be answered.
  if (prev.quiz && action.type !== 'QUIZ_ANSWER' && action.type !== 'TIMEOUT') return fail('errQuizActive');
  if (prev.players.find(p => p.id === action.playerId)?.eliminated) return fail('errNotTurn');
  const rand = opts.rand ?? Math.random;
  const now = opts.now ?? Date.now();
  const state = clone(prev);

  let res: EngineResult;
  switch (action.type) {
    case 'PLAY_CARD': res = playCards(state, action.playerId, [action.cardId], rand); break;
    case 'PLAY_CARDS': res = playCards(state, action.playerId, action.cardIds, rand); break;
    case 'ACCEPT_PENALTY': res = acceptPenalty(state, action.playerId, rand); break;
    case 'DRAW_CARD': res = drawCard(state, action.playerId, rand); break;
    case 'KEEP_DRAWN': res = keepDrawn(state, action.playerId); break;
    case 'CHOOSE_COLOR': res = chooseColor(state, action.playerId, action.color, rand); break;
    case 'CHOOSE_SWAP_TARGET': res = chooseSwapTarget(state, action.playerId, action.targetId); break;
    case 'RESOLVE_CHALLENGE': res = resolveChallenge(state, action.playerId, action.challenge, rand); break;
    case 'CALL_UNO': res = callUno(state, action.playerId); break;
    case 'CATCH_UNO': res = catchUno(state, action.playerId, action.targetId, rand); break;
    case 'QUIZ_ANSWER': res = answerQuiz(state, action.playerId, action.choice, rand, now); break;
    case 'PICK_DEALER_CARD': res = pickDealerCard(state, action.playerId, action.slot); break;
    case 'TIMEOUT': res = timeout(state, action.playerId, rand, now); break;
    default: res = fail('errCannotPlay');
  }
  if (!res.ok) return res;
  const next = res.state;
  const effects = res.effects;
  next.version = prev.version + 1;
  const running = () => next.phase !== 'round_over' && next.phase !== 'match_over';

  // The first-dealer pick runs on its own clock; nothing else applies yet.
  if (prev.dealerPick) {
    if (next.dealerPick?.stage === 'reveal' && prev.dealerPick.stage === 'pick') next.dealerPick.deadline = now + DEALER_REVEAL_MS;
    return { ok: true, state: next, effects };
  }

  checkEliminations(next, rand, effects);

  const prevActor = actingPlayerId(prev);
  const turnPassed = running() && !next.quiz && !prev.quiz && actingPlayerId(next) !== prevActor;

  if (turnPassed && next.config.events && next.phase !== 'round_over') {
    // A running event lasts one lap; the next one comes after a random 3-10 laps (never in a burst).
    if (next.activeEvent) {
      next.activeEvent.turnsLeft -= 1;
      if (next.activeEvent.turnsLeft <= 0) {
        effects.push({ kind: 'eventEnded', event: next.activeEvent.event });
        next.activeEvent = null;
      }
    }
    if (next.eventCountdown > 0) next.eventCountdown -= 1;
    if (!next.activeEvent && next.eventCountdown <= 0 && next.phase === 'playing' && !next.pendingAction) {
      const pool = EVENTS.filter(e => e !== next.lastNusantara);
      applyEvent(next, pool[Math.floor(rand() * pool.length)], rand, effects);
      checkEliminations(next, rand, effects);
    }
  }

  // Turn timer (Extreme modes): restarts whenever someone new must act or the actor acted.
  // A grace period keeps card animations from eating into the next player's time.
  const timerMs = turnTimerFor(next);
  if (!timerMs || !running() || next.quiz) {
    next.turnDeadline = null;
  } else if (actingPlayerId(next) !== prevActor || action.playerId === prevActor || prev.quiz) {
    // Never start a turn clock while the cards are still being dealt.
    next.turnDeadline = Math.max(now, next.playStartsAt ?? 0) + timerMs + TURN_GRACE_MS;
    // Everyone gets time to read a challenge result first.
    if (effects.some(e => e.kind === 'challenge')) next.turnDeadline += CHALLENGE_PANEL_MS;
  }

  // The catch window only exists while the player really holds one un-called card
  // (e.g. a Skip in 2-player lets them draw before anyone else acts).
  const v = next.unoVulnerableId;
  if (v) {
    const p = next.players.find(x => x.id === v);
    if (!p || p.hand.length !== 1 || p.unoCalled) next.unoVulnerableId = null;
  }
  return { ok: true, state: next, effects };
}

/** Total cards in the game; must stay constant (used by tests and dev assertions). */
export function countAllCards(state: GameState): number {
  return state.drawPile.length + state.discardPile.length + state.players.reduce((s, p) => s + p.hand.length, 0);
}
