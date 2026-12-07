'use client';

import { createRound, normalizeConfig, type GameAction, type GameConfig, type GameEffect, type GameState } from '@/engine';
import { profileStore, regenerateSessionId } from '@/store/appStores';
import { lobbyStore } from '@/store/gameStores';
import { STORAGE_KEYS, readJSON, readString, removeKey, writeJSON, writeString } from '@/services/storage';
import { generateAvatarUrl, generateRoomCode, normalizeRoomCode } from '@/utils/ids';
import { receiveEmote, type EmotePayload } from '@/services/emotes';
import type { GameHooks, MultiplayerBackend, Result } from './types';
import type { LobbySummary } from './wire';
import {
  CHANNEL_NAME, HEARTBEAT_MS, LOBBY_STALE_MS, PEER_TIMEOUT_MS,
  type Intent, type Lobby, type NetMessage, type RejectError
} from './protocol';

/**
 * Host-authoritative lobby + match sync over BroadcastChannel (same browser).
 *
 * - Every tab has its own player id (sessionStorage), fixing D2.
 * - Only the host writes the lobby and applies game actions; clients send intents (D3/D5).
 * - Heartbeats detect disconnects; a disconnected human is played by the host's bot AI,
 *   and a silent host is replaced by the next connected human (D4).
 * - A reloaded tab keeps its id and rejoins its lobby (reconnection).
 */

import { BOT_NAMES } from '@/constants/bots';
export { BOT_NAMES };
const ACTIVE_LOBBY_KEY = 'uno_active_lobby_v3';

type Pending = { resolve: (r: { ok: true } | { ok: false; error: RejectError }) => void; timer: ReturnType<typeof setTimeout>; check: (l: Lobby) => boolean };

class LobbyService implements MultiplayerBackend {
  readonly kind = 'local' as const;
  private channel: BroadcastChannel | null = null;
  private hooks: GameHooks | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private lastHostMsgAt = 0;
  private lastSeen = new Map<string, number>();
  private pending = new Map<string, Pending>();
  private started = false;

