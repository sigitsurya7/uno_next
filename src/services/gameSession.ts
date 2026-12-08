'use client';

import {
  actingPlayerId, applyAction, botThinkMs, createNextRound, createRound, currentDeadline, decideBotMove, nextBotActor,
  type Card, type EngineResult, type GameAction, type GameConfig, type GameEffect, type GameState, type PlayerSeed
} from '@/engine';
import { profileStore } from '@/store/appStores';
import { gameStore, visualStore } from '@/store/gameStores';
import { generateAvatarUrl } from '@/utils/ids';
import { audio } from './audio';
import * as fx from './animation';
import { clearEmotes, triggerBotEmote } from './emotes';
import { recordCardPlayed, recordRoundEnd } from './stats';
import { showToast } from './toast';
import { multiplayer } from './multiplayer';
import { BOT_NAMES } from '@/constants/bots';
import type { Lobby, RejectError } from './multiplayer/protocol';
import type { TranslationKey } from '@/localization/en';
import { t, translate } from '@/localization';
import { langStore } from '@/store/appStores';

/**
 * Game session orchestration (replaces the original GameController).
 *
 * - The engine decides; this module only sequences animation -> commit -> effects.
 * - Fix D3: every commit is checked against the version the move was computed on
 *   (`expectedVersion`), and local input is locked while a move animates.
 * - Authority: bot matches run locally; in a lobby the host tab is authoritative
 *   and clients send intents; online, the server is authoritative.
 */

const me = () => profileStore.getState().id;
const current = () => gameStore.getState().state;
const isOnline = () => gameStore.getState().mode === 'online';
export const isAuthority = () => !isOnline() || multiplayer.isAuthority();
/** Who may deal the next round / start a new match: bots mode, or the lobby host. */
export const canControlRounds = () => !isOnline() || multiplayer.isHost();
/** A round is "dealt" twice in its life only in the first round: picking the dealer, then the real deal. */
const dealKeyOf = (s: GameState) => `${s.matchId}:${s.roundNumber}:${s.dealerPick ? 'pick' : 'deal'}`;

let botTimer: ReturnType<typeof setTimeout> | null = null;
let deadlineTimer: ReturnType<typeof setTimeout> | null = null;

/** Time before turn timers start: the deal animation. */
export function startDelayFor(): number {
  return fx.fxEnabled() ? 4200 : 800;
}

/** The quiz appears as soon as the deal starts and runs during it. */
export function quizDelayFor(): number {
  return fx.fxEnabled() ? 300 : 0;
}
let dealSession = 0;
let lastDealKey: string | null = null;
/** Client side: card ids we already flew locally (skip the remote flight for them). */
const flownLocally = new Set<string>();
let remoteQueue: Promise<void> = Promise.resolve();

/* ------------------------------------------------------------------ */
/* Lifecycle                                                           */
/* ------------------------------------------------------------------ */

export function startBotMatch(cfg: Partial<GameConfig> & { totalPlayers: number }): void {
  resetSession();
  const profile = profileStore.getState();
  const total = Math.max(2, Math.min(10, Number(cfg.totalPlayers) || 4));
  const seeds: PlayerSeed[] = [{ id: profile.id, name: profile.name, avatar: profile.avatar, isBot: false }];
  for (let i = 0; i < total - 1; i++) {
    const name = BOT_NAMES[i % BOT_NAMES.length];
    seeds.push({ id: `bot_${i + 1}`, name, avatar: generateAvatarUrl(`uno_bot_${name}_${i}`), isBot: true });
  }
  // First round of a session: the players pick the first dealer from face-down cards.
  const { state, effects } = createRound(seeds, cfg, { now: Date.now(), startDelayMs: startDelayFor(), quizDelayMs: quizDelayFor(), pickDealer: true });
  gameStore.replace({ state, mode: 'bots', lobbyCode: null });
  void beginDeal(state, effects);
}

/** Lobby: the host dealt a match (or this tab joined/reconnected into one). */
export function enterOnlineMatch(lobby: Lobby): void {
  if (!lobby.game) return;
  const st = gameStore.getState();
  if (st.mode === 'online' && st.lobbyCode === lobby.code && st.state) return;
  resetSession();
  gameStore.replace({ state: lobby.game, mode: 'online', lobbyCode: lobby.code });
  void beginDeal(lobby.game, lobby.lastEffects);
}

