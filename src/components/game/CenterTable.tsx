'use client';

import { memo, useEffect, useState, type DragEvent } from 'react';
import { useStore } from '@/store/createStore';
import { gameStore, visualStore } from '@/store/gameStores';
import { profileStore } from '@/store/appStores';
import { cardLabel, colorName, useLang, useT } from '@/localization';
import { actions, skipDeal } from '@/services/gameSession';
import { audio } from '@/services/audio';
import { useBusy, useDealing, useGameSelector, isMyTurnToPlay } from '@/hooks/useGameView';
import { COLOR_HEX } from '../cards/cardMarkup';
import { UnoCard } from '../cards/UnoCard';
import { Icon } from '../shared/Icon';
import type { Card } from '@/engine';
import { useCardInfoHandlers } from './CardInfo';

/** Top of the discard pile: hover / hold it to see what it does. */
function PileTopCard({ card }: { card: Card }) {
  const info = useCardInfoHandlers(card, 'pile');
  return (
    <div onPointerEnter={info.onPointerEnter} onPointerLeave={info.onPointerLeave} onPointerDown={info.onPointerDown}
      onPointerUp={info.onPointerUp} onPointerCancel={info.onPointerCancel} onContextMenu={info.onContextMenu}>
      <UnoCard card={card} />
    </div>
  );
}

/** Stable pseudo-random tilt per card id (original hashCardRotation). */
function tilt(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = ((h << 5) - h + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 15) - 7;
}

/**
 * Discard pile: the last 3 cards keyed by id. A new play adds one node and drops
 * the oldest instead of rebuilding the pile with innerHTML (fix D10).
 */
const DiscardPile = memo(function DiscardPile() {
  const revealed = useStore(visualStore, v => v.discardRevealed);
  const pile = useGameSelector(st => st.discardPile.slice(-3), (a, b) => a.length === b.length && a.every((c, i) => c.id === b[i].id));
  // Cards that already landed during a play animation show on top until the state commits.
  const landed = useStore(visualStore, v => v.landed);
  const stack = pile ? [...pile.filter(c => !landed.some(l => l.id === c.id)), ...landed].slice(-3) : pile;
  const [over, setOver] = useState(false);
  // Drag-and-drop onto the discard pile (original behaviour); the engine still validates.
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setOver(false);
    const cardId = e.dataTransfer.getData('text/plain');
    const st = gameStore.getState().state;
    const card = st?.players.find(p => p.id === profileStore.getState().id)?.hand.find(c => c.id === cardId);
    if (card) void actions.playCard(card, document.querySelector(`[data-card-id="${CSS.escape(cardId)}"]`));
  };
  return (
    <div
      id="discard-pile"
      data-testid="discard-pile"
      className={`relative rounded-[13px] flex items-center justify-center transition-transform ${over ? 'drop-active' : ''}`}
      style={{ minWidth: 'var(--card-w)', minHeight: 'var(--card-h)' }}
      onDragOver={e => { e.preventDefault(); if (!over) setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      {!revealed || !stack ? (
        <div className="uno-card border-2 border-dashed border-white/25 !bg-black/20" />
      ) : (
        stack.map((c: Card, idx) => {
          const isTop = idx === stack.length - 1;
          return (
            <div key={c.id} className={isTop ? 'relative z-10' : 'absolute inset-0 opacity-80 pointer-events-none'} style={{ transform: `rotate(${tilt(c.id)}deg)` }} data-top-card={isTop ? c.id : undefined}>
              {isTop ? <PileTopCard card={c} /> : <UnoCard card={c} />}
            </div>
          );
        })
      )}
    </div>
  );
});

function ActionBar() {
  const t = useT();
  const dealing = useDealing();
  const busy = useBusy();
  const view = useGameSelector((st, myId) => {
    const me = st.players.find(p => p.id === myId);
    const vulnerable = st.unoVulnerableId && st.unoVulnerableId !== myId ? st.players.find(p => p.id === st.unoVulnerableId) : null;
    const over = st.phase === 'round_over' || st.phase === 'match_over';
    return {
      showUno: !over && !!me && me.hand.length > 0 && me.hand.length <= 2 && !me.unoCalled,
      catchId: !over && vulnerable && vulnerable.hand.length === 1 && !vulnerable.unoCalled ? vulnerable.id : null,
      catchName: vulnerable?.name ?? ''
    };
  });
  if (!view) return null;
  return (
    <div className="flex items-center gap-2.5 mt-3 min-h-[38px] flex-wrap justify-center">
      {dealing && (
        <button type="button" data-testid="skip-deal" onClick={() => { audio.play('click'); skipDeal(); }} className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-slate-900/90 hover:bg-slate-800 text-yellow-300 border border-yellow-400/40 text-xs font-bold shadow-lg">
          <Icon name="fast-forward" size={14} /><span>{t('skipDeal')}</span>
        </button>
      )}
      {!dealing && view.showUno && (
        <button type="button" data-testid="call-uno" disabled={busy} onClick={() => void actions.callUno()} className="game-btn px-6 py-2 rounded-full bg-gradient-to-r from-red-600 to-yellow-500 text-white font-display font-extrabold text-base shadow-xl border-2 border-yellow-200">
          {t('shoutUno')}
        </button>
      )}
      {!dealing && view.catchId && (
        <button type="button" data-testid="catch-uno" disabled={busy} onClick={() => void actions.catchUno(view.catchId!)} className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs shadow-lg">
          <Icon name="shield-alert" size={14} /><span>{t('catchBtn', { name: view.catchName })}</span>
        </button>
      )}
    </div>
  );
}

export function CenterTable() {
  const t = useT();
  const lang = useLang();
  const dealing = useDealing();
  const view = useGameSelector((st, myId) => ({
    color: st.activeColor,
    direction: st.direction,
    drawCount: st.drawPile.length,
    canDraw: isMyTurnToPlay(st, myId) && st.phase === 'playing'
  }));
  if (!view) return null;
  const hex = view.color ? COLOR_HEX[view.color] : '#fde047';
  const canDraw = view.canDraw && !dealing;

  return (
    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-20">
      <StackCaption />
      <div
        className="relative flex items-center justify-center gap-4 sm:gap-9 p-3.5 sm:p-7 rounded-full border-4 bg-black/20 transition-colors duration-300"
        style={{ borderColor: hex, boxShadow: `0 0 42px ${hex}55, inset 0 0 28px ${hex}25` }}
        data-testid="color-ring"
        data-color={view.color ?? 'none'}
      >
        <div className={`absolute -inset-6 pointer-events-none flex items-center justify-center ${view.direction === 1 ? 'dir-cw' : 'dir-ccw'}`} aria-hidden="true">
          <svg className="w-full h-full opacity-45" viewBox="0 0 200 200">
            <circle cx="100" cy="100" r="94" fill="none" stroke={hex} strokeWidth="3" strokeDasharray="16 14" />
          </svg>
        </div>

        <div className="flex flex-col items-center gap-1.5 z-10">
          <button
            type="button"
            id="draw-pile"
            data-testid="draw-pile"
            onClick={() => canDraw && void actions.draw()}
            disabled={!canDraw}
            aria-label={t('drawCard')}
            className={`draw-stack rounded-[13px] transition-transform ${canDraw ? 'ring-2 ring-yellow-300/80 hover:scale-105' : 'cursor-default'}`}
          >
            <UnoCard />
          </button>
          <span className="text-[11px] font-bold text-emerald-100 bg-black/55 px-2.5 py-0.5 rounded-full border border-white/10 whitespace-nowrap">{t('drawPile', { n: view.drawCount })}</span>
        </div>

        <div className="flex flex-col items-center gap-1.5 z-10">
          <DiscardPile />
          <div className="flex items-center gap-1.5 bg-black/55 px-2.5 py-0.5 rounded-full border border-white/10">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: hex }} />
            <span className="text-[10px] font-bold uppercase tracking-wider text-white" data-testid="active-color">{colorName(lang, view.color)}</span>
            <span className="text-[10px] text-slate-300 flex items-center"><Icon name={view.direction === 1 ? 'rotate-cw' : 'rotate-ccw'} size={11} /></span>
          </div>
        </div>
      </div>
      <ActionBar />
    </div>
  );
}

