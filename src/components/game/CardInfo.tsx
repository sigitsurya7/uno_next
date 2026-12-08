'use client';

import { useEffect, useRef, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from 'react';
import { actingPlayerId, penaltyOf, playableCardIds, violatesLastCard, type Card, type GameState } from '@/engine';
import { cardLabel, useLang, useT } from '@/localization';
import type { TranslationKey } from '@/localization/en';
import { useStore } from '@/store/createStore';
import { cardInfoStore, gameStore } from '@/store/gameStores';
import { useMyId } from '@/hooks/useGameView';

type T = (key: TranslationKey, vars?: Record<string, string | number>) => string;

/** What a card does, with this table's real numbers (Extreme penalties, house rule). */
export function describeCard(t: T, card: Card, st: GameState): string[] {
  switch (card.type) {
    case 'number': return [t('info_number')];
    case 'skip': return [t('info_skip')];
    case 'reverse': return [t('info_reverse')];
    case 'draw2': return [t('info_draw2', { n: penaltyOf(st.config, 'draw2') }), ...(st.config.stacking ? [t('info_draw2Stack')] : [])];
    case 'wild': return [t('info_wild')];
    case 'wild4': return [t('info_wild4', { n: penaltyOf(st.config, 'wild4') }), ...(st.config.stacking ? [t('info_draw2Stack')] : [])];
    case 'swap': return [t('info_swap')];
    case 'shuffle': return [t('info_shuffle')];
    case 'custom': return [t(st.config.customRule === 'allDraw1' ? 'info_custom_allDraw1' : 'info_custom_draw3')];
    default: return [];
  }
}

/** Why a card in the local hand can or cannot be played right now. */
function playability(t: T, card: Card, st: GameState, myId: string): { ok: boolean; text: string } {
  if (playableCardIds(st, myId).includes(card.id)) return { ok: true, text: t('info_playable') };
  if (actingPlayerId(st) !== myId) return { ok: false, text: t('info_notYourTurn') };
  if (st.phase !== 'playing' || st.pendingAction || st.quiz) return { ok: false, text: t('info_wait') };
  const me = st.players.find(p => p.id === myId);
  if (me && violatesLastCard(st.config, me.hand.length, [card])) return { ok: false, text: t('info_lastCard') };
  if (st.activeEvent?.event === 'kemarau') return { ok: false, text: t('info_kemarau') };
  return { ok: false, text: t('info_noMatch') };
}

/** One popover for the whole table, positioned above the card it explains. */
export function CardInfo() {
  const t = useT();
  const lang = useLang();
  const myId = useMyId();
  const info = useStore(cardInfoStore, s => s);
  const st = useStore(gameStore, s => s.state);
  const boxRef = useRef<HTMLDivElement>(null);

  // Any tap elsewhere or a scroll closes it.
  useEffect(() => {
    if (!info.card) return;
    const close = () => cardInfoStore.setState({ card: null, rect: null });
    window.addEventListener('scroll', close, true);
    const timer = setTimeout(() => window.addEventListener('pointerdown', close, { once: true }), 50);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('pointerdown', close); clearTimeout(timer); };
  }, [info.card]);

  if (!info.card || !info.rect || !st || st.dealerPick) return null;
  const lines = describeCard(t, info.card, st);
  const status = info.source === 'hand' ? playability(t, info.card, st, myId) : null;
  const width = Math.min(280, window.innerWidth - 16);
  const center = info.rect.left + info.rect.width / 2;
  const left = Math.max(8, Math.min(window.innerWidth - width - 8, center - width / 2));
  // Anchored by its bottom edge just above the card, so it never covers the hand.
  const bottom = window.innerHeight - info.rect.top + 12;
  return (
    <div
      ref={boxRef}
      role="tooltip"
      data-testid="card-info"
      className="fixed z-[70] pointer-events-none"
      style={{ width, left, bottom }}
    >
      <div className="animate-pop relative rounded-2xl bg-slate-950/95 border border-yellow-400/50 shadow-2xl px-3.5 py-2.5">
        {info.source === 'pile' && <div className="text-[11px] uppercase tracking-wide text-slate-400 font-bold">{t('info_topCard')}</div>}
        <div className="font-display font-extrabold text-yellow-300 text-base leading-tight">{cardLabel(lang, info.card)}</div>
        {lines.map(l => <p key={l} className="text-[13px] leading-snug text-slate-100 mt-1">{l}</p>)}
        {status && <div className={`mt-2 text-xs font-bold ${status.ok ? 'text-emerald-300' : 'text-red-300'}`}>{status.text}</div>}
        {/* Arrow pointing down at the card. */}
        <span
          className="absolute -bottom-[7px] w-3 h-3 rotate-45 bg-slate-950 border-r border-b border-yellow-400/50"
          style={{ left: Math.max(14, Math.min(width - 26, center - left - 6)) }}
          aria-hidden="true"
        />
      </div>
    </div>
  );
}

/** Only wild (black) cards get an explanation; colored cards explain themselves. */
const HOVER_MS = 800;
const HOLD_MS = 500;

/**
 * Hover (mouse resting 0.8 s) and long-press (touch, 0.5 s) handlers that open
 * the explanation of a wild card. Passing over a card briefly shows nothing.
 * A long-press swallows the tap that follows it, so holding never plays the card.
 */
export function useCardInfoHandlers(card: Card, source: 'hand' | 'pile') {
  const enabled = card.color === 'wild';
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swallowClick = useRef(false);
  const clear = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  const hide = () => { clear(); if (cardInfoStore.getState().card?.id === card.id) cardInfoStore.setState({ card: null, rect: null }); };
  const open = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    cardInfoStore.setState({ card, rect: { left: r.left, top: r.top, width: r.width }, source });
  };
  return {
    onPointerEnter: (e: RPointerEvent<HTMLElement>) => {
      if (!enabled || e.pointerType !== 'mouse') return;
      const el = e.currentTarget;
      clear();
      timer.current = setTimeout(() => open(el), HOVER_MS);
    },
    onPointerLeave: () => hide(),
    onPointerDown: (e: RPointerEvent<HTMLElement>) => {
      if (!enabled) return;
      if (e.pointerType === 'mouse') { hide(); return; } // clicking plays the card: no tooltip
      const el = e.currentTarget;
      swallowClick.current = false;
      clear();
      timer.current = setTimeout(() => { swallowClick.current = true; open(el); try { navigator.vibrate?.(15); } catch { /* not supported */ } }, HOLD_MS);
    },
    onPointerUp: clear,
    onPointerCancel: hide,
    onContextMenu: (e: RMouseEvent<HTMLElement>) => { if (swallowClick.current) e.preventDefault(); },
    /** Call at the top of the card's click handler; true = ignore this click. */
    consumeClick: () => { const s = swallowClick.current; swallowClick.current = false; return s; }
  };
}
