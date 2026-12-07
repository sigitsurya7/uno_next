import type { EngineErrorKey, GameAction, GameConfig, GameEffect, GameState } from '@/engine';
import type { TranslationKey } from '@/localization/en';
import type { EmotePayload } from '@/services/emotes';

/**
 * Same-browser multiplayer protocol (BroadcastChannel). The original synced
 * lobbies across tabs of one browser; this keeps that scope but makes the host
 * tab authoritative: clients send intents, the host validates them with the
 * engine and broadcasts the result (fixes D3, D5).
 */
export interface LobbyPlayer {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  ready: boolean;
  connected: boolean;
}

export interface Lobby {
  code: string;
  name: string;
  hostId: string;
  maxPlayers: number;
  config: GameConfig;
  isPublic: boolean;
  status: 'waiting' | 'playing';
  players: LobbyPlayer[];
  game: GameState | null;
  /** Effects of the last game transition, so clients can animate remote moves. */
  lastEffects: GameEffect[];
  /** Monotonic revision; a higher rev always wins. */
  rev: number;
  /** Host heartbeat (ms epoch), used to hide dead lobbies. */
  hostSeenAt: number;
}

export type Intent =
  | { kind: 'join'; player: { id: string; name: string; avatar: string } }
  | { kind: 'leave' }
  | { kind: 'ready'; ready: boolean }
  | { kind: 'action'; action: GameAction; version: number }
  | { kind: 'ping' }
  | { kind: 'request' };

export type RejectError = TranslationKey | EngineErrorKey;

export type NetMessage =
  | { t: 'STATE'; lobby: Lobby }
  | { t: 'INTENT'; code: string; from: string; intent: Intent; nonce: string }
  | { t: 'REJECT'; code: string; to: string; error: RejectError; nonce: string }
  | { t: 'CLOSED'; code: string }
  | { t: 'EMOTE'; payload: EmotePayload }
  | { t: 'ID_CHECK'; id: string; nonce: string }
  | { t: 'ID_TAKEN'; id: string; nonce: string };

export const CHANNEL_NAME = 'uno_net_v3';
export const HEARTBEAT_MS = 2000;
export const PEER_TIMEOUT_MS = 7000;
export const LOBBY_STALE_MS = 9000;
