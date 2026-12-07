'use client';

import type { GameAction, GameConfig, GameEffect, GameState } from '@/engine';
import { profileStore } from '@/store/appStores';
import { lobbyStore } from '@/store/gameStores';
import { readString, removeKey, writeString } from '@/services/storage';
import { receiveEmote, type EmotePayload } from '@/services/emotes';
import { generateId } from '@/utils/ids';
import type { GameHooks, MultiplayerBackend, Result } from './types';
import type { Lobby, RejectError } from './protocol';
import { expandLobby, type ClientMsg, type LobbySummary, type ServerMsg } from './wire';
import { setServerTime } from '@/services/clock';

const SECRET_KEY = 'uno_secret_v3';
const ACTIVE_LOBBY_KEY = 'uno_active_lobby_v3';

/**
 * Cross-device multiplayer over WebSocket. The server is authoritative; this
 * client only sends intents and renders the personal views it receives.
 * Reconnects automatically (exponential backoff) and rejoins its room.
 */
export class OnlineService implements MultiplayerBackend {
  readonly kind = 'online' as const;
  private ws: WebSocket | null = null;
  private url = '';
  private hooks: GameHooks | null = null;
  private pending = new Map<string, { resolve: (r: Result) => void; timer: ReturnType<typeof setTimeout> }>();
  private retry = 0;
  private stopped = false;
  private welcomed = false;
  private welcomeWaiters: ((ok: boolean) => void)[] = [];
  onStatus: ((connected: boolean) => void) | null = null;

  private everWelcomed = false;
  private probe = false;

  /** `probe`: auto mode, give up after the first failed attempt so the app falls back quickly. */
  init(url: string, opts: { probe?: boolean } = {}): void {
    this.url = url;
    this.probe = !!opts.probe;
    this.open();
  }

  /** Resolves true once the server accepted our hello (false after `timeoutMs`). */
  waitConnected(timeoutMs: number): Promise<boolean> {
    if (this.welcomed) return Promise.resolve(true);
    return new Promise(resolve => {
      const timer = setTimeout(() => resolve(false), timeoutMs);
      this.welcomeWaiters.push(ok => { clearTimeout(timer); resolve(ok); });
    });
  }

  stop(): void {
    this.stopped = true;
    this.ws?.close();
  }

  setHooks(h: GameHooks): void { this.hooks = h; }
  get lobby(): Lobby | null { return lobbyStore.getState().lobby; }
  private me(): string { return profileStore.getState().id; }
  isHost(): boolean { const l = this.lobby; return !!l && l.hostId === this.me(); }
  isAuthority(): boolean { return false; }
  connected(): boolean { return this.welcomed; }

  /* ------------------------------------------------------------ socket */
  private secret(): string {
    let s = readString(SECRET_KEY, 'session');
    if (!s) { s = generateId('sk') + Math.random().toString(36).slice(2); writeString(SECRET_KEY, s, 'session'); }
    return s;
  }

