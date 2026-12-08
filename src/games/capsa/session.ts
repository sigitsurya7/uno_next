'use client';

/**
 * Capsa Susun session in the browser: deals, lets bots arrange after a short
 * think, runs the 60-second arrange clock, then reveals row by row.
 */
import { createStore } from '@/store/createStore';
import { profileStore } from '@/store/appStores';
import { BOT_NAMES } from '@/constants/bots';
import { generateAvatarUrl } from '@/utils/ids';
import { audio } from '@/services/audio';
import { bestArrangement, initialLayout } from './arrange';
import type { PCard } from './cards';
import { dealCapsaRound, everyoneSubmitted, newCapsaGame, resolveCapsaRound, submitArrangement, type CapsaState } from './game';
import { isFoul, rowValues, type Arrangement, type Row } from './scoring';

export interface CapsaView {
  game: CapsaState | null;
  humanId: string;
  /** The human's working layout while arranging. */
  layout: Arrangement | null;
  /** First card tapped for a swap. */
  picked: { row: Row; index: number } | null;
  /** Reveal progress: 0 nothing, 1 front, 2 middle, 3 back, 4 totals. */
  reveal: number;
}

export const capsaStore = createStore<CapsaView>({ game: null, humanId: '', layout: null, picked: null, reveal: 0 });

let timers: ReturnType<typeof setTimeout>[] = [];
const later = (ms: number, fn: () => void) => { timers.push(setTimeout(fn, ms)); };
function clearTimers() { timers.forEach(clearTimeout); timers = []; }

export function startCapsa(players: number): void {
  clearTimers();
  const profile = profileStore.getState();
  const seeds = [{ id: profile.id, name: profile.name, avatar: profile.avatar, isBot: false }];
  for (let i = 0; i < players - 1; i++) {
    const name = BOT_NAMES[i % BOT_NAMES.length];
    seeds.push({ id: `cbot_${i + 1}`, name, avatar: generateAvatarUrl(`capsa_bot_${name}_${i}`), isBot: true });
  }
  const game = newCapsaGame(seeds, Math.random, Date.now());
  capsaStore.replace({ game, humanId: profile.id, layout: initialLayout(game.hands[profile.id]), picked: null, reveal: 0 });
  beginArranging();
}

export function leaveCapsa(): void {
  clearTimers();
  capsaStore.replace({ game: null, humanId: '', layout: null, picked: null, reveal: 0 });
}

function beginArranging(): void {
  const { game } = capsaStore.getState();
  if (!game) return;
  audio.play('deal');
  // Bots think 2-6 s each (they are done well before the clock runs out).
  for (const p of game.players) {
    if (!p.isBot || p.out || !(p.id in game.submitted)) continue;
    later(2000 + Math.random() * 4000, () => {
      const g = capsaStore.getState().game;
      if (!g || g.phase !== 'arrange') return;
      const next = submitArrangement(g, p.id, bestArrangement(g.hands[p.id]));
      if (next) { capsaStore.setState({ game: next }); maybeResolve(); }
    });
  }
  // Time is up: lock in the current layout, or a legal one if it would be foul.
  later(Math.max(0, game.deadline - Date.now()), () => {
    const s = capsaStore.getState();
    if (s.game?.phase !== 'arrange' || s.game.submitted[s.humanId]) return;
    const mine = s.layout && !isFoul(rowValues(s.layout)) ? s.layout : bestArrangement(s.game.hands[s.humanId]);
    confirmCapsa(mine);
  });
}

/** Tap a card, then another: they swap places (across rows too). */
export function tapCapsaCard(row: Row, index: number): void {
  const s = capsaStore.getState();
  if (!s.layout || s.game?.phase !== 'arrange' || s.game.submitted[s.humanId]) return;
  if (!s.picked) { capsaStore.setState({ picked: { row, index } }); audio.play('click'); return; }
  if (s.picked.row === row && s.picked.index === index) { capsaStore.setState({ picked: null }); return; }
  const layout: Arrangement = { front: s.layout.front.slice(), middle: s.layout.middle.slice(), back: s.layout.back.slice() };
  const a = layout[s.picked.row][s.picked.index];
  layout[s.picked.row][s.picked.index] = layout[row][index];
  layout[row][index] = a;
  capsaStore.setState({ layout, picked: null });
  audio.play('deal');
}

export function autoArrangeCapsa(): void {
  const s = capsaStore.getState();
  if (!s.game || s.game.phase !== 'arrange' || s.game.submitted[s.humanId]) return;
  capsaStore.setState({ layout: bestArrangement(s.game.hands[s.humanId]), picked: null });
  audio.play('uno');
}

export function confirmCapsa(layout?: Arrangement): boolean {
  const s = capsaStore.getState();
  const chosen = layout ?? s.layout;
  if (!s.game || !chosen) return false;
  const next = submitArrangement(s.game, s.humanId, chosen);
  if (!next) return false;
  capsaStore.setState({ game: next, layout: chosen, picked: null });
  audio.play('click');
  maybeResolve();
  return true;
}

function maybeResolve(): void {
  const s = capsaStore.getState();
  if (!s.game || s.game.phase !== 'arrange' || !everyoneSubmitted(s.game)) return;
  clearTimers();
  const game = resolveCapsaRound(s.game, s.humanId);
  capsaStore.setState({ game, reveal: 0, picked: null });
  // Row by row: front, middle, back, then the chip totals.
  for (let step = 1; step <= 4; step++) {
    later(step * 1300, () => {
      capsaStore.setState({ reveal: step });
      audio.play(step === 4 ? ((game.result?.chips[s.humanId] ?? 0) >= 0 ? 'victory' : 'penalty') : 'play');
    });
  }
}

export function skipCapsaReveal(): void {
  if (capsaStore.getState().game?.result) capsaStore.setState({ reveal: 4 });
}

export function nextCapsaRound(): void {
  const s = capsaStore.getState();
  if (!s.game || s.game.phase !== 'result') return;
  clearTimers();
  const game = dealCapsaRound(s.game, Math.random, Date.now());
  capsaStore.setState({ game, layout: initialLayout(game.hands[s.humanId]), picked: null, reveal: 0 });
  beginArranging();
}

export type { PCard };