function resetSession(): void {
  clearBotTimer();
  dealSession++;
  lastDealKey = null;
  flownLocally.clear();
  remoteQueue = Promise.resolve();
  fx.cancelAll();
  clearEmotes();
  visualStore.replace({ dealing: null, visibleCounts: {}, discardRevealed: true, busy: false, flyingCardIds: [], selection: [], shake: null, revealing: false, landed: [], stackShow: null });
}

export async function leaveMatch(): Promise<void> {
  resetSession();
  if (isOnline()) await multiplayer.leave();
  gameStore.replace({ state: null, mode: null, lobbyCode: null });
}

/* ------------------------------------------------------------------ */
/* Dealing                                                             */
/* ------------------------------------------------------------------ */

async function beginDeal(state: GameState, initialEffects: GameEffect[]): Promise<void> {
  const key = dealKeyOf(state);
  lastDealKey = key;
  const session = ++dealSession;
  clearBotTimer();

  // First round: nothing is dealt until the players have picked the dealer.
  if (state.dealerPick) {
    dealSession++;
    visualStore.setState({ dealing: null, visibleCounts: {}, discardRevealed: true, revealing: false });
    scheduleBots();
    return;
  }

  if (!fx.fxEnabled()) {
    finishDeal(session, initialEffects);
    return;
  }

  const counts: Record<string, number> = {};
  state.players.forEach(p => { counts[p.id] = 0; });
  visualStore.setState({ dealing: key, visibleCounts: counts, discardRevealed: false, revealing: false });
  await fx.wait(180); // let seats mount and settle
  if (session !== dealSession) return;

  const local = me();
  const mult = fx.speedMultiplier();
  const stagger = Math.max(26, Math.round((state.players.length > 5 ? 36 : 55) * mult));
  const flight = Math.max(120, Math.round(230 * mult));
  // The dealer shuffles and deals from their own seat.
  const dealer = state.players[state.dealerIndex];
  const from = dealer ? fx.anchorRect(dealer.id, local) : fx.pileRect('draw');

  for (let round = 0; round < 7; round++) {
    for (const p of state.players) {
      if (session !== dealSession) return;
      audio.play('deal');
      const card = p.id === local ? p.hand[round] ?? null : null;
      void fx.flyCard({ from, to: fx.anchorRect(p.id, local), card, duration: flight, rotation: (Math.random() - 0.5) * 18 })
        .then(() => {
          if (session !== dealSession) return;
          visualStore.setState(v => ({ visibleCounts: { ...v.visibleCounts, [p.id]: Math.min(7, (v.visibleCounts[p.id] ?? 0) + 1) } }));
        });
      await fx.wait(stagger);
    }
  }
  await fx.wait(flight + 40);
  if (session !== dealSession) return;

  const top = state.discardPile[state.discardPile.length - 1];
  if (top) {
    audio.play('play');
    await fx.flyCard({ from: fx.pileRect('draw'), to: fx.pileRect('discard'), card: top, duration: 280, rotation: -6 });
  }
  if (session !== dealSession) return;
  finishDeal(session, initialEffects);
}

function finishDeal(session: number, initialEffects: GameEffect[]): void {
  if (session !== dealSession) return;
  dealSession++;
  visualStore.setState({ dealing: null, visibleCounts: {}, discardRevealed: true, revealing: false });
  const st = current();
  if (st && initialEffects.length) void runEffects(st, initialEffects);
  scheduleBots();
}

/** "Skip Deal" button. */
export function skipDeal(): void {
  const st = current();
  if (!visualStore.getState().dealing || !st) return;
  fx.cancelAll();
  const initial = isOnline() ? multiplayer.lobby?.lastEffects ?? [] : [];
  finishDeal(dealSession, initial.filter(e => e.kind === 'penalty' || e.kind === 'skip' || e.kind === 'reverse'));
}

/* ------------------------------------------------------------------ */
/* Commit + effects                                                    */
/* ------------------------------------------------------------------ */