  private open(): void {
    if (this.stopped || typeof WebSocket === 'undefined') return;
    let ws: WebSocket;
    try { ws = new WebSocket(this.url); } catch { this.scheduleReconnect(); return; }
    this.ws = ws;
    ws.onopen = () => {
      const p = profileStore.getState();
      this.raw({ t: 'hello', playerId: p.id, secret: this.secret(), name: p.name || 'Player', avatar: p.avatar });
    };
    ws.onmessage = ev => {
      let msg: ServerMsg;
      try { msg = JSON.parse(String(ev.data)) as ServerMsg; } catch { return; }
      this.onMessage(msg);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.welcomed) { this.welcomed = false; this.onStatus?.(false); }
      this.pending.forEach(p => { clearTimeout(p.timer); p.resolve({ ok: false, error: 'errOffline' }); });
      this.pending.clear();
      if (this.probe && !this.everWelcomed) {
        this.stopped = true;
        this.welcomeWaiters.splice(0).forEach(w => w(false));
        return;
      }
      this.scheduleReconnect();
    };
    ws.onerror = () => ws.close();
  }

  private scheduleReconnect(): void {
    if (this.stopped) return;
    const delay = Math.min(10_000, 500 * 2 ** this.retry++);
    setTimeout(() => this.open(), delay);
  }

  /** Re-send hello after a profile change so the server shows the new name. */
  refreshIdentity(): void {
    if (!this.welcomed) return;
    const p = profileStore.getState();
    this.raw({ t: 'hello', playerId: p.id, secret: this.secret(), name: p.name || 'Player', avatar: p.avatar });
  }

  private raw(msg: ClientMsg): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  private request(build: (nonce: string) => ClientMsg, timeoutMs = 6000): Promise<Result> {
    const nonce = generateId('n');
    return new Promise(resolve => {
      if (!this.welcomed || !this.raw(build(nonce))) { resolve({ ok: false, error: 'errOffline' }); return; }
      const timer = setTimeout(() => { this.pending.delete(nonce); resolve({ ok: false, error: 'errOffline' }); }, timeoutMs);
      this.pending.set(nonce, { resolve, timer });
    });
  }

  private settle(nonce: string | undefined, r: Result): void {
    if (!nonce) return;
    const p = this.pending.get(nonce);
    if (!p) return;
    clearTimeout(p.timer);
    this.pending.delete(nonce);
    p.resolve(r);
  }

  private onMessage(msg: ServerMsg): void {
    switch (msg.t) {
      case 'welcome': {
        const first = !this.welcomed;
        this.welcomed = true;
        this.everWelcomed = true;
        this.retry = 0;
        if (first) { this.onStatus?.(true); this.welcomeWaiters.splice(0).forEach(w => w(true)); }
        // Server remembers our room (reconnect after a network drop or reload).
        const code = msg.roomCode ?? readString(ACTIVE_LOBBY_KEY, 'session');
        if (code && (!this.lobby || this.lobby.code === code)) this.raw({ t: 'join', nonce: 'rejoin', code });
        return;
      }
      case 'ok': this.settle(msg.nonce, { ok: true }); return;
      case 'error':
        if (msg.error === 'errIdentity') { this.stopped = true; }
        if (msg.nonce === 'rejoin') removeKey(ACTIVE_LOBBY_KEY, 'session');
        this.settle(msg.nonce, { ok: false, error: msg.error as RejectError });
        return;
      case 'lobby': {
        if (typeof msg.lobby.serverNow === 'number') setServerTime(msg.lobby.serverNow);
        const incoming = expandLobby(msg.lobby);
        const cur = this.lobby;
        if (cur && cur.code === incoming.code && incoming.rev <= cur.rev) return;
        lobbyStore.setState({ lobby: incoming });
        writeString(ACTIVE_LOBBY_KEY, incoming.code, 'session');
        if (incoming.game) this.hooks?.onLobbyGame(incoming);
        return;
      }
      case 'lobbies':
        lobbyStore.setState({ publicLobbies: msg.list });
        return;
      case 'closed':
        if (this.lobby?.code === msg.code) {
          lobbyStore.setState({ lobby: null });
          removeKey(ACTIVE_LOBBY_KEY, 'session');
          this.hooks?.onLobbyClosed();
        }
        return;
      case 'emote':
        receiveEmote(msg.payload as EmotePayload);
        return;
      case 'pong':
        return;
    }
  }

  /* ------------------------------------------------------------ API */
  refreshPublicLobbies(): void { this.raw({ t: 'list' }); }

  async createLobby(cfg: { name: string; maxPlayers: number; isPublic: boolean } & Partial<GameConfig>): Promise<Result> {
    const { name, maxPlayers, isPublic, ...config } = cfg;
    const before = this.lobby?.code ?? null;
    const res = await this.request(nonce => ({ t: 'create', nonce, name, maxPlayers, isPublic, config }));
    return res.ok ? this.awaitLobby(l => l.code !== before) : res;
  }

  async joinLobby(code: string): Promise<Result> {
    const res = await this.request(nonce => ({ t: 'join', nonce, code }));
    const want = code.trim().toUpperCase();
    return res.ok ? this.awaitLobby(l => l.code === want) : res;
  }

  /** The ack can race the room snapshot; resolve once the snapshot is in. */
  private async awaitLobby(match: (l: Lobby) => boolean): Promise<Result> {
    for (let i = 0; i < 40; i++) {
      const l = this.lobby;
      if (l && match(l)) return { ok: true };
      await new Promise(r => setTimeout(r, 50));
    }
    return { ok: false, error: 'errOffline' };
  }

  async tryReconnect(): Promise<boolean> {
    const code = readString(ACTIVE_LOBBY_KEY, 'session');
    if (!code) return false;
    if (!(await this.waitConnected(4000))) return false;
    // The welcome handler already sent a rejoin; wait briefly for the room snapshot.
    for (let i = 0; i < 20 && !this.lobby; i++) await new Promise(r => setTimeout(r, 100));
    return !!this.lobby;
  }

  setReady(ready: boolean): void { this.raw({ t: 'ready', ready }); }
  addBot(): void { this.raw({ t: 'addBot' }); }
  removeBot(botId: string): void { this.raw({ t: 'removeBot', botId }); }
  canStart(l: Lobby): boolean { return l.players.length >= 2 && l.players.every(p => p.isBot || p.ready || p.id === l.hostId); }

  async startMatch(): Promise<Result> { return this.request(nonce => ({ t: 'start', nonce })); }

  sendAction(action: GameAction, version: number): Promise<Result> {
    return this.request(nonce => ({ t: 'action', nonce, action, version }));
  }

  requestNextRound(newMatch: boolean): void { this.raw({ t: 'nextRound', newMatch }); }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  publishGame(_game: GameState, _effects: GameEffect[]): void { /* server is authoritative */ }

  broadcastEmote(p: EmotePayload): void { this.raw({ t: 'emote', emoteId: p.emoteId }); }

  async leave(): Promise<void> {
    this.raw({ t: 'leave' });
    lobbyStore.setState({ lobby: null });
    removeKey(ACTIVE_LOBBY_KEY, 'session');
  }

  publicSummaries(): LobbySummary[] { return lobbyStore.getState().publicLobbies; }
}

