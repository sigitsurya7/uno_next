'use client';

import { memo } from 'react';
import { useStore } from '@/store/createStore';
import { visualStore } from '@/store/gameStores';
import { useT } from '@/localization';
import { useGameSelector, isActing } from '@/hooks/useGameView';
import { rulesOf } from '@/engine';
import { TurnCountdown } from '../game/TurnCountdown';
import type { SeatPosition } from '@/engine';
import { Avatar } from '../shared/Avatar';
import { Icon } from '../shared/Icon';

/**
 * One opponent pod. Memoised and keyed by player id; it only re-renders when this
 * player's own summary changes, so other players' moves never touch it.
 */
export const Seat = memo(function Seat({ playerId, pos }: { playerId: string; pos: Omit<SeatPosition, 'playerIndex'> }) {
  const t = useT();
  const view = useGameSelector(st => {
    const p = st.players.find(x => x.id === playerId);
    if (!p) return null;
    const over = st.phase === 'round_over' || st.phase === 'match_over';
    // Extreme modes: counts stay secret until a player is down to one card.
    const hidden = !over && (p.countHidden === true || (rulesOf(st.config).hideCounts && p.hand.length > 1));
    return {
      hidden,
      dealer: st.players[st.dealerIndex]?.id === p.id,
      eliminated: p.eliminated,
      name: p.name,
      avatar: p.avatar,
      isBot: p.isBot,
      connected: p.connected,
      score: p.score,
      count: p.hand.length,
      uno: p.hand.length === 1 && p.unoCalled,
      active: !over && isActing(st, p.id)
    };
  });
  const dealtCount = useStore(visualStore, v => (v.dealing ? v.visibleCounts[playerId] ?? 0 : null));
  if (!view) return null;

  const shown = dealtCount ?? view.count;
  const active = dealtCount === null && view.active;
  const hideNow = view.hidden && dealtCount === null;
  const fan = view.eliminated ? 0 : hideNow ? 3 : Math.min(shown, 7);

  return (
    <div
      className="seat-pod"
      data-seat-id={playerId}
      data-side={pos.side}
      data-testid="seat"
      style={{ left: `${pos.xPct}%`, top: `${pos.yPct}%` }}
    >
      <div className={`turn-ring rounded-2xl ${active ? 'is-active' : ''}`}>
        <div className={`relative flex flex-col items-center gap-1 px-2.5 py-2 rounded-2xl bg-slate-950/85 border shadow-xl min-w-[100px] sm:min-w-[132px] ${active ? 'border-yellow-400' : 'border-white/15'}`}>
          <div className="flex items-center gap-2 w-full">
            <div className={view.connected && !view.eliminated ? '' : 'opacity-50 grayscale'}><Avatar src={view.avatar} name={view.name} size={36} /></div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white flex items-center gap-1 truncate">
                <Icon name={view.isBot ? 'bot' : view.connected ? 'user' : 'wifi-off'} size={11} className={view.isBot ? 'text-emerald-300' : view.connected ? 'text-blue-300' : 'text-amber-300'} />
                <span className="truncate">{view.name}</span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-300 mt-0.5 gap-2">
                <span className="font-bold text-yellow-300 whitespace-nowrap" data-testid="seat-count">
                  {view.eliminated ? t('eliminatedBadge') : hideNow ? t('hiddenCount') : t('cardsCount', { n: shown })}
                </span>
                <span className="font-mono text-slate-400">{view.score}pt</span>
              </div>
            </div>
          </div>
          <div className={`mini-fan mt-0.5 ${pos.side === 'left' ? 'rotate-12' : pos.side === 'right' ? '-rotate-12' : ''}`} aria-hidden="true">
            {Array.from({ length: fan }, (_, i) => <span key={i} className="mini-card-back" />)}
          </div>
          {!view.connected && !view.isBot && (
            <span className="text-[9px] font-bold text-amber-300">{t('disconnectedBadge')}</span>
          )}
          {view.dealer && (
            <span className="absolute -top-2.5 -left-2 px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 font-extrabold text-[9px] uppercase border border-white shadow" data-testid="dealer-badge">{t('dealerBadge')}</span>
          )}
          <TurnCountdown playerId={playerId} className="absolute -bottom-2.5 left-1/2 -translate-x-1/2" />
          {view.eliminated && (
            <span className="absolute inset-0 rounded-2xl bg-black/55 flex items-center justify-center font-display font-extrabold text-red-300 text-sm uppercase" data-testid="eliminated">{t('eliminatedBadge')}</span>
          )}
          {view.uno && dealtCount === null && (
            <span className="absolute -top-2.5 -right-2 px-2 py-0.5 rounded-full bg-red-600 text-yellow-300 font-display font-extrabold text-[10px] border border-yellow-300 shadow">UNO!</span>
          )}
        </div>
      </div>
    </div>
  );
});