/** Authority-side commit of an engine result. */
function commit(res: Extract<EngineResult, { ok: true }>): void {
  const before = current();
  gameStore.setState({ state: res.state });
  visualStore.setState({ landed: [] });
  if (isOnline()) multiplayer.publishGame(res.state, res.effects);
  // The dealer was just picked: now the cards are really dealt.
  if (before && dealKeyOf(before) !== dealKeyOf(res.state)) {
    void beginDeal(res.state, res.effects.filter(e => e.kind !== 'dealt'));
    return;
  }
  void runEffects(res.state, res.effects);
  scheduleBots();
}

async function runEffects(state: GameState, effects: GameEffect[]): Promise<void> {
  const local = me();
  const byId = (id: string) => state.players.find(p => p.id === id);
  const tasks: Promise<void>[] = [];

  for (const e of effects) {
    switch (e.kind) {
      case 'play':
        audio.play(e.card.color === 'wild' || e.card.type !== 'number' ? 'action' : 'play');
        if (e.actorId === local) recordCardPlayed(e.card);
        else if (e.card.type === 'wild4' || e.card.type === 'draw2' || e.card.type === 'skip') {
          const bot = byId(e.actorId);
          if (bot && isAuthority()) triggerBotEmote(bot, 'bigplay');
        }
        break;
      case 'draw':
        audio.play('draw');
        break;
      case 'penalty': {
        audio.play('penalty');
        tasks.push(fx.flyPenalty(e.targetId, local, e.count));
        fx.badge(`+${e.count}`, fx.anchorRect(e.targetId, local), 'red');
        const victim = byId(e.targetId);
        if (victim && isAuthority()) triggerBotEmote(victim, 'penalty');
        break;
      }
      case 'skip':
        fx.badge(t('card_skip'), fx.anchorRect(e.targetId, local), 'amber');
        break;
      case 'reverse':
        audio.play('action');
        fx.badge(t('card_reverse'), fx.pileRect('discard'), 'sky');
        break;
      case 'color':
        audio.play('play');
        break;
      case 'swap': {
        audio.play('action');
        tasks.push(fx.flySwap(e.actorId, e.targetId, local));
        const target = byId(e.targetId);
        if (target && isAuthority()) triggerBotEmote(target, 'swap');
        break;
      }
      case 'shuffle':
        audio.play('action');
        tasks.push(fx.flyShuffle(state.players.map(p => p.id), local));
        break;
      case 'recycled':
        showToast(t('evRecycled'), 'info');
        break;
      case 'uno': {
        audio.play('uno');
        const actor = byId(e.actorId);
        if (actor) fx.unoBlast(actor.name);
        const reactor = state.players.find(p => p.isBot && p.id !== e.actorId);
        if (reactor && isAuthority()) triggerBotEmote(reactor, 'uno');
        break;
      }
      case 'catch':
        audio.play('penalty');
        break;
      case 'stack':
        audio.play('action');
        fx.badge(`+${e.total}`, fx.anchorRect(e.targetId, local), 'red');
        break;
      case 'quiz':
        audio.play(e.correct ? 'uno' : e.finished ? 'penalty' : 'error');
        if (e.finished && e.delta) fx.badge(`${e.delta > 0 ? '+' : ''}${e.delta}`, fx.anchorRect(e.dealerId, local), e.delta > 0 ? 'sky' : 'red');
        break;
      case 'event':
        audio.play('action');
        fx.eventBanner(t(`event_${e.event}` as TranslationKey), t(`eventDesc_${e.event}` as TranslationKey));
        break;
      case 'eliminated': {
        audio.play('defeat');
        const p = byId(e.playerId);
        if (p) showToast(t('evEliminated', { actor: p.name }), 'warn');
        break;
      }
      case 'pick':
        audio.play('deal');
        break;
      case 'dealerReveal':
        audio.play(e.tie ? 'error' : 'uno');
        break;
      case 'challenge':
        audio.play(e.result.penalizedId === local ? 'penalty' : 'action');
        break;
      case 'eventEnded':
        showToast(t('eventEnded', { name: t(`event_${e.event}` as TranslationKey) }), 'info');
        break;
      case 'timeout':
        audio.play('error');
        fx.badge(t('quizTimeUp'), fx.anchorRect(e.playerId, local), 'amber');
        break;
      case 'roundWon': {
        const won = e.winnerId === local;
        if (won) { audio.play('victory'); fx.confetti(); }
        else audio.play('defeat');
        if (isAuthority()) state.players.filter(p => p.isBot).slice(0, 2).forEach(b => triggerBotEmote(b, 'win'));
        const meP = byId(local);
        if (meP) {
          recordRoundEnd({
            matchId: state.matchId,
            roundNumber: state.roundNumber,
            won,
            points: e.points,
            matchOver: e.matchWon,
            matchWon: e.matchWon && won,
            opponents: state.players.length - 1,
            mode: isOnline() ? 'online' : 'bots'
          });
        }
        break;
      }
    }
  }
  await Promise.all(tasks);
}

