'use client';

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { playableCardIds, sortHand, stackCompanionIds, type Card } from '@/engine';
import { profileStore, settingsStore } from '@/store/appStores';
import { useStore } from '@/store/createStore';
import { gameStore, visualStore } from '@/store/gameStores';
import { actions } from '@/services/gameSession';
import { useGameSelector, useMyId } from '@/hooks/useGameView';
import { UnoCard } from '../cards/UnoCard';
import { Icon } from '../shared/Icon';
import { useT } from '@/localization';
import { useCardInfoHandlers } from './CardInfo';

type CardState = 'playable' | 'unplayable' | 'selected' | 'companion';

const HandCard = memo(function HandCard({ card, state, order, index, onTap }: {
  card: Card; state: CardState; order: number; index: number; onTap: (c: Card) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const shakeN = useStore(visualStore, v => (v.shake?.cardId === card.id ? v.shake.n : 0));
  useEffect(() => {
    if (!shakeN || !ref.current) return;
    const el = ref.current;
    el.classList.remove('animate-shake');
    void el.offsetWidth; // restart the CSS animation
    el.classList.add('animate-shake');
    const id = setTimeout(() => el.classList.remove('animate-shake'), 360);
    return () => clearTimeout(id);
  }, [shakeN]);
  // Enter animation only on first mount (re-ordering by auto-sort must not replay it).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const done = () => el.classList.remove('hand-card-enter');
    el.addEventListener('animationend', done, { once: true });
    return () => el.removeEventListener('animationend', done);
  }, []);

  const interactive = state !== 'unplayable';
  const cls = state === 'unplayable' ? 'unplayable' : 'playable';
  const info = useCardInfoHandlers(card, 'hand');
  return (
    <div className={`relative hand-card shrink-0 transition-transform ${state === 'selected' ? '-translate-y-5' : ''}`} style={{ zIndex: index + 1 }}>
      <UnoCard
        ref={ref}
        card={card}
        className={`hand-card-enter ${cls} ${state === 'selected' ? 'ring-4 ring-yellow-300' : ''} ${state === 'companion' ? 'ring-2 ring-sky-300/80' : ''}`}
        data-card-id={card.id}
        data-testid="hand-card"
        data-playable={state === 'playable' ? 'true' : 'false'}
        data-state={state}
        role="button"
        tabIndex={interactive ? 0 : -1}
        aria-disabled={!interactive}
        aria-pressed={state === 'selected'}
        draggable={state === 'playable'}
        onDragStart={e => e.dataTransfer.setData('text/plain', card.id)}
        onPointerEnter={info.onPointerEnter}
        onPointerLeave={info.onPointerLeave}
        onPointerDown={info.onPointerDown}
        onPointerUp={info.onPointerUp}
        onPointerCancel={info.onPointerCancel}
        onContextMenu={info.onContextMenu}
        onClick={() => { if (!info.consumeClick()) onTap(card); }}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(card); } }}
      />
      {order > 0 && (
        <span className="absolute -top-2 -right-1 z-50 w-5 h-5 rounded-full bg-yellow-300 text-slate-950 text-[11px] font-extrabold flex items-center justify-center shadow" aria-hidden="true">{order}</span>
      )}
    </div>
  );
}, (a, b) => a.card.id === b.card.id && a.state === b.state && a.order === b.order && a.index === b.index && a.onTap === b.onTap);

const cardEl = (id: string) => document.querySelector(`[data-card-id="${CSS.escape(id)}"]`);

/**
 * The local player's hand, keyed by card id (no DOM churn when other players act).
 * With the stacking house rule, tapping a card that has partners (same number or
 * same action) starts a selection; partners light up and the order is numbered.
 */
