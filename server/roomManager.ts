/**
 * Server-authoritative rooms for online play (cross-device).
 *
 * The room logic mirrors the same-browser host (src/services/multiplayer/lobbyService.ts)
 * but runs on the server: every action is validated by the shared engine with
 * `expectedVersion`, bots and disconnected humans are played here, and each client
 * receives a personal view with other hands hidden.
 *
 * Transport-agnostic (no `ws` import) so it can be unit-tested with fake sockets.
 */
import {
  actingPlayerId, applyAction, botThinkMs, createNextRound, createRound, currentDeadline, decideBotMove, nextBotActor, normalizeConfig,
  type GameAction, type GameConfig, type GameEffect, type GameState, type RandomFn
} from '../src/engine/index';
import { BOT_NAMES } from '../src/constants/bots';
import { generateAvatarUrl, normalizeRoomCode, ROOM_CODE_ALPHABET } from '../src/utils/ids';
import { EMOTE_LIST } from '../src/components/emotes/emoteArt';
import type { Lobby, LobbyPlayer } from '../src/services/multiplayer/protocol';
import { redactLobby, type ClientMsg, type LobbySummary, type ServerMsg } from '../src/services/multiplayer/wire';

export interface RoomManagerOptions {
  now?: () => number;
  rand?: RandomFn;
  /** Bot think time range in ms (includes time for clients to animate the previous move). */
  botDelay?: [number, number];
  /** Rooms without any connected human are deleted after this many ms. */
  emptyRoomTtl?: number;
  maxRooms?: number;
  /** A waiting-room player who drops is kept this long so a page reload does not kick them. */
  waitingGraceMs?: number;
  /** Players pick the first dealer from face-down cards (default). Off = automatic draw (tests). */
  pickDealer?: boolean;
  log?: (msg: string) => void;
}

interface Connection {
  id: string;
  send: (msg: ServerMsg) => void;
  playerId: string | null;
  lastEmoteAt: number;
}

interface Room {
  lobby: Lobby;
  botTimer: ReturnType<typeof setTimeout> | null;
  deadlineTimer: ReturnType<typeof setTimeout> | null;
  emptySince: number | null;
}

/** Client deal animation before turn timers start; the quiz runs during the deal. */
const START_DELAY = 4200;
const QUIZ_DELAY = 300;

interface Identity { secret: string; name: string; avatar: string; roomCode: string | null }

const str = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max ? v.trim() : null;

export class RoomManager {
  private conns = new Map<string, Connection>();
  /** playerId -> connection id (one live socket per player; a new one replaces the old). */
  private online = new Map<string, string>();
  private identities = new Map<string, Identity>();
  private rooms = new Map<string, Room>();
  private seq = 0;
  private readonly now: () => number;
  private readonly rand: RandomFn;
  /** Fixed bot delay (tests); by default bots are paced by botThinkMs. */
  private readonly botDelay: [number, number] | null;
  private readonly pickDealer: boolean;
  private readonly emptyRoomTtl: number;
  private readonly maxRooms: number;
  private readonly waitingGraceMs: number;
  private readonly log: (msg: string) => void;

  constructor(opts: RoomManagerOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.rand = opts.rand ?? Math.random;
    this.botDelay = opts.botDelay ?? null;
    this.pickDealer = opts.pickDealer ?? true;
    this.emptyRoomTtl = opts.emptyRoomTtl ?? 10 * 60_000;
    this.maxRooms = opts.maxRooms ?? 500;
    this.waitingGraceMs = opts.waitingGraceMs ?? 20_000;
    this.log = opts.log ?? (() => undefined);
  }

  /* ------------------------------------------------------------ connections */
  connect(send: (msg: ServerMsg) => void): string {
    const id = `c${++this.seq}`;
    this.conns.set(id, { id, send, playerId: null, lastEmoteAt: 0 });
    return id;
  }