/* ------------------------------------------------------------------ */
/* Remote (client) updates                                             */
/* ------------------------------------------------------------------ */

/** Called for every lobby snapshot that carries a game (host and clients). */
export function onLobbyGame(lobby: Lobby): void {
  const incoming = lobby.game;
  if (!incoming) return;
  const st = gameStore.getState();
  if (st.mode !== 'online' || st.lobbyCode !== lobby.code || !st.state) {
    enterOnlineMatch(lobby);
    return;
  }
  remoteQueue = remoteQueue.then(() => applyRemote(incoming, lobby.lastEffects)).catch(() => undefined);
}

async function applyRemote(incoming: GameState, effects: GameEffect[]): Promise<void> {
  const cur = current();
  if (!cur) return;
  if (dealKeyOf(incoming) !== dealKeyOf(cur) && dealKeyOf(incoming) !== lastDealKey) {
    // New round dealt by the host.
    gameStore.setState({ state: incoming });
    await beginDeal(incoming, effects);
    return;
  }
  if (incoming.version <= cur.version) return;

  // Animate other players' plays from their seat before the card lands.
  const local = me();
  const byActor = new Map<string, Card[]>();
  for (const e of effects) {
    if (e.kind !== 'play') continue;
    if (flownLocally.delete(e.card.id)) continue;
    if (e.actorId === local) continue;
    byActor.set(e.actorId, [...(byActor.get(e.actorId) ?? []), e.card]);
  }
  for (const [actorId, cards] of byActor) await flyPlays(actorId, cards, () => fx.anchorRect(actorId, local));
  gameStore.setState({ state: incoming });
  visualStore.setState({ landed: [] });
  void runEffects(incoming, effects);
  scheduleBots();
}

export function onBecameHost(): void {
  const l = multiplayer.lobby;
  if (l) showToast(translate(langStore.getState().lang, 'hostLeftToast', { name: profileStore.getState().name }), 'info');
  scheduleBots();
}

/** Host: validate an action that a client tab sent. */
export function applyClientAction(fromId: string, action: GameAction, version: number): EngineResult {
  const st = current();
  if (!st) return { ok: false, error: 'errCannotPlay' };
  if (action.playerId !== fromId) return { ok: false, error: 'errNotTurn' };
  const res = applyAction(st, action, { expectedVersion: version });
  if (res.ok) commit(res);
  return res;
}

/* ------------------------------------------------------------------ */
/* Bots (and disconnected humans, played by the host)                  */
/* ------------------------------------------------------------------ */

function clearBotTimer(): void {
  if (botTimer) clearTimeout(botTimer);
  botTimer = null;
  if (deadlineTimer) clearTimeout(deadlineTimer);
  deadlineTimer = null;
}

/** Authority: fire a TIMEOUT when the quiz or turn deadline passes. */
function scheduleDeadline(st: GameState): void {
  const deadline = currentDeadline(st);
  const actor = actingPlayerId(st);
  if (deadline === null || !actor) return;
  const version = st.version;
  deadlineTimer = setTimeout(() => {
    deadlineTimer = null;
    const cur = current();
    if (!cur || cur.version !== version || !isAuthority()) return;
    const res = applyAction(cur, { type: 'TIMEOUT', playerId: actor }, { expectedVersion: version });
    if (res.ok) commit(res);
  }, Math.max(0, deadline - Date.now()) + 60);
}

function isBotControlled(state: GameState, id: string): boolean {
  const p = state.players.find(x => x.id === id);
  return !!p && (p.isBot || (isOnline() && !p.connected && id !== me()));
}

