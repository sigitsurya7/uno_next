'use client';

import { emoteSVG, isEmoteId, type EmoteId } from '@/components/emotes/emoteArt';
import { settingsStore, profileStore } from '@/store/appStores';
import { gameStore } from '@/store/gameStores';
import { createStore } from '@/store/createStore';
import { audio } from './audio';
import { t } from '@/localization';

/**
 * Emote system (ported): 12 emotes, one bubble per player anchored to its seat,
 * de-duplicated event ids, 4 s staleness drop, local cooldown, bot reactions,
 * recent feed. Bubbles are imperative DOM in an overlay React never re-renders.
 * Fix D16: bubbles re-anchor on resize.
 */
export interface EmotePayload {
  eventId: string;
  roomCode: string;
  playerId: string;
  playerName: string;
  emoteId: EmoteId;
  createdAt: number;
}

export interface FeedItem { key: string; playerName: string; emoteId: EmoteId }
export const emoteFeedStore = createStore<{ items: FeedItem[]; lastSendAt: number }>({ items: [], lastSendAt: 0 });

let layer: HTMLElement | null = null;
const bubbles = new Map<string, { el: HTMLElement; timer: ReturnType<typeof setTimeout> }>();
const seen = new Set<string>();
const botCooldowns = new Map<string, number>();
let broadcaster: ((p: EmotePayload) => void) | null = null;

export function registerEmoteLayer(el: HTMLElement | null): void {
  layer = el;
  if (!el) clearEmotes();
}

export function setEmoteBroadcaster(fn: ((p: EmotePayload) => void) | null): void {
  broadcaster = fn;
}

export function cooldownMs(): number {
  return Math.max(500, Number(settingsStore.getState().emoteCooldown ?? 2000));
}

export function remainingCooldownMs(): number {
  return Math.max(0, cooldownMs() - (Date.now() - emoteFeedStore.getState().lastSendAt));
}

function currentRoom(): string {
  return gameStore.getState().lobbyCode ?? 'local';
}

export function computeEmotePosition(
  playerId: string,
  localId: string,
  vw = typeof window !== 'undefined' ? window.innerWidth : 1280,
  vh = typeof window !== 'undefined' ? window.innerHeight : 800
): { x: number; y: number } {
  let cx = vw / 2;
  let cy = vh - 175;
  if (typeof document !== 'undefined') {
    if (playerId === localId) {
      const r = document.getElementById('local-avatar-anchor')?.getBoundingClientRect();
      if (r) { cx = r.left + r.width / 2; cy = r.top - 52; }
    } else {
      const seat = document.querySelector<HTMLElement>(`[data-seat-id="${CSS.escape(playerId)}"]`);
      if (seat) {
        const r = seat.getBoundingClientRect();
        const side = seat.dataset.side;
        if (side === 'left') { cx = r.right + 44; cy = r.top + r.height * 0.35; }
        else if (side === 'right') { cx = r.left - 44; cy = r.top + r.height * 0.35; }
        else { cx = r.left + r.width / 2; cy = r.bottom + 42; }
      }
    }
  }
  cx = Math.max(52, Math.min(vw - 52, cx));
  cy = Math.max(70, Math.min(vh - 135, cy));
  return { x: Math.round(cx), y: Math.round(cy) };
}