  disconnect(connId: string): void {
    const conn = this.conns.get(connId);
    this.conns.delete(connId);
    if (!conn?.playerId || this.online.get(conn.playerId) !== connId) return;
    this.online.delete(conn.playerId);
    const room = this.roomOf(conn.playerId);
    if (!room) return;
    const pid = conn.playerId;
    this.setPresence(room, pid, false);
    if (room.lobby.status === 'waiting') {
      setTimeout(() => {
        const p = room.lobby.players.find(x => x.id === pid);
        if (this.rooms.get(room.lobby.code) === room && room.lobby.status === 'waiting' && p && !p.connected) {
          const id = this.identities.get(pid);
          if (id?.roomCode === room.lobby.code) id.roomCode = null;
          this.removeFromWaiting(room, pid);
        }
      }, this.waitingGraceMs);
    }
  }

  handle(connId: string, raw: unknown): void {
    const conn = this.conns.get(connId);
    if (!conn || !raw || typeof raw !== 'object') return;
    const msg = raw as ClientMsg;
    if (msg.t === 'hello') return this.hello(conn, msg);
    if (msg.t === 'ping') return conn.send({ t: 'pong' });
    if (!conn.playerId) return conn.send({ t: 'error', error: 'errNotConnected' });
    const pid = conn.playerId;
    const nonce = 'nonce' in msg && typeof msg.nonce === 'string' ? msg.nonce.slice(0, 40) : undefined;
    try {
      switch (msg.t) {
        case 'list': return conn.send({ t: 'lobbies', list: this.publicList() });
        case 'create': return this.create(conn, pid, msg);
        case 'join': return this.join(conn, pid, msg.code, nonce);
        case 'leave': return this.leave(pid);
        case 'ready': return this.mutateWaiting(pid, l => { const p = l.players.find(x => x.id === pid); if (p) p.ready = !!msg.ready; });
        case 'addBot': return this.addBot(pid);
        case 'removeBot': return this.hostOnly(pid, room => this.mutateWaiting(pid, l => { l.players = l.players.filter(p => !(p.isBot && p.id === msg.botId)); }, room));
        case 'start': return this.start(conn, pid, nonce);
        case 'action': return this.action(conn, pid, msg.action, msg.version, nonce);
        case 'nextRound': return this.nextRound(pid, !!msg.newMatch);
        case 'emote': return this.emote(conn, pid, msg.emoteId);
        default: return conn.send({ t: 'error', nonce, error: 'errCannotPlay' });
      }
    } catch (e) {
      this.log(`handler error: ${e instanceof Error ? e.stack : String(e)}`);
      conn.send({ t: 'error', nonce, error: 'errCannotPlay' });
    }
  }

  /** Periodic cleanup of rooms nobody is connected to. */
  sweep(): void {
    const now = this.now();
    for (const [code, room] of this.rooms) {
      if (room.emptySince !== null && now - room.emptySince > this.emptyRoomTtl) this.deleteRoom(code);
    }
  }

  stats(): { rooms: number; connections: number } {
    return { rooms: this.rooms.size, connections: this.conns.size };
  }

  /** For tests: the authoritative (unredacted) lobby. */
  debugRoom(code: string): Lobby | null {
    return this.rooms.get(code)?.lobby ?? null;
  }

  /* ------------------------------------------------------------ identity */
  private hello(conn: Connection, msg: Extract<ClientMsg, { t: 'hello' }>): void {
    const playerId = str(msg.playerId, 64);
    const secret = str(msg.secret, 128);
    const name = str(msg.name, 18) ?? 'Player';
    const avatar = typeof msg.avatar === 'string' ? msg.avatar.slice(0, 300) : '';
    if (!playerId || !secret || !/^[\w-]+$/.test(playerId)) return conn.send({ t: 'error', error: 'errIdentity' });
    const known = this.identities.get(playerId);
    // The secret binds an id to the browser tab that created it, so ids cannot be hijacked.
    if (known && known.secret !== secret) return conn.send({ t: 'error', error: 'errIdentity' });
    const identity: Identity = known ?? { secret, name, avatar, roomCode: null };
    identity.name = name;
    identity.avatar = avatar;
    this.identities.set(playerId, identity);

    const previous = this.online.get(playerId);
    if (previous && previous !== conn.id) {
      const old = this.conns.get(previous);
      if (old) old.playerId = null; // replaced by the new socket (reconnect)
    }
    conn.playerId = playerId;
    this.online.set(playerId, conn.id);
    conn.send({ t: 'welcome', playerId, roomCode: identity.roomCode });

    const room = this.roomOf(playerId);
    if (room) this.setPresence(room, playerId, true, { name, avatar });
  }

