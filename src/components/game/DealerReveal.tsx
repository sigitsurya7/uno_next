'use client';

import { useStore } from '@/store/createStore';
import { visualStore } from '@/store/gameStores';
import { useT } from '@/localization';
import { useGameSelector } from '@/hooks/useGameView';
import { UnoCard } from '../cards/UnoCard';
import { Avatar } from '../shared/Avatar';

/**
 * First round: "draw the highest card" to find the dealer. Cards flip one by one
 * (CSS delays only, no JS timers), ties show a second row, the dealer is highlighted.
 */
export function DealerReveal() {
  const t = useT();
  const revealing = useStore(visualStore, v => v.revealing);
  const view = useGameSelector(st => (st.dealerDraw ? { draw: st.dealerDraw, players: st.players } : null), (a, b) => a?.draw === b?.draw);
  if (!revealing || !view) return null;
  const { draw, players } = view;
  const dealer = players.find(p => p.id === draw.dealerId);
  const rows = draw.rounds;
  const perCard = Math.min(220, 1400 / Math.max(1, rows.reduce((n, r) => n + r.length, 0)));
  let order = 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4 pointer-events-none" data-testid="dealer-reveal">
      <div className="animate-pop w-full max-w-2xl rounded-3xl bg-slate-900/95 border border-yellow-400/40 p-5 shadow-2xl text-center">
        <h3 className="font-display font-bold text-2xl text-yellow-300">{t('dealerDrawTitle')}</h3>
        <p className="text-xs text-slate-300 mb-4">{t('dealerDrawSub')}</p>
        {rows.map((row, r) => (
          <div key={r} className="mb-3">
            {r > 0 && <div className="text-[11px] font-bold text-amber-300 mb-1">{t('dealerDrawTie')}</div>}
            <div className="flex flex-wrap justify-center gap-3" style={{ ['--card-w' as string]: '46px', ['--card-h' as string]: '68px' }}>
              {row.map(d => {
                const p = players.find(x => x.id === d.playerId);
                const delay = order++ * perCard;
                const winner = r === rows.length - 1 && d.playerId === draw.dealerId;
                return (
                  <div key={d.playerId + r} className="flex flex-col items-center gap-1 animate-pop" style={{ animationDelay: `${delay}ms` }}>
                    <div className={`rounded-[13px] ${winner ? 'ring-4 ring-yellow-300' : ''}`}><UnoCard card={d.card} /></div>
                    <div className="flex items-center gap-1 max-w-[80px]">
                      <Avatar src={p?.avatar ?? ''} name={p?.name ?? ''} size={18} />
                      <span className="text-[10px] font-bold truncate">{p?.name}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        <div className="font-display font-extrabold text-xl text-white mt-2 animate-pop" style={{ animationDelay: `${order * perCard + 200}ms` }}>
          {t('dealerDrawResult', { name: dealer?.name ?? '' })}
        </div>
      </div>
    </div>
  );
}
