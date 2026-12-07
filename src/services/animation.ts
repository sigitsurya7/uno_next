'use client';

import { settingsStore } from '@/store/appStores';
import { cardBackHTML, cardFaceHTML } from '@/components/cards/cardMarkup';
import type { Card } from '@/engine';

/**
 * Imperative Web Animations API layer for transient effects (card flights,
 * badges, UNO shout, confetti). It renders into a fixed overlay that React does
 * not own, so flights never cause table re-renders (the original's approach,
 * kept because it is the cheapest way to animate between arbitrary elements).
 */
export interface Rect { left: number; top: number; width: number; height: number }

let layer: HTMLElement | null = null;
const live = new Set<Animation>();

export function registerFxLayer(el: HTMLElement | null): void {
  layer = el;
  if (!el) cancelAll();
}

export function cancelAll(): void {
  live.forEach(a => a.cancel());
  live.clear();
  if (layer) layer.innerHTML = '';
}

/** 0 = animations off. */
export function speedMultiplier(): number {
  const s = settingsStore.getState();
  if (s.reduceMotion || !s.gameplayAnimations || s.cardSpeed === 'instant') return 0;
  if (s.cardSpeed === 'fast') return 0.55;
  if (s.cardSpeed === 'slow') return 1.45;
  return 1;
}

export function fxEnabled(): boolean {
  return speedMultiplier() > 0 && settingsStore.getState().animationIntensity !== 'minimal';
}

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
export { wait };

export function rectOf(el: Element | null): Rect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

function viewportCenter(): Rect {
  return { left: window.innerWidth / 2 - 36, top: window.innerHeight / 2 - 52, width: 72, height: 104 };
}

/** Where cards fly to/from for a player (local hand or opponent seat). */
export function anchorRect(playerId: string, localId: string): Rect {
  if (playerId === localId) {
    const hand = document.querySelector('[data-anchor="local-hand"]');
    const r = rectOf(hand);
    if (r) return { left: r.left + r.width / 2 - 36, top: r.top + 14, width: 72, height: 105 };
  } else {
    const seat = document.querySelector(`[data-seat-id="${CSS.escape(playerId)}"]`);
    const r = rectOf(seat);
    if (r) return { left: r.left + r.width / 2 - 28, top: r.top + r.height / 2 - 40, width: 56, height: 80 };
  }
  return viewportCenter();
}

export function pileRect(which: 'draw' | 'discard'): Rect {
  return rectOf(document.getElementById(which === 'draw' ? 'draw-pile' : 'discard-pile')) ?? viewportCenter();
}

export function flyCard(opts: { from: Rect; to: Rect; card?: Card | null; duration?: number; rotation?: number }): Promise<void> {
  const mult = speedMultiplier();
  if (mult === 0 || !layer) return Promise.resolve();
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;left:${opts.from.left}px;top:${opts.from.top}px;z-index:60;will-change:transform;`;
  el.innerHTML = `<div class="uno-card">${opts.card ? cardFaceHTML(opts.card) : cardBackHTML()}</div>`;
  layer.appendChild(el);

  const dx = opts.to.left - opts.from.left;
  const dy = opts.to.top - opts.from.top;
  const rot = opts.rotation ?? 0;
  const ms = Math.max(90, Math.round((opts.duration ?? 260) * mult));

  return new Promise(resolve => {
    try {
      const anim = el.animate(
        [
          { transform: 'translate(0,0) scale(0.88) rotate(0deg)', opacity: 0.95 },
          { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 18}px) scale(1.04) rotate(${rot}deg)`, opacity: 1, offset: 0.55 },
          { transform: `translate(${dx}px, ${dy}px) scale(0.95) rotate(${rot * 0.4}deg)`, opacity: 0.95 }
        ],
        { duration: ms, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
      );
      live.add(anim);
      const done = () => { live.delete(anim); el.remove(); resolve(); };
      anim.onfinish = done;
      anim.oncancel = done;
    } catch {
      el.remove();
      resolve();
    }
  });
}

export async function flyPenalty(targetId: string, localId: string, count: number): Promise<void> {
  if (speedMultiplier() === 0) return;
  const from = pileRect('draw');
  const to = anchorRect(targetId, localId);
  const flights: Promise<void>[] = [];
  for (let i = 0; i < Math.min(count, 6); i++) {
    flights.push(flyCard({ from, to, duration: 240, rotation: (i - 1) * 9 }));
    await wait(75);
  }
  await Promise.all(flights);
}

export function flySwap(aId: string, bId: string, localId: string): Promise<void> {
  if (speedMultiplier() === 0) return Promise.resolve();
  const a = anchorRect(aId, localId);
  const b = anchorRect(bId, localId);
  return Promise.all([
    flyCard({ from: a, to: b, duration: 360, rotation: 16 }),
    flyCard({ from: b, to: a, duration: 360, rotation: -16 })
  ]).then(() => undefined);
}