export function sendLocalEmote(emoteId: EmoteId): boolean {
  const rem = remainingCooldownMs();
  if (rem > 0) return false;
  const me = profileStore.getState();
  emoteFeedStore.setState({ lastSendAt: Date.now() });
  const payload: EmotePayload = {
    eventId: `em_${me.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    roomCode: currentRoom(),
    playerId: me.id,
    playerName: me.name,
    emoteId,
    createdAt: Date.now()
  };
  receiveEmote(payload);
  broadcaster?.(payload);
  return true;
}

export function receiveEmote(payload: EmotePayload): boolean {
  if (!payload || !payload.eventId || !isEmoteId(payload.emoteId)) return false;
  if (seen.has(payload.eventId)) return false;
  if (payload.createdAt && Date.now() - payload.createdAt > 4000) return false;
  seen.add(payload.eventId);
  if (seen.size > 120) seen.delete(seen.values().next().value as string);

  const st = gameStore.getState().state;
  if (!st || !st.players.some(p => p.id === payload.playerId)) return false;
  if (payload.roomCode !== currentRoom()) return false;
  if (!settingsStore.getState().showEmotes) return true;

  audio.play('emote');
  renderBubble(payload);
  if (settingsStore.getState().showEmoteFeed) {
    const items = [...emoteFeedStore.getState().items, { key: payload.eventId, playerName: payload.playerName, emoteId: payload.emoteId }].slice(-3);
    emoteFeedStore.setState({ items });
    setTimeout(() => {
      emoteFeedStore.setState(s => ({ items: s.items.filter(i => i.key !== payload.eventId) }));
    }, 3200);
  }
  return true;
}

function placeBubble(el: HTMLElement, playerId: string): void {
  const pos = computeEmotePosition(playerId, profileStore.getState().id);
  el.style.left = `${pos.x}px`;
  el.style.top = `${pos.y}px`;
}

function renderBubble(payload: EmotePayload): void {
  if (!layer) return;
  const existing = bubbles.get(payload.playerId);
  if (existing) { clearTimeout(existing.timer); existing.el.remove(); bubbles.delete(payload.playerId); }

  const el = document.createElement('div');
  el.className = 'emote-bubble';
  el.dataset.emotePlayer = payload.playerId;
  placeBubble(el, payload.playerId);
  const shell = document.createElement('div');
  shell.className = 'emote-card-shell';
  const art = document.createElement('div');
  art.className = `anim-emote-${payload.emoteId}`;
  art.innerHTML = emoteSVG(payload.emoteId, 46); // trusted, built from a whitelisted id
  const label = document.createElement('span');
  label.style.cssText = 'font-size:10px;font-weight:700;color:#fef08a;line-height:1;margin-top:2px';
  label.textContent = t(`emote_${payload.emoteId}`);
  shell.append(art, label);
  el.appendChild(shell);
  layer.appendChild(el);
  requestAnimationFrame(() => el.classList.add('emote-visible'));

  const timer = setTimeout(() => {
    el.classList.remove('emote-visible');
    el.classList.add('emote-exit');
    setTimeout(() => {
      el.remove();
      if (bubbles.get(payload.playerId)?.el === el) bubbles.delete(payload.playerId);
    }, 260);
  }, 2600);
  bubbles.set(payload.playerId, { el, timer });
}

export function repositionEmotes(): void {
  bubbles.forEach(({ el }, playerId) => placeBubble(el, playerId));
}

export type BotEmoteContext = 'penalty' | 'swap' | 'uno' | 'win' | 'bigplay';
const POOLS: Record<BotEmoteContext, EmoteId[]> = {
  penalty: ['angry', 'crying', 'facepalm', 'surprised'],
  swap: ['surprised', 'laughing', 'angry'],
  uno: ['clapping', 'surprised', 'cool'],
  win: ['gg', 'happy', 'clapping', 'love'],
  bigplay: ['cool', 'laughing', 'happy']
};

/** Bot reactions: 55% chance, 4.5 s cooldown per bot (original values). Broadcast so every tab sees them. */
export function triggerBotEmote(bot: { id: string; name: string; isBot: boolean }, context: BotEmoteContext): void {
  if (!bot.isBot || !settingsStore.getState().showEmotes) return;
  const now = Date.now();
  if (now - (botCooldowns.get(bot.id) ?? 0) < 4500) return;
  if (Math.random() > 0.55) return;
  botCooldowns.set(bot.id, now);
  const pool = POOLS[context];
  const emoteId = pool[Math.floor(Math.random() * pool.length)];
  setTimeout(() => {
    const payload: EmotePayload = {
      eventId: `em_bot_${bot.id}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      roomCode: currentRoom(),
      playerId: bot.id,
      playerName: bot.name,
      emoteId,
      createdAt: Date.now()
    };
    if (receiveEmote(payload)) broadcaster?.(payload);
  }, 350 + Math.random() * 450);
}

export function clearEmotes(): void {
  bubbles.forEach(({ el, timer }) => { clearTimeout(timer); el.remove(); });
  bubbles.clear();
  emoteFeedStore.setState({ items: [] });
}
