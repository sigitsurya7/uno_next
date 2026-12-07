/**
 * Online (WebSocket) protocol shared by the browser client and the Node server.
 * Pure module: relative imports only, no React, no DOM, so the server can load it.
 *
 * The server is authoritative: it runs the engine, the bots and the timers, and
 * sends every player a personal view in which other players' hands and the draw
 * pile are hidden (only counts are visible) until the round ends.
 */
import type { Card, GameAction, GameConfig, GameState } from '../../engine/types';
import { rulesOf } from '../../engine/rules/rules';
import type { Lobby } from './protocol';

export const WS_PATH = '/ws';

/** A game as sent over the wire: draw pile replaced by its size. */
export type WireGame = Omit<GameState, 'drawPile'> & { drawCount: number };
export type WireLobby = Omit<Lobby, 'game'> & { game: WireGame | null; serverNow?: number };

export interface LobbySummary {
  code: string;
  name: string;
  players: number;
  maxPlayers: number;
  config: GameConfig;
}

export interface WireEmote {
  eventId: string;
  roomCode: string;
  playerId: string;
  playerName: string;
  emoteId: string;
  createdAt: number;
}

export type ClientMsg =
  | { t: 'hello'; playerId: string; secret: string; name: string; avatar: string }
  | { t: 'list' }
  | { t: 'create'; nonce: string; name: string; maxPlayers: number; isPublic: boolean; config: Partial<GameConfig> }
  | { t: 'join'; nonce: string; code: string }
  | { t: 'leave' }
  | { t: 'ready'; ready: boolean }
  | { t: 'addBot' }
  | { t: 'removeBot'; botId: string }
  | { t: 'start'; nonce: string }
  | { t: 'action'; nonce: string; action: GameAction; version: number }
  | { t: 'nextRound'; newMatch: boolean }
  | { t: 'emote'; emoteId: string }
  | { t: 'ping' };

export type ServerMsg =
  | { t: 'welcome'; playerId: string; roomCode: string | null }
  | { t: 'ok'; nonce?: string }
  | { t: 'error'; nonce?: string; error: string }
  | { t: 'lobby'; lobby: WireLobby }
  | { t: 'lobbies'; list: LobbySummary[] }
  | { t: 'closed'; code: string }
  | { t: 'emote'; payload: WireEmote }
  | { t: 'pong' };

const hidden = (owner: string, i: number): Card => ({ id: `hidden_${owner}_${i}`, color: 'wild', type: 'wild', value: null });

/** Personal view of a game: only the viewer's own hand is real until the round ends. */
export function redactGame(game: GameState, viewerId: string): WireGame {
  const reveal = game.phase === 'round_over' || game.phase === 'match_over';
  const hideCounts = rulesOf(game.config).hideCounts;
  const { drawPile, ...rest } = game;
  return {
    ...rest,
    drawCount: drawPile.length,
    players: game.players.map(p => {
      if (reveal || p.id === viewerId) return p;
      // Extreme modes: the count itself is secret until the player is down to one card.
      if (hideCounts && p.hand.length > 1) return { ...p, hand: [], countHidden: true };
      return { ...p, hand: p.hand.map((_, i) => hidden(p.id, i)) };
    }),
    // First-dealer pick: face-down cards stay secret until they are flipped together.
    dealerPick: game.dealerPick
      ? {
          ...game.dealerPick,
          slots: game.dealerPick.slots.map((c, i) => {
            const shown = game.dealerPick!.stage === 'reveal' && Object.values(game.dealerPick!.picks).includes(i);
            return shown ? c : { id: c.id, color: 'wild' as const, type: 'number' as const, value: null };
          })
        }
      : null,
    // Nobody (not even the dealer) receives the quiz answer key.
    quiz: game.quiz ? { ...game.quiz, question: { ...game.quiz.question, answer: -1 } } : null,
    // A pending drawn-card decision names a card id that only its owner should see.
    pendingAction:
      game.pendingAction?.type === 'drawn_decision' && game.pendingAction.playerId !== viewerId
        ? { ...game.pendingAction, cardId: 'hidden' }
        : game.pendingAction
  };
}

export function redactLobby(lobby: Lobby, viewerId: string, serverNow = Date.now()): WireLobby {
  return { ...lobby, game: lobby.game ? redactGame(lobby.game, viewerId) : null, serverNow };
}

/** Client side: turn a wire game back into a GameState (draw pile as placeholders, for counts only). */
export function expandGame(wire: WireGame): GameState {
  const { drawCount, ...rest } = wire;
  return { ...rest, drawPile: Array.from({ length: drawCount }, (_, i) => hidden('draw', i)) };
}

export function expandLobby(wire: WireLobby): Lobby {
  const { serverNow, ...rest } = wire;
  void serverNow;
  return { ...rest, game: wire.game ? expandGame(wire.game) : null };
}