export async function flyShuffle(playerIds: string[], localId: string): Promise<void> {
  if (speedMultiplier() === 0) return;
  const center = viewportCenter();
  playerIds.forEach((id, i) => void flyCard({ from: anchorRect(id, localId), to: center, duration: 260, rotation: i * 18 }));
  await wait(290);
  await Promise.all(playerIds.map((id, i) => flyCard({ from: center, to: anchorRect(id, localId), duration: 260, rotation: -i * 18 })));
}

/** Short floating badge over a player (Skip / +2 / +4 / Reverse feedback). */
export function badge(text: string, at: Rect, tone: 'red' | 'amber' | 'sky' = 'amber'): void {
  if (!layer || !fxEnabled()) return;
  const colors = { red: '#dc2626', amber: '#f59e0b', sky: '#0284c7' } as const;
  const el = document.createElement('div');
  el.className = 'animate-fx-badge';
  el.style.cssText = `position:fixed;left:${at.left + at.width / 2}px;top:${at.top + at.height / 2}px;z-index:61;pointer-events:none;
    padding:6px 14px;border-radius:999px;background:${colors[tone]};color:#fff;font-family:var(--font-display);font-weight:800;
    font-size:20px;border:2px solid #fde047;box-shadow:0 8px 20px rgba(0,0,0,.45);white-space:nowrap;`;
  el.textContent = text;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1150);
}

export function unoBlast(playerName: string): void {
  if (!layer) return;
  const el = document.createElement('div');
  el.className = 'animate-uno-blast';
  el.style.cssText = 'position:fixed;left:50%;top:50%;pointer-events:none;display:flex;flex-direction:column;align-items:center;z-index:62;';
  const title = document.createElement('div');
  title.style.cssText = 'font-family:var(--font-display);font-weight:800;font-size:clamp(56px,9vw,76px);color:#fde047;text-shadow:0 6px 0 #b91c1c;';
  title.textContent = 'UNO!';
  const name = document.createElement('div');
  name.style.cssText = 'padding:4px 12px;border-radius:999px;background:rgba(0,0,0,.75);color:#fff;font-size:12px;font-weight:700;border:1px solid rgba(253,224,71,.5);margin-top:4px;';
  name.textContent = playerName; // textContent: no HTML injection from names
  el.append(title, name);
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

export function confetti(): void {
  if (!layer || !fxEnabled()) return;
  const colors = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#f472b6'];
  const pieces = settingsStore.getState().animationIntensity === 'full' ? 42 : 20;
  for (let i = 0; i < pieces; i++) {
    const piece = document.createElement('div');
    piece.style.cssText = `position:fixed;left:${Math.random() * 100}%;top:-14px;width:${6 + Math.random() * 6}px;height:${10 + Math.random() * 8}px;background:${colors[i % colors.length]};border-radius:2px;`;
    layer.appendChild(piece);
    const drift = (Math.random() - 0.5) * 180;
    const anim = piece.animate(
      [
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
        { transform: `translate(${drift}px, ${window.innerHeight + 40}px) rotate(${360 + Math.random() * 360}deg)`, opacity: 0.7 }
      ],
      { duration: 1600 + Math.random() * 1200, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)', fill: 'forwards' }
    );
    live.add(anim);
    anim.onfinish = () => { live.delete(anim); piece.remove(); };
    anim.oncancel = () => { live.delete(anim); piece.remove(); };
  }
}

/** Nusantara event announcement across the table (title + one line). */
export function eventBanner(title: string, desc: string): void {
  if (!layer) return;
  const el = document.createElement('div');
  el.className = 'animate-event-banner';
  el.style.cssText = 'position:fixed;left:50%;top:38%;z-index:63;pointer-events:none;text-align:center;width:min(92vw,520px);';
  const box = document.createElement('div');
  box.style.cssText = 'padding:14px 20px;border-radius:22px;background:linear-gradient(135deg,#7c2d12,#b45309);border:3px solid #fde047;box-shadow:0 18px 40px rgba(0,0,0,.55);';
  const h = document.createElement('div');
  h.style.cssText = 'font-family:var(--font-display);font-weight:800;font-size:clamp(28px,6vw,40px);color:#fde047;text-shadow:0 3px 0 #7f1d1d;';
  h.textContent = title;
  const p = document.createElement('div');
  p.style.cssText = 'color:#fff;font-size:14px;font-weight:700;margin-top:4px;';
  p.textContent = desc;
  box.append(h, p);
  el.appendChild(box);
  layer.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}
