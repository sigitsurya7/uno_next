import type { EngineResult, GameAction, GameConfig, GameEffect, GameState } from '@/engine';
import type { EmotePayload } from '@/services/emotes';
import type { Lobby, RejectError } from './protocol';

export type Result = { ok: true } | { ok: false; error: RejectError };

export interface GameHooks {
  /** Local host only: validate + apply an action sent by another tab. */
  applyClientAction(fromId: string, action: GameAction, version: number): EngineResult;
  /** A lobby snapshot carrying a game arrived. */
  onLobbyGame(lobby: Lobby): void;
  /** Local host only: this tab just became host of a running match. */
  onBecameHost(): void;
  /** The lobby this tab was in was closed. */
  onLobbyClosed(): void;
}

/** Common surface of the same-browser (BroadcastChannel) and online (WebSocket) backends. */
export interface MultiplayerBackend {
  readonly kind: 'local' | 'online';
  setHooks(h: GameHooks): void;
  readonly lobby: Lobby | null;
  /** Shows host controls (add bot, start, next round). */
  isHost(): boolean;
  /** Runs the engine locally (local host). The online server is the authority otherwise. */
  isAuthority(): boolean;
  refreshPublicLobbies(): void;
  createLobby(cfg: { name: string; maxPlayers: number; isPublic: boolean } & Partial<GameConfig>): Promise<Result>;
  joinLobby(code: string): Promise<Result>;
  tryReconnect(): Promise<boolean>;
  setReady(ready: boolean): void;
  addBot(): void;
  removeBot(botId: string): void;
  canStart(l: Lobby): boolean;
  startMatch(): Promise<Result> | Result;
  sendAction(action: GameAction, version: number): Promise<Result>;
  requestNextRound(newMatch: boolean): void;
  publishGame(game: GameState, effects: GameEffect[]): void;
  broadcastEmote(p: EmotePayload): void;
  leave(): Promise<void>;
}