  /* ------------------------------------------------------------ rooms */
  private roomOf(playerId: string): Room | null {
    const code = this.identities.get(playerId)?.roomCode;
    return code ? this.rooms.get(code) ?? null : null;
  }

  private uniqueCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < 6; i++) code += ROOM_CODE_ALPHABET[Math.floor(this.rand() * ROOM_CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
  }

  private publicList(): LobbySummary[] {
    return [...this.rooms.values()]
      .filter(r => r.lobby.isPublic && r.lobby.status === 'waiting' && r.emptySince === null)
      .map(r => ({ code: r.lobby.code, name: r.lobby.name, players: r.lobby.players.length, maxPlayers: r.lobby.maxPlayers, config: r.lobby.config }))
      .slice(0, 50);
  }

  private create(conn: Connection, pid: string, msg: Extract<ClientMsg, { t: 'create' }>): void {
    if (this.rooms.size >= this.maxRooms) return conn.send({ t: 'error', nonce: msg.nonce, error: 'errServerFull' });
    this.leave(pid);
    const me = this.identities.get(pid) as Identity;
    const code = this.uniqueCode();
    const lobby: Lobby = {
      code,
      name: str(msg.name, 28) ?? `${me.name}'s Table`,
      hostId: pid,
      maxPlayers: Math.max(2, Math.min(10, Math.floor(Number(msg.maxPlayers) || 4))),
      config: normalizeConfig((msg.config ?? {}) as Partial<GameConfig>),
      isPublic: msg.isPublic !== false,
      status: 'waiting',
      players: [{ id: pid, name: me.name, avatar: me.avatar, isBot: false, ready: true, connected: true }],
      game: null,
      lastEffects: [],
      rev: 1,
      hostSeenAt: this.now()
    };
    this.rooms.set(code, { lobby, botTimer: null, deadlineTimer: null, emptySince: null });
    me.roomCode = code;
    this.log(`room ${code} created by ${pid}`);
    this.broadcast(code); // state first, then the ack (the client navigates on ack)
    conn.send({ t: 'ok', nonce: msg.nonce });
  }

  private join(conn: Connection, pid: string, rawCode: string, nonce?: string): void {
    const code = normalizeRoomCode(String(rawCode ?? ''));
    if (code.length !== 6) return conn.send({ t: 'error', nonce, error: 'errCodeFormat' });
    const room = this.rooms.get(code);
    if (!room) return conn.send({ t: 'error', nonce, error: 'errLobbyNotFound' });
    const me = this.identities.get(pid) as Identity;
    const member = room.lobby.players.some(p => p.id === pid);
    if (!member) {
      if (room.lobby.status !== 'waiting') return conn.send({ t: 'error', nonce, error: 'errLobbyStarted' });
      if (room.lobby.players.length >= room.lobby.maxPlayers) return conn.send({ t: 'error', nonce, error: 'errLobbyFull' });
      if (me.roomCode && me.roomCode !== code) this.leave(pid);
      room.lobby.players.push({ id: pid, name: me.name, avatar: me.avatar, isBot: false, ready: false, connected: true });
      me.roomCode = code;
      this.bump(room);
      this.broadcast(code);
      conn.send({ t: 'ok', nonce });
      return;
    }
    me.roomCode = code;
    this.setPresence(room, pid, true);
    conn.send({ t: 'ok', nonce });
  }

  private leave(pid: string): void {
    const room = this.roomOf(pid);
    const me = this.identities.get(pid);
    if (!room || !me) return;
    me.roomCode = null;
    if (room.lobby.status === 'waiting') this.removeFromWaiting(room, pid);
    else this.setPresence(room, pid, false);
  }

  private removeFromWaiting(room: Room, pid: string): void {
    const l = room.lobby;
    l.players = l.players.filter(p => p.id !== pid);
    if (!l.players.some(p => !p.isBot)) { this.deleteRoom(l.code); return; }
    this.ensureHost(room);
    this.bump(room);
    this.broadcast(l.code);
  }

  /** Marks a human connected/disconnected in lobby and game; a disconnected human is played by bots. */
  private setPresence(room: Room, pid: string, connected: boolean, info?: { name: string; avatar: string }): void {
    const l = room.lobby;
    const p = l.players.find(x => x.id === pid);
    if (p) {
      p.connected = connected;
      if (info) { p.name = info.name; p.avatar = info.avatar; }
    }
    const gp = l.game?.players.find(x => x.id === pid);
    if (l.game && gp && gp.connected !== connected) {
      gp.connected = connected;
      l.game.version += 1;
      l.lastEffects = [];
    }
    this.ensureHost(room);
    room.emptySince = l.players.some(x => !x.isBot && x.connected) ? null : room.emptySince ?? this.now();
    this.bump(room);
    this.broadcast(l.code);
    this.scheduleBots(room);
  }

  /** The host (lobby controls, next round) moves to the next connected human if needed. */
  private ensureHost(room: Room): void {
    const l = room.lobby;
    const host = l.players.find(p => p.id === l.hostId);
    if (host && !host.isBot && host.connected) return;
    const next = l.players.find(p => !p.isBot && p.connected);
    if (next) l.hostId = next.id;
  }

  private deleteRoom(code: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    if (room.botTimer) clearTimeout(room.botTimer);
    if (room.deadlineTimer) clearTimeout(room.deadlineTimer);
    this.rooms.delete(code);
    for (const p of room.lobby.players) {
      const id = this.identities.get(p.id);
      if (id?.roomCode === code) id.roomCode = null;
      this.sendTo(p.id, { t: 'closed', code });
    }
    this.log(`room ${code} deleted`);
  }

  private hostOnly(pid: string, fn: (room: Room) => void): void {
    const room = this.roomOf(pid);
    if (room && room.lobby.hostId === pid) fn(room);
  }

  private mutateWaiting(pid: string, fn: (l: Lobby) => void, roomArg?: Room): void {
    const room = roomArg ?? this.roomOf(pid);
    if (!room || room.lobby.status !== 'waiting') return;
    fn(room.lobby);
    this.bump(room);
    this.broadcast(room.lobby.code);
  }

  private addBot(pid: string): void {
    this.hostOnly(pid, room => this.mutateWaiting(pid, l => {
      if (l.players.length >= l.maxPlayers) return;
      const used = new Set(l.players.map(p => p.name));
      const name = BOT_NAMES.find(n => !used.has(n)) ?? `Bot ${l.players.length}`;
      const n = l.players.filter(p => p.isBot).length + 1;
      const bot: LobbyPlayer = {
        id: `bot_${l.code}_${n}_${Math.floor(this.rand() * 1e6).toString(36)}`,
        name,
        avatar: generateAvatarUrl(`uno_bot_${name}_${l.code}_${n}`),
        isBot: true,
        ready: true,
        connected: true
      };
      l.players.push(bot);
    }, room));
  }

  private start(conn: Connection, pid: string, nonce?: string): void {
    const room = this.roomOf(pid);
    if (!room || room.lobby.hostId !== pid || room.lobby.status !== 'waiting') return conn.send({ t: 'error', nonce, error: 'errCannotPlay' });
    const l = room.lobby;
    if (l.players.length < 2) return conn.send({ t: 'error', nonce, error: 'needTwoPlayers' });
    if (!l.players.every(p => p.isBot || p.ready || p.id === l.hostId)) return conn.send({ t: 'error', nonce, error: 'allMustBeReady' });
    // First match of the room: the players pick the first dealer from face-down cards.
    const { state, effects } = createRound(
      l.players.map(p => ({ id: p.id, name: p.name, avatar: p.avatar, isBot: p.isBot, score: 0 })),
      l.config,
      { rand: this.rand, now: this.now(), startDelayMs: START_DELAY, quizDelayMs: QUIZ_DELAY, pickDealer: this.pickDealer }
    );
    l.status = 'playing';
    this.commit(room, state, effects);
    conn.send({ t: 'ok', nonce });
  }

  private action(conn: Connection, pid: string, action: GameAction, version: number, nonce?: string): void {
    const room = this.roomOf(pid);
    const game = room?.lobby.game;
    if (!room || !game) return conn.send({ t: 'error', nonce, error: 'errCannotPlay' });
    if (!action || typeof action !== 'object' || action.playerId !== pid) return conn.send({ t: 'error', nonce, error: 'errNotTurn' });
    if (action.type === 'TIMEOUT') return conn.send({ t: 'error', nonce, error: 'errCannotPlay' }); // server-only
    const res = applyAction(game, action, { expectedVersion: Number(version), rand: this.rand, now: this.now() });
    if (!res.ok) return conn.send({ t: 'error', nonce, error: res.error });
    this.commit(room, res.state, res.effects);
    conn.send({ t: 'ok', nonce });
  }

  private nextRound(pid: string, newMatch: boolean): void {
    this.hostOnly(pid, room => {
      const g = room.lobby.game;
      if (!g || (g.phase !== 'round_over' && g.phase !== 'match_over')) return;
      const { state, effects } = createNextRound(g, { newMatch: newMatch || g.phase === 'match_over', rand: this.rand, now: this.now(), startDelayMs: START_DELAY, quizDelayMs: QUIZ_DELAY });
      this.commit(room, state, effects);
    });
  }

  private emote(conn: Connection, pid: string, emoteId: string): void {
    const room = this.roomOf(pid);
    if (!room || !(EMOTE_LIST as readonly string[]).includes(emoteId)) return;
    const now = this.now();
    if (now - conn.lastEmoteAt < 450) return; // server-side rate limit
    conn.lastEmoteAt = now;
    const name = room.lobby.players.find(p => p.id === pid)?.name ?? '';
    this.emoteToRoom(room, pid, name, emoteId, pid);
  }

  private emoteToRoom(room: Room, playerId: string, playerName: string, emoteId: string, exceptId?: string): void {
    const payload = {
      eventId: `em_${playerId}_${this.now()}_${Math.floor(this.rand() * 1e6).toString(36)}`,
      roomCode: room.lobby.code,
      playerId,
      playerName,
      emoteId,
      createdAt: this.now()
    };
    for (const p of room.lobby.players) if (p.id !== exceptId) this.sendTo(p.id, { t: 'emote', payload });
  }

  /* ------------------------------------------------------------ game */
  private commit(room: Room, state: GameState, effects: GameEffect[]): void {
    room.lobby.game = state;
    room.lobby.lastEffects = effects;
    this.bump(room);
    this.broadcast(room.lobby.code);
    this.maybeBotReact(room, effects);
    this.scheduleBots(room);
  }

  /** Bot emote reactions (same pools and odds as the client-side original). */
  private maybeBotReact(room: Room, effects: Lobby['lastEffects']): void {
    const g = room.lobby.game;
    if (!g) return;
    const pools: Record<string, string[]> = {
      penalty: ['angry', 'crying', 'facepalm', 'surprised'],
      win: ['gg', 'happy', 'clapping', 'love']
    };
    for (const e of effects) {
      let bot: { id: string; name: string } | undefined;
      let pool: string[] | undefined;
      if (e.kind === 'penalty') { bot = g.players.find(p => p.id === e.targetId && p.isBot); pool = pools.penalty; }
      if (e.kind === 'roundWon') { bot = g.players.find(p => p.isBot); pool = pools.win; }
      if (bot && pool && this.rand() < 0.4) {
        const pick = pool[Math.floor(this.rand() * pool.length)];
        const b = bot;
        setTimeout(() => { if (this.rooms.get(room.lobby.code) === room) this.emoteToRoom(room, b.id, b.name, pick); }, 500);
      }
    }
  }

  private scheduleBots(room: Room): void {
    if (room.botTimer) { clearTimeout(room.botTimer); room.botTimer = null; }
    if (room.deadlineTimer) { clearTimeout(room.deadlineTimer); room.deadlineTimer = null; }
    const g = room.lobby.game;
    if (!g || room.emptySince !== null) return; // nobody watching: pause
    const actor = actingPlayerId(g);
    if (!actor) return;
    const version = g.version;
    // Quiz and turn timers: the server decides when time is up.
    const deadline = currentDeadline(g);
    if (deadline !== null) {
      room.deadlineTimer = setTimeout(() => {
        room.deadlineTimer = null;
        const cur = room.lobby.game;
        if (!cur || cur.version !== version || this.rooms.get(room.lobby.code) !== room) return;
        const res = applyAction(cur, { type: 'TIMEOUT', playerId: actor }, { expectedVersion: version, rand: this.rand, now: this.now() });
        if (res.ok) this.commit(room, res.state, res.effects);
      }, Math.max(0, deadline - this.now()) + 60);
    }
    const bot = nextBotActor(g, id => { const p = g.players.find(x => x.id === id); return !!p && (p.isBot || !p.connected); });
    if (!bot) return;
    // Bots wait for the deal animation (quiz) and are paced so humans can follow the table.
    const extra = g.quiz
      ? Math.max(0, g.quiz.deadline - this.now() - this.quizWindow(g))
      : Math.max(0, (g.playStartsAt ?? 0) - this.now());
    const think = this.botDelay
      ? this.botDelay[0] + this.rand() * (this.botDelay[1] - this.botDelay[0])
      : botThinkMs(g, bot, this.rand);
    room.botTimer = setTimeout(() => this.runBot(room, bot, version), think + extra);
  }

  /** Length of one quiz question window for this mode (used to time bot answers). */
  private quizWindow(g: GameState): number {
    return ({ normal: 10_000, extreme: 8_000, superExtreme: 6_000 } as const)[g.config.intensity] ?? 10_000;
  }

  private runBot(room: Room, actor: string, version: number): void {
    room.botTimer = null;
    if (this.rooms.get(room.lobby.code) !== room) return;
    let g = room.lobby.game;
    if (!g || g.version !== version) { this.scheduleBots(room); return; }
    const d = decideBotMove(g, actor, this.rand);
    if (!d) return;
    if (d.callUnoFirst) {
      const u = applyAction(g, { type: 'CALL_UNO', playerId: actor }, { expectedVersion: g.version, rand: this.rand, now: this.now() });
      if (u.ok) { room.lobby.game = u.state; room.lobby.lastEffects = u.effects; this.bump(room); this.broadcast(room.lobby.code); g = u.state; }
    }
    const res = applyAction(g, d.action, { expectedVersion: g.version, rand: this.rand, now: this.now() });
    if (res.ok) this.commit(room, res.state, res.effects);
    else { this.log(`bot move rejected: ${res.error}`); this.scheduleBots(room); }
  }

  /* ------------------------------------------------------------ output */
  private bump(room: Room): void {
    room.lobby.rev += 1;
    room.lobby.hostSeenAt = this.now();
  }

  private sendTo(playerId: string, msg: ServerMsg): void {
    const connId = this.online.get(playerId);
    const conn = connId ? this.conns.get(connId) : undefined;
    if (conn && conn.playerId === playerId) conn.send(msg);
  }

  private broadcast(code: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    for (const p of room.lobby.players) {
      if (!p.isBot) this.sendTo(p.id, { t: 'lobby', lobby: redactLobby(room.lobby, p.id, this.now()) });
    }
  }
}