export function LocalHand() {
  const autoSort = useStore(settingsStore, s => s.autoSortHand);
  const visual = useStore(visualStore, v => ({ dealing: v.dealing !== null, flying: v.flyingCardIds.join(','), busy: v.busy, selection: v.selection.join(',') }),
    (a, b) => a.dealing === b.dealing && a.flying === b.flying && a.busy === b.busy && a.selection === b.selection);
  const myId = useMyId();
  const dealtCount = useStore(visualStore, v => (v.dealing ? v.visibleCounts[myId] ?? 0 : null));

  const view = useGameSelector((st, me_) => {
    const me = st.players.find(p => p.id === me_);
    if (!me) return null;
    return { hand: me.hand, playable: playableCardIds(st, me_).join(','), version: st.version, stacking: st.config.stacking };
  }, (a, b) => !!a && !!b && a.playable === b.playable && a.version === b.version && a.stacking === b.stacking
    && a.hand.length === b.hand.length && a.hand.every((c, i) => c.id === b.hand[i].id));

  // Any change of the game state cancels a half-made selection.
  useEffect(() => { visualStore.setState({ selection: [] }); }, [view?.version]);

  const cards = useMemo(() => {
    if (!view) return [];
    let list = visual.dealing ? view.hand.slice(0, dealtCount ?? 0) : view.hand;
    if (!visual.dealing && autoSort) list = sortHand(list);
    const flying = new Set(visual.flying ? visual.flying.split(',') : []);
    return list.filter(c => !flying.has(c.id));
  }, [view, visual.dealing, visual.flying, dealtCount, autoSort]);

  const playableSet = useMemo(() => new Set(view?.playable ? view.playable.split(',') : []), [view?.playable]);
  const selection = useMemo(() => (visual.selection ? visual.selection.split(',') : []), [visual.selection]);

  const companions = useMemo(() => {
    const st = gameStore.getState().state;
    if (!st || !view || !selection.length) return new Set<string>();
    const lead = view.hand.find(c => c.id === selection[0]);
    return new Set(lead ? stackCompanionIds(st, view.hand, lead) : []);
  }, [selection, view]);

  const onTap = useCallback((card: Card) => {
    const st = gameStore.getState().state;
    const v = visualStore.getState();
    if (!st || v.busy || v.dealing) return;
    const sel = v.selection;
    if (sel.length) {
      if (sel.includes(card.id)) {
        visualStore.setState({ selection: sel[0] === card.id ? [] : sel.filter(id => id !== card.id) });
        return;
      }
      const hand = st.players.find(p => p.id === myId)?.hand ?? [];
      const lead = hand.find(c => c.id === sel[0]);
      if (lead && stackCompanionIds(st, hand, lead).includes(card.id)) {
        visualStore.setState({ selection: [...sel, card.id] });
        return;
      }
    }
    const hand = st.players.find(p => p.id === myId)?.hand ?? [];
    const canLead = playableCardIds(st, myId).includes(card.id);
    if (canLead && stackCompanionIds(st, hand, card).length) {
      visualStore.setState({ selection: [card.id] });
      return;
    }
    // Normal single play (also gives the "not playable" shake + message through the engine).
    void actions.playCard(card, cardEl(card.id));
  }, [myId]);

  const busyOrDealing = visual.dealing || visual.busy;

  // Fit the whole hand on screen by tightening the overlap as it grows; only
  // past ~60% overlap does the row scroll sideways.
  const rowRef = useRef<HTMLDivElement>(null);
  const [overlap, setOverlap] = useState<number | null>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const fit = () => {
      const cardW = parseFloat(getComputedStyle(row).getPropertyValue('--card-w')) || 62;
      const base = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hand-overlap')) || -20;
      const n = cards.length;
      const room = row.clientWidth - 32;
      if (n < 2 || room <= 0) { setOverlap(null); return; }
      const needed = (room - cardW) / (n - 1) - cardW; // margin that makes n cards fit exactly
      // Few cards: a small gap; many: overlap down to 55% (about 30 px of each card stays tappable).
      setOverlap(Math.max(-cardW * 0.55, Math.min(needed >= 6 ? 6 : base, Math.floor(needed))));
      setFits(needed >= -cardW * 0.55);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [cards.length]);

  // Big hands: arrow buttons, a thick scrollbar and the mouse wheel move the row sideways.
  const t = useT();
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const update = () => setEdges({ left: row.scrollLeft > 4, right: row.scrollLeft + row.clientWidth < row.scrollWidth - 4 });
    const wheel = (e: WheelEvent) => {
      if (row.scrollWidth <= row.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      row.scrollLeft += e.deltaY;
    };
    update();
    row.addEventListener('scroll', update, { passive: true });
    row.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('resize', update);
    return () => { row.removeEventListener('scroll', update); row.removeEventListener('wheel', wheel); window.removeEventListener('resize', update); };
  }, [cards.length, overlap]);
  const page = (dir: 1 | -1) => rowRef.current?.scrollBy({ left: dir * rowRef.current.clientWidth * 0.8, behavior: 'smooth' });
  const toggleSort = () => settingsStore.setState(s => ({ ...s, autoSortHand: !s.autoSortHand }));

  return (
    <div className="relative max-w-6xl mx-auto">
    <div className="absolute right-3 top-1 z-[60] flex items-center gap-1.5">
      <button type="button" data-testid="sort-hand" onClick={toggleSort} aria-pressed={autoSort}
        className={`h-7 px-2.5 rounded-full text-[11px] font-bold border transition ${autoSort ? 'bg-yellow-400 text-slate-950 border-yellow-300' : 'bg-black/40 text-slate-200 border-white/15'}`}>
        {t('sortHandBtn')}
      </button>
    </div>
    {edges.left && (
      <button type="button" data-testid="hand-scroll-left" onClick={() => page(-1)} aria-label={t('scrollLeft')}
        className="absolute left-0 top-1/2 -translate-y-1/3 z-[60] w-9 h-14 rounded-r-2xl bg-black/65 border border-white/15 text-yellow-300 font-extrabold text-xl flex items-center justify-center shadow-lg">
        <Icon name="arrow-left" size={18} />
      </button>
    )}
    {edges.right && (
      <button type="button" data-testid="hand-scroll-right" onClick={() => page(1)} aria-label={t('scrollRight')}
        className="absolute right-0 top-1/2 -translate-y-1/3 z-[60] w-9 h-14 rounded-l-2xl bg-black/65 border border-white/15 text-yellow-300 font-extrabold text-xl flex items-center justify-center shadow-lg">
        <Icon name="arrow-left" size={18} className="rotate-180" />
      </button>
    )}
    <div
      ref={rowRef}
      data-anchor="local-hand"
      data-testid="local-hand"
      className={`hand-scroll flex items-end ${fits ? 'justify-center' : 'justify-start'} overflow-x-auto pt-8 pb-2 px-4 min-h-[130px]`}
      style={overlap !== null ? { ['--hand-overlap' as string]: `${overlap}px` } : undefined}
    >
      {cards.map((c, i) => {
        const order = selection.indexOf(c.id) + 1;
        let state: CardState = 'unplayable';
        if (!busyOrDealing) {
          if (order > 0) state = 'selected';
          else if (selection.length) state = companions.has(c.id) ? 'companion' : 'unplayable';
          else if (playableSet.has(c.id)) state = 'playable';
        }
        return <HandCard key={c.id} card={c} index={i} order={order} state={state} onTap={onTap} />;
      })}
    </div>
    </div>
  );
}

