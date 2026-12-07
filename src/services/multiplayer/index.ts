'use client';

import { createStore } from '@/store/createStore';
import { setEmoteBroadcaster } from '@/services/emotes';
import type { GameAction, GameConfig, GameEffect, GameState } from '@/engine';
import { lobbyService } from './lobbyService';
import { OnlineService } from './onlineService';
import type { GameHooks, MultiplayerBackend, Result } from './types';
import type { Lobby } from './protocol';
import { WS_PATH } from './wire';

/**
 * Picks the multiplayer backend:
 * - NEXT_PUBLIC_MULTIPLAYER=online -> WebSocket server only (cross-device)
 * - NEXT_PUBLIC_MULTIPLAYER=local  -> same-browser tabs only (BroadcastChannel)
 * - unset / auto                   -> try the WebSocket server, fall back to same-browser
 * NEXT_PUBLIC_WS_URL overrides the server URL (default: same host, path /ws).
 */
export type NetBackend = 'connecting' | 'online' | 'local';
export const netStore = createStore<{ backend: NetBackend; connected: boolean }>({ backend: 'connecting', connected: false });

const online = new OnlineService();
let active: MultiplayerBackend = lobbyService;
let hooks: GameHooks | null = null;
let ready: Promise<void> | null = null;

function wsUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_WS_URL;
  if (explicit) return explicit;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}${WS_PATH}`;
}

function selectBackend(b: MultiplayerBackend): void {
  active = b;
  if (hooks) b.setHooks(hooks);
  setEmoteBroadcaster(p => active.broadcastEmote(p));
  netStore.setState({ backend: b.kind, connected: b.kind === 'local' ? true : online.connected() });
}

export const multiplayer = {
  init(): Promise<void> {
    if (ready) return ready;
    lobbyService.init(); // always available (also used for the same-browser fallback)
    const mode = (process.env.NEXT_PUBLIC_MULTIPLAYER || 'auto').toLowerCase();
    if (mode === 'local') {
      selectBackend(lobbyService);
      ready = Promise.resolve();
      return ready;
    }
    online.onStatus = connected => {
      if (active === online) netStore.setState({ connected });
    };
    online.init(wsUrl(), { probe: mode !== 'online' });
    ready = online.waitConnected(mode === 'online' ? 1 : 2500).then(ok => {
      if (ok || mode === 'online') selectBackend(online);
      else { online.stop(); selectBackend(lobbyService); }
    });
    return ready;
  },

  get kind(): 'local' | 'online' { return active.kind; },
  get lobby(): Lobby | null { return active.lobby; },
  setHooks(h: GameHooks): void { hooks = h; active.setHooks(h); },
  isHost: () => active.isHost(),
  isAuthority: () => active.isAuthority(),
  refreshIdentity: () => { if (active === online) online.refreshIdentity(); },

  async refreshPublicLobbies(): Promise<void> { await ready; active.refreshPublicLobbies(); },
  async createLobby(cfg: { name: string; maxPlayers: number; isPublic: boolean } & Partial<GameConfig>): Promise<Result> {
    await ready; return active.createLobby(cfg);
  },
  async joinLobby(code: string): Promise<Result> { await ready; return active.joinLobby(code); },
  async tryReconnect(): Promise<boolean> { await ready; return active.tryReconnect(); },
  setReady: (r: boolean) => active.setReady(r),
  addBot: () => active.addBot(),
  removeBot: (id: string) => active.removeBot(id),
  canStart: (l: Lobby) => active.canStart(l),
  startMatch: async (): Promise<Result> => active.startMatch(),
  sendAction: (a: GameAction, v: number) => active.sendAction(a, v),
  requestNextRound: (newMatch: boolean) => active.requestNextRound(newMatch),
  publishGame: (g: GameState, e: GameEffect[]) => active.publishGame(g, e),
  leave: () => active.leave()
};