/** Names a stacked play card by card ("Nova stacks: 8 Green → 8 Blue") while it lands. */
function StackCaption() {
  const t = useT();
  const lang = useLang();
  const show = useStore(visualStore, v => v.stackShow);
  const names = useGameSelector((st, myId) => ({ myId, players: st.players.map(p => `${p.id}\u0000${p.name}`).join('\u0001') }));
  const [hiddenN, setHiddenN] = useState<number | null>(null);
  useEffect(() => {
    if (!show) return;
    const n = show.n;
    const timer = setTimeout(() => setHiddenN(n), 1200 + show.cards.length * 650);
    return () => clearTimeout(timer);
  }, [show]);
  if (!show || hiddenN === show.n || !names) return null;
  const nameOf = new Map(names.players.split('\u0001').map(x => x.split('\u0000') as [string, string]));
  const who = show.actorId === names.myId ? t('stackCaptionYou') : t('stackCaption', { actor: nameOf.get(show.actorId) ?? '' });
  return (
    <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none" data-testid="stack-caption">
      <div key={show.n} className="animate-pop flex items-center gap-1.5 whitespace-nowrap rounded-2xl bg-black/80 border border-yellow-400/60 px-3 py-1.5 shadow-xl">
        <span className="text-[11px] sm:text-xs font-bold text-yellow-200">{who}</span>
        {show.cards.map((c, i) => (
          <span key={c.id} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-slate-400 text-xs font-bold" aria-hidden="true">→</span>}
            <span className="px-1.5 py-0.5 rounded-md text-[11px] sm:text-xs font-extrabold text-white" style={{ background: c.color === 'wild' ? '#334155' : COLOR_HEX[c.color] }}>
              {cardLabel(lang, c)}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