/** Play / cancel bar for a stacking selection. */
export function SelectionBar({ playLabel, cancelLabel, hint }: { playLabel: (n: number) => string; cancelLabel: string; hint: string }) {
  const selection = useStore(visualStore, v => v.selection.join(','));
  const ids = selection ? selection.split(',') : [];
  if (!ids.length) return null;
  const play = () => {
    const st = gameStore.getState().state;
    const me = st?.players.find(p => p.id === profileStore.getState().id);
    if (!me) return;
    const flights = ids.map(id => me.hand.find(c => c.id === id)).filter((c): c is Card => !!c).map(card => ({ card, el: cardEl(card.id) }));
    visualStore.setState({ selection: [] });
    void actions.playCards(flights);
  };
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 mb-1" data-testid="selection-bar">
      <span className="text-[11px] text-slate-300 max-w-xs text-center">{hint}</span>
      <button type="button" data-testid="play-selected" onClick={play} className="game-btn px-4 py-1.5 rounded-full bg-gradient-to-r from-yellow-400 to-amber-500 text-slate-950 font-display font-extrabold text-sm shadow-lg">
        {playLabel(ids.length)}
      </button>
      <button type="button" data-testid="cancel-selection" onClick={() => visualStore.setState({ selection: [] })} className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">
        {cancelLabel}
      </button>
    </div>
  );
}