  /* ------------------------------------------------------------ setup */
  init(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (ev: MessageEvent<NetMessage>) => this.onMessage(ev.data);
    }
    // Duplicated tabs copy sessionStorage: make sure our id is unique.
    const nonce = Math.random().toString(36).slice(2);
    this.post({ t: 'ID_CHECK', id: profileStore.getState().id, nonce });
    window.addEventListener('storage', ev => {
      if (ev.key === STORAGE_KEYS.lobbies) this.refreshPublicLobbies();
    });
    window.addEventListener('pagehide', () => this.onPageHide());
  }

  setHooks(h: GameHooks): void { this.hooks = h; }

  private me(): string { return profileStore.getState().id; }
  get lobby(): Lobby | null { return lobbyStore.getState().lobby; }
  isHost(): boolean { const l = this.lobby; return !!l && l.hostId === this.me(); }
  isAuthority(): boolean { return this.isHost(); }
  broadcastEmote(p: EmotePayload): void { this.post({ t: 'EMOTE', payload: p }); }
  /** Local host deals next rounds itself (see gameSession). */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  requestNextRound(_newMatch: boolean): void { /* authority handles it locally */ }

  private post(msg: NetMessage): void {
    try { this.channel?.postMessage(msg); } catch { /* channel closed */ }
  }

  /* ------------------------------------------------------------ storage (host only writes) */
  private readAll(): Record<string, Lobby> { return readJSON<Record<string, Lobby>>(STORAGE_KEYS.lobbies, {}); }
  private persist(l: Lobby): void {
    const all = this.readAll();
    all[l.code] = { ...l, game: null, lastEffects: [] }; // listing only: never store hands in localStorage
    writeJSON(STORAGE_KEYS.lobbies, all);
  }
  private unpersist(code: string): void {
    const all = this.readAll();
    delete all[code];
    writeJSON(STORAGE_KEYS.lobbies, all);
  }

  refreshPublicLobbies(): void {
    const now = Date.now();
    const all = this.readAll();
    // Garbage-collect lobbies whose host stopped heart-beating long ago.
    let dirty = false;
    for (const [code, l] of Object.entries(all)) {
      if (now - (l.hostSeenAt || 0) > 10 * 60_000) { delete all[code]; dirty = true; }
    }
    if (dirty) writeJSON(STORAGE_KEYS.lobbies, all);
    const list = Object.values(all)
      .filter(l => l.isPublic && l.status === 'waiting' && now - (l.hostSeenAt || 0) < LOBBY_STALE_MS)
      .sort((a, b) => b.hostSeenAt - a.hostSeenAt);
    const summaries: LobbySummary[] = list.map(l => ({ code: l.code, name: l.name, players: l.players.length, maxPlayers: l.maxPlayers, config: l.config }));
    lobbyStore.setState({ publicLobbies: summaries });
  }

  /* ------------------------------------------------------------ lobby state */
  private setLobby(l: Lobby | null): void {
    lobbyStore.setState({ lobby: l });
    if (l) writeString(ACTIVE_LOBBY_KEY, l.code, 'session');
    else removeKey(ACTIVE_LOBBY_KEY, 'session');
  }

  /** Host: bump rev, store, broadcast, notify local game. */
  private publish(mut: (l: Lobby) => void): Lobby | null {
    const cur = this.lobby;
    if (!cur || !this.isHost()) return null;
    const next: Lobby = structuredClone(cur);
    mut(next);
    next.rev = cur.rev + 1;
    next.hostSeenAt = Date.now();
    this.setLobby(next);
    this.persist(next);
    this.post({ t: 'STATE', lobby: next });
    // The local game session ignores snapshots it already has (version check).
    if (next.game) this.hooks?.onLobbyGame(next);
    return next;
  }

  /** Host: publish a new authoritative game state (called by the game session). */
  publishGame(game: GameState, effects: GameEffect[]): void {
    this.publish(l => {
      l.game = game;
      l.lastEffects = effects;
      l.status = 'playing';
      // Keep lobby presence in sync with the game's view.
      l.players.forEach(p => {
        const gp = game.players.find(x => x.id === p.id);
        if (gp) p.connected = gp.connected || p.isBot;
      });
    });
  }

  /* ------------------------------------------------------------ public API */
  async createLobby(cfg: { name: string; maxPlayers: number; isPublic: boolean } & Partial<GameConfig>): Promise<Result> {
    const me = profileStore.getState();
    const lobby: Lobby = {
      code: this.uniqueCode(),
      name: cfg.name.trim() || `${me.name}'s Table`,
      hostId: me.id,
      maxPlayers: Math.max(2, Math.min(10, Number(cfg.maxPlayers) || 4)),
      config: normalizeConfig(cfg),
      isPublic: cfg.isPublic,
      status: 'waiting',
      players: [{ id: me.id, name: me.name, avatar: me.avatar, isBot: false, ready: true, connected: true }],
      game: null,
      lastEffects: [],
      rev: 1,
      hostSeenAt: Date.now()
    };
    this.setLobby(lobby);
    this.persist(lobby);
    this.post({ t: 'STATE', lobby });
    this.startHeartbeat();
    return { ok: true };
  }

  private uniqueCode(): string {
    const all = this.readAll();
    let code = generateRoomCode();
    while (all[code]) code = generateRoomCode();
    return code;
  }

  async joinLobby(rawCode: string): Promise<Result> {
    const code = normalizeRoomCode(rawCode);
    if (code.length !== 6) return { ok: false, error: 'errCodeFormat' };
    const listed = this.readAll()[code];
    if (!listed) return { ok: false, error: 'errLobbyNotFound' };
    if (Date.now() - (listed.hostSeenAt || 0) > LOBBY_STALE_MS) return { ok: false, error: 'errHostOffline' };
    const me = profileStore.getState();
    const known = listed.players.some(p => p.id === me.id);
    if (!known && listed.status !== 'waiting') return { ok: false, error: 'errLobbyStarted' };
    if (!known && listed.players.length >= listed.maxPlayers) return { ok: false, error: 'errLobbyFull' };

    // Temporarily adopt the listing so incoming STATEs for this code are accepted.
    this.setLobby({ ...listed, rev: 0 });
    const res = await this.sendIntent(code, { kind: 'join', player: { id: me.id, name: me.name, avatar: me.avatar } },
      l => l.players.some(p => p.id === me.id), 2500);
    if (!res.ok) { this.setLobby(null); return res.error === 'errStale' ? { ok: false, error: 'errHostOffline' } : res; }
    this.startHeartbeat();
    return { ok: true };
  }

  /** On boot: rejoin the lobby this tab was in before a reload. */
  async tryReconnect(): Promise<boolean> {
    const code = readString(ACTIVE_LOBBY_KEY, 'session');
    if (!code) return false;
    const res = await this.joinLobby(code);
    if (!res.ok) removeKey(ACTIVE_LOBBY_KEY, 'session');
    return res.ok;
  }

  setReady(ready: boolean): void {
    const l = this.lobby;
    if (!l) return;
    if (this.isHost()) this.handleIntent(this.me(), { kind: 'ready', ready }, '');
    else void this.sendIntent(l.code, { kind: 'ready', ready }, () => true, 2000);
  }

  addBot(): void {
    this.publish(l => {
      if (l.status !== 'waiting' || l.players.length >= l.maxPlayers) return;
      const used = new Set(l.players.map(p => p.name));
      const name = BOT_NAMES.find(n => !used.has(n)) ?? `Bot ${l.players.length}`;
      const i = l.players.filter(p => p.isBot).length + 1;
      l.players.push({
        id: `bot_${l.code}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        name,
        avatar: generateAvatarUrl(`uno_bot_${name}_${l.code}_${i}`),
        isBot: true,
        ready: true,
        connected: true
      });
    });
  }

  removeBot(botId: string): void {
    this.publish(l => {
      if (l.status !== 'waiting') return;
      l.players = l.players.filter(p => !(p.isBot && p.id === botId));
    });
  }

  canStart(l: Lobby): boolean {
    return l.players.length >= 2 && l.players.every(p => p.isBot || p.ready || p.id === l.hostId);
  }

  /** Host: deal the first round. */
  startMatch(): Result {
    const l = this.lobby;
    if (!l || !this.isHost() || l.status !== 'waiting') return { ok: false, error: 'errCannotPlay' };
    if (l.players.length < 2) return { ok: false, error: 'needTwoPlayers' };
    if (!this.canStart(l)) return { ok: false, error: 'allMustBeReady' };
    const { state, effects } = createRound(
      l.players.map(p => ({ id: p.id, name: p.name, avatar: p.avatar, isBot: p.isBot, score: 0 })),
      l.config,
      // The players pick the first dealer themselves; the deal animation follows.
      { now: Date.now(), startDelayMs: 4200, quizDelayMs: 300, pickDealer: true }
    );
    this.publishGame(state, effects);
    return { ok: true };
  }

  /** Client: send a game action to the host. Resolves when the host accepted or rejected it. */
  sendAction(action: GameAction, version: number): Promise<Result> {
    const l = this.lobby;
    if (!l) return Promise.resolve({ ok: false, error: 'errCannotPlay' });
    return this.sendIntent(l.code, { kind: 'action', action, version }, lb => (lb.game?.version ?? -1) > version, 4000);
  }

  async leave(): Promise<void> {
    const l = this.lobby;
    if (!l) return;
    if (this.isHost()) {
      const successor = l.players.find(p => !p.isBot && p.id !== l.hostId && p.connected);
      if (!successor) {
        this.unpersist(l.code);
        this.post({ t: 'CLOSED', code: l.code });
      } else {
        this.publish(x => {
          x.hostId = successor.id;
          this.dropPlayer(x, this.me());
        });
      }
    } else {
      this.post({ t: 'INTENT', code: l.code, from: this.me(), intent: { kind: 'leave' }, nonce: 'leave' });
    }
    this.stopHeartbeat();
    this.setLobby(null);
  }

  private onPageHide(): void {
    // A reload keeps the active-lobby key so the tab can reconnect; the host hands off
    // only if it really goes away (heartbeat timeout handles that case).
    const l = this.lobby;
    if (l && !this.isHost()) this.post({ t: 'INTENT', code: l.code, from: this.me(), intent: { kind: 'ping' }, nonce: 'bye' });
  }

  /* ------------------------------------------------------------ intents */
  private sendIntent(code: string, intent: Intent, check: (l: Lobby) => boolean, timeoutMs: number)
    : Promise<{ ok: true } | { ok: false; error: RejectError }> {
    const nonce = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        this.pending.delete(nonce);
        resolve({ ok: false, error: 'errStale' });
      }, timeoutMs);
      this.pending.set(nonce, { resolve, timer, check });
      this.post({ t: 'INTENT', code, from: this.me(), intent, nonce });
    });
  }

  private reject(code: string, to: string, error: RejectError, nonce: string): void {
    this.post({ t: 'REJECT', code, to, error, nonce });
  }

  /** Host-side intent handling. */
  private handleIntent(from: string, intent: Intent, nonce: string): void {
    const l = this.lobby;
    if (!l || !this.isHost()) return;
    this.lastSeen.set(from, Date.now());

    switch (intent.kind) {
      case 'ping': {
        const p = l.players.find(x => x.id === from);
        if (p && !p.connected) this.setConnected(from, true);
        return;
      }
      case 'request':
        this.post({ t: 'STATE', lobby: l });
        return;
      case 'join': {
        const existing = l.players.find(p => p.id === from);
        if (existing) { this.setConnected(from, true, intent.player); return; }
        if (l.status !== 'waiting') return this.reject(l.code, from, 'errLobbyStarted', nonce);
        if (l.players.length >= l.maxPlayers) return this.reject(l.code, from, 'errLobbyFull', nonce);
        this.publish(x => {
          x.players.push({ ...intent.player, isBot: false, ready: false, connected: true });
        });
        return;
      }
      case 'leave':
        this.publish(x => this.dropPlayer(x, from));
        return;
      case 'ready':
        this.publish(x => {
          const p = x.players.find(pp => pp.id === from);
          if (p && x.status === 'waiting') p.ready = intent.ready;
        });
        return;
      case 'action': {
        if (!this.hooks) return this.reject(l.code, from, 'errCannotPlay', nonce);
        const res = this.hooks.applyClientAction(from, intent.action, intent.version);
        if (!res.ok) this.reject(l.code, from, res.error, nonce);
        return; // success is published by the game session via publishGame
      }
    }
  }

  /** Waiting lobby: remove the player. Running match: they become bot-controlled. */
  private dropPlayer(l: Lobby, id: string): void {
    if (l.status === 'waiting') {
      l.players = l.players.filter(p => p.id !== id);
    } else {
      const p = l.players.find(pp => pp.id === id);
      if (p) p.connected = false;
      const gp = l.game?.players.find(pp => pp.id === id);
      if (gp) gp.connected = false;
    }
    if (l.game) {
      l.game = { ...l.game, version: l.game.version + 1 };
      l.lastEffects = [];
    }
  }

  private setConnected(id: string, connected: boolean, info?: { name: string; avatar: string }): void {
    if (connected) this.lastSeen.set(id, Date.now());
    this.publish(l => {
      const p = l.players.find(pp => pp.id === id);
      if (p) {
        p.connected = connected;
        if (info) { p.name = info.name; p.avatar = info.avatar; }
      }
      const gp = l.game?.players.find(pp => pp.id === id);
      if (l.game && gp && gp.connected !== connected) {
        gp.connected = connected;
        l.game = { ...l.game, version: l.game.version + 1 };
        l.lastEffects = [];
      }
    });
  }

  /* ------------------------------------------------------------ messages */
  private onMessage(msg: NetMessage): void {
    if (!msg || typeof msg !== 'object') return;
    const me = this.me();
    switch (msg.t) {
      case 'ID_CHECK':
        if (msg.id === me) this.post({ t: 'ID_TAKEN', id: msg.id, nonce: msg.nonce });
        return;
      case 'ID_TAKEN':
        if (msg.id === me && !this.lobby) regenerateSessionId();
        return;
      case 'EMOTE':
        receiveEmote(msg.payload as EmotePayload);
        return;
      case 'INTENT':
        if (this.lobby?.code === msg.code) this.handleIntent(msg.from, msg.intent, msg.nonce);
        return;
      case 'REJECT': {
        if (msg.to !== me) return;
        const p = this.pending.get(msg.nonce);
        if (p) { clearTimeout(p.timer); this.pending.delete(msg.nonce); p.resolve({ ok: false, error: msg.error }); }
        return;
      }
      case 'CLOSED':
        if (this.lobby?.code === msg.code) {
          this.stopHeartbeat();
          this.setLobby(null);
          this.hooks?.onLobbyClosed();
        }
        return;
      case 'STATE':
        this.onState(msg.lobby);
        return;
    }
  }

  private onState(incoming: Lobby): void {
    const cur = this.lobby;
    if (!cur || cur.code !== incoming.code) return;
    this.lastHostMsgAt = Date.now();
    const newer = incoming.rev > cur.rev || (incoming.rev === cur.rev && incoming.hostId < cur.hostId && incoming.hostId !== cur.hostId);
    if (!newer) return;
    const wasHost = cur.hostId === this.me();
    const me = this.me();
    // We were removed (e.g. left from another path): drop out.
    if (incoming.status === 'waiting' && !incoming.players.some(p => p.id === me) && cur.rev > 0) {
      this.setLobby(null);
      this.stopHeartbeat();
      this.hooks?.onLobbyClosed();
      return;
    }
    this.setLobby(incoming);
    for (const [nonce, p] of this.pending) {
      if (p.check(incoming)) { clearTimeout(p.timer); this.pending.delete(nonce); p.resolve({ ok: true }); }
    }
    if (incoming.game) this.hooks?.onLobbyGame(incoming);
    if (!wasHost && incoming.hostId === me) {
      this.persist(incoming);
      this.hooks?.onBecameHost();
    }
  }

  /* ------------------------------------------------------------ heartbeat & failover */
  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.lastHostMsgAt = Date.now();
    this.heartbeat = setInterval(() => this.tick(), HEARTBEAT_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
    this.pending.forEach(p => { clearTimeout(p.timer); p.resolve({ ok: false, error: 'errStale' }); });
    this.pending.clear();
  }

  private tick(): void {
    const l = this.lobby;
    if (!l) return;
    const now = Date.now();
    if (this.isHost()) {
      // Heartbeat: refresh listing + let clients know we are alive (rev unchanged,
      // local store untouched so the UI does not re-render every beat).
      const beat = { ...l, hostSeenAt: now };
      this.persist(beat);
      this.post({ t: 'STATE', lobby: beat });
      for (const p of l.players) {
        if (p.isBot || p.id === l.hostId || !p.connected) continue;
        const seen = this.lastSeen.get(p.id) ?? now;
        if (!this.lastSeen.has(p.id)) this.lastSeen.set(p.id, now);
        if (now - seen > PEER_TIMEOUT_MS) {
          if (l.status === 'waiting') this.publish(x => this.dropPlayer(x, p.id));
          else this.setConnected(p.id, false);
        }
      }
      return;
    }
    this.post({ t: 'INTENT', code: l.code, from: this.me(), intent: { kind: 'ping' }, nonce: 'ping' });
    // The host went silent: connected humans take over in seat order, each one
    // waiting 3 s longer than the previous so a dead candidate is skipped.
    const order = l.players.filter(p => !p.isBot && p.connected && p.id !== l.hostId).map(p => p.id);
    const pos = order.indexOf(this.me());
    if (pos >= 0 && now - this.lastHostMsgAt > PEER_TIMEOUT_MS + pos * 3000) this.failover(l);
  }

  private failover(l: Lobby): void {
    const oldHost = l.hostId;
    const takeover: Lobby = structuredClone(l);
    takeover.hostId = this.me();
    this.dropPlayer(takeover, oldHost);
    takeover.rev = l.rev + 1;
    takeover.hostSeenAt = Date.now();
    this.setLobby(takeover);
    this.persist(takeover);
    this.post({ t: 'STATE', lobby: takeover });
    if (takeover.game) this.hooks?.onLobbyGame(takeover);
    this.hooks?.onBecameHost();
  }
}

export const lobbyService = new LobbyService();
