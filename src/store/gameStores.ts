'use client';

import { createStore } from './createStore';
import type { Card, GameState } from '@/engine';
import type { Lobby } from '@/services/multiplayer/protocol';
import type { LobbySummary } from '@/services/multiplayer/wire';

/** Authoritative (or last received) game state. Never mutated by animations. */
export interface GameStoreState {
  state: GameState | null;
  mode: 'bots' | 'online' | null;
  lobbyCode: string | null;
}
export const gameStore = createStore<GameStoreState>({ state: null, mode: null, lobbyCode: null });

/**
 * Presentation-only state: what the table *shows* while animations run.
 * Kept separate so animations never touch game rules.
 */
export interface VisualState {
  /** `${matchId}:${round}` currently being dealt, or null. */
  dealing: string | null;
  /** First round: the "draw the highest card" dealer reveal is showing. */
  revealing: boolean;
  /** Cards revealed per player during the deal. */
  visibleCounts: Record<string, number>;
  discardRevealed: boolean;
  /** Local input lock while our own action animates or awaits the host. */
  busy: boolean;
  /** Card ids currently flying out of the local hand (hidden in the hand meanwhile). */
  flyingCardIds: string[];
  /** Stacking house rule: card ids picked to be played together, in play order. */
  selection: string[];
  /** Monotonic counter used to restart the shake animation on a card. */
  shake: { cardId: string; n: number } | null;
  /** Cards that already landed on the discard pile during a play animation, before the state commits. */
  landed: Card[];
  /** Stacked play being shown (who, which cards in order); n restarts the caption. */
  stackShow: { actorId: string; cards: Card[]; n: number } | null;
}
export const visualStore = createStore<VisualState>({
  dealing: null,
  visibleCounts: {},
  revealing: false,
  discardRevealed: true,
  busy: false,
  flyingCardIds: [],
  selection: [],
  shake: null,
  landed: [],
  stackShow: null
});

/** Lobby room state as seen by this tab (host copy or last broadcast). */
export interface LobbyStoreState {
  lobby: Lobby | null;
  publicLobbies: LobbySummary[];
}
export const lobbyStore = createStore<LobbyStoreState>({ lobby: null, publicLobbies: [] });

/** Card explanation popover (hover on desktop, long-press on phones). */
export interface CardInfoState {
  card: Card | null;
  /** Screen rect of the card the popover points at. */
  rect: { left: number; top: number; width: number } | null;
  /** 'hand' cards get a playability line; 'pile' is the top card. */
  source: 'hand' | 'pile';
}
export const cardInfoStore = createStore<CardInfoState>({ card: null, rect: null, source: 'hand' });
