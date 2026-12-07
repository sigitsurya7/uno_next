import type { GameState } from '../types';

/**
 * Index of the player `steps` seats away in the current direction, skipping
 * players knocked out of the round (Extreme hand limit).
 */
export function nextIndex(state: Pick<GameState, 'players' | 'direction'>, fromIdx: number, steps = 1): number {
  const n = state.players.length;
  if (!state.players.some((p, i) => i !== fromIdx && !p.eliminated)) return fromIdx;
  let idx = fromIdx;
  let moved = 0;
  let guard = 0;
  while (moved < steps && guard++ < n * (steps + 1)) {
    idx = (((idx + state.direction) % n) + n) % n;
    if (!state.players[idx].eliminated) moved++;
  }
  return idx;
}

export function activeCount(state: Pick<GameState, 'players'>): number {
  return state.players.filter(p => !p.eliminated).length;
}

/** The player who must act now (quiz dealer, prompt owner, or the current player). */
export function actingPlayerId(state: GameState): string | null {
  if (state.phase === 'round_over' || state.phase === 'match_over') return null;
  const pick = state.dealerPick;
  if (pick) return pick.contenders.find(id => pick.picks[id] === undefined) ?? pick.contenders[0] ?? null;
  if (state.quiz) return state.quiz.dealerId;
  const p = state.pendingAction;
  if (p) {
    if (p.type === 'challenge_wild4') return p.challengerId;
    return p.playerId;
  }
  return state.players[state.currentPlayerIndex]?.id ?? null;
}

/**
 * The bot (or bot-played human) that should move next, if any. During the
 * first-dealer pick several players choose at once, so any unpicked bot qualifies.
 */
export function nextBotActor(state: GameState, isBotControlled: (id: string) => boolean): string | null {
  const pick = state.dealerPick;
  if (pick) {
    if (pick.stage !== 'pick') return null;
    return pick.contenders.find(id => pick.picks[id] === undefined && isBotControlled(id)) ?? null;
  }
  const actor = actingPlayerId(state);
  return actor && isBotControlled(actor) ? actor : null;
}