export function scheduleBots(): void {
  clearBotTimer();
  const st = current();
  if (!st || !isAuthority()) return;
  scheduleDeadline(st);
  if (visualStore.getState().dealing) return;
  const actor = nextBotActor(st, id => isBotControlled(st, id));
  if (!actor) return;
  const version = st.version;
  // Paced so a human can follow every move (1.5-3 s a turn, longer after a challenge).
  botTimer = setTimeout(() => void runBotTurn(actor, version), botThinkMs(st, actor));
}

/**
 * Plays cards onto the discard pile one after another: each card lands and stays
 * visible before the next one flies, so a stack like 8 Green then 8 Blue reads
 * clearly. Stacks also get a caption naming the cards in order.
 */
async function flyPlays(actorId: string, cards: Card[], from: (i: number) => fx.Rect): Promise<void> {
  if (!cards.length) return;
  const many = cards.length > 1;
  if (many) visualStore.setState(v => ({ stackShow: { actorId, cards, n: (v.stackShow?.n ?? 0) + 1 } }));
  for (let i = 0; i < cards.length; i++) {
    await fx.flyCard({ from: from(i), to: fx.pileRect('discard'), card: cards[i], duration: many ? 360 : 250, rotation: (Math.random() - 0.5) * 10 });
    visualStore.setState(v => ({ landed: [...v.landed, cards[i]] }));
    if (many && i < cards.length - 1) await fx.wait(Math.round(260 * Math.max(0.3, fx.speedMultiplier())));
  }
}

async function runBotTurn(botId: string, version: number): Promise<void> {
  botTimer = null;
  let st = current();
  if (!st || st.version !== version || visualStore.getState().dealing || !isAuthority()) { scheduleBots(); return; }
  const decision = decideBotMove(st, botId);
  if (!decision) return;
  const local = me();
  const bot = st.players.find(p => p.id === botId);

  if (decision.action.type === 'DRAW_CARD') {
    await fx.flyCard({ from: fx.pileRect('draw'), to: fx.anchorRect(botId, local), duration: 240 });
  }
  if (decision.action.type === 'PLAY_CARD' || decision.action.type === 'PLAY_CARDS') {
    const ids = decision.action.type === 'PLAY_CARD' ? [decision.action.cardId] : decision.action.cardIds;
    const cards = ids.map(id => bot?.hand.find(c => c.id === id)).filter((c): c is Card => !!c);
    await flyPlays(botId, cards, () => fx.anchorRect(botId, local));
  }
  st = current();
  if (!st || st.version !== version) { visualStore.setState({ landed: [] }); scheduleBots(); return; } // something changed during the flight

  if (decision.callUnoFirst) {
    const u = applyAction(st, { type: 'CALL_UNO', playerId: botId }, { expectedVersion: st.version });
    if (u.ok) { commit(u); st = u.state; }
  }
  const res = applyAction(st, decision.action, { expectedVersion: st.version });
  if (res.ok) commit(res);
  else scheduleBots();
}

/* ------------------------------------------------------------------ */
/* Local human actions                                                 */
/* ------------------------------------------------------------------ */

function feedback(error: RejectError): void {
  audio.play('error');
  showToast(t(error as TranslationKey), 'warn');
}

/**
 * One path for every local action: validate on the current state, lock input,
 * animate, then commit against the same version (host / bots) or send to the host.
 */
type Flight = { card: Card; el: Element | null };

async function perform(action: GameAction, opts: { flights?: Flight[]; drawFlight?: boolean } = {}): Promise<boolean> {
  const st = current();
  const vis = visualStore.getState();
  // The dealer answers the quiz while the cards are still being dealt.
  if (!st || vis.busy || (vis.dealing && action.type !== 'QUIZ_ANSWER')) return false;
  const flights = opts.flights ?? [];

  const preview = applyAction(st, action);
  if (!preview.ok) {
    if (flights[0]) visualStore.setState(v => ({ shake: { cardId: flights[0].card.id, n: (v.shake?.n ?? 0) + 1 } }));
    feedback(preview.error);
    return false;
  }

  // Measure start positions before the cards are hidden from the hand.
  const starts = flights.map(f => fx.rectOf(f.el) ?? fx.anchorRect(me(), me()));
  visualStore.setState({ busy: true, flyingCardIds: flights.map(f => f.card.id) });
  try {
    if (flights.length) {
      await flyPlays(me(), flights.map(f => f.card), i => starts[i]);
    } else if (opts.drawFlight) {
      await fx.flyCard({ from: fx.pileRect('draw'), to: fx.anchorRect(me(), me()), duration: 260 });
    }

    if (isAuthority()) {
      const now = current();
      if (!now) return false;
      const res = applyAction(now, action, { expectedVersion: st.version });
      if (!res.ok) { feedback(res.error); return false; }
      commit(res);
      return true;
    }

    flights.forEach(f => flownLocally.add(f.card.id));
    const res = await multiplayer.sendAction(action, st.version);
    if (!res.ok) {
      flights.forEach(f => flownLocally.delete(f.card.id));
      feedback(res.error);
      return false;
    }
    await remoteQueue;
    return true;
  } finally {
    // Committed (the pile now holds the cards) or rejected: either way nothing is left mid-air.
    visualStore.setState({ busy: false, flyingCardIds: [], landed: [] });
  }
}

export const actions = {
  playCard(card: Card, fromEl: Element | null) {
    return perform({ type: 'PLAY_CARD', playerId: me(), cardId: card.id }, { flights: [{ card, el: fromEl }] });
  },
  /** Stacking house rule: several cards in the chosen order (the last one ends on top). */
  playCards(flights: Flight[]) {
    if (flights.length === 1) return actions.playCard(flights[0].card, flights[0].el);
    return perform({ type: 'PLAY_CARDS', playerId: me(), cardIds: flights.map(f => f.card.id) }, { flights });
  },
  acceptPenalty() {
    return perform({ type: 'ACCEPT_PENALTY', playerId: me() });
  },
  answerQuiz(choice: number) {
    return perform({ type: 'QUIZ_ANSWER', playerId: me(), choice });
  },
  pickDealerCard(slot: number) {
    return perform({ type: 'PICK_DEALER_CARD', playerId: me(), slot });
  },
  draw() {
    return perform({ type: 'DRAW_CARD', playerId: me() }, { drawFlight: true });
  },
  keepDrawn() {
    return perform({ type: 'KEEP_DRAWN', playerId: me() });
  },
  chooseColor(color: 'red' | 'blue' | 'green' | 'yellow') {
    return perform({ type: 'CHOOSE_COLOR', playerId: me(), color });
  },
  chooseSwapTarget(targetId: string) {
    return perform({ type: 'CHOOSE_SWAP_TARGET', playerId: me(), targetId });
  },
  resolveChallenge(challenge: boolean) {
    return perform({ type: 'RESOLVE_CHALLENGE', playerId: me(), challenge });
  },
  callUno() {
    return perform({ type: 'CALL_UNO', playerId: me() });
  },
  catchUno(targetId: string) {
    return perform({ type: 'CATCH_UNO', playerId: me(), targetId });
  },
  /** Deal the next round or start a new match (bots / local host locally; online via the server). */
  nextRound(newMatch: boolean) {
    const st = current();
    if (!st || (st.phase !== 'round_over' && st.phase !== 'match_over')) return;
    if (!isAuthority()) {
      if (canControlRounds()) multiplayer.requestNextRound(newMatch || st.phase === 'match_over');
      return;
    }
    const { state, effects } = createNextRound(st, { newMatch, now: Date.now(), startDelayMs: startDelayFor(), quizDelayMs: quizDelayFor() });
    gameStore.setState({ state });
    if (isOnline()) multiplayer.publishGame(state, effects);
    void beginDeal(state, effects);
  }
};

/* ------------------------------------------------------------------ */
/* Wiring                                                              */
/* ------------------------------------------------------------------ */
let wired = false;
export function wireSession(onLobbyClosed: () => void): void {
  if (wired) return;
  wired = true;
  multiplayer.setHooks({
    applyClientAction,
    onLobbyGame,
    onBecameHost,
    onLobbyClosed: () => {
      if (isOnline()) {
        resetSession();
        gameStore.replace({ state: null, mode: null, lobbyCode: null });
      }
      showToast(t('lobbyClosedToast'), 'warn');
      onLobbyClosed();
    }
  });
}
