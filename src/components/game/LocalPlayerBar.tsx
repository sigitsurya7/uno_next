'use client';

import { useStore } from '@/store/createStore';
import { visualStore } from '@/store/gameStores';
import { useT } from '@/localization';
import { actions } from '@/services/gameSession';
import { useDealing, useGameSelector, useMyId, isMyTurnToPlay } from '@/hooks/useGameView';
import { Avatar } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { EmotePicker } from '../emotes/EmotePicker';
import { LocalHand, SelectionBar } from './LocalHand';
import { TurnCountdown } from './TurnCountdown';

export function LocalPlayerBar() {
  const t = useT();
  const myId = useMyId();
  const dealing = useDealing();
  const dealt = useStore(visualStore, v => (v.dealing ? v.visibleCounts[myId] ?? 0 : null));
  const view = useGameSelector((st, id) => {
    const me = st.players.find(p => p.id === id);
    const p = st.pendingAction;
    const stack = p?.type === 'penalty_stack' && p.playerId === id ? { total: p.total, lastType: p.lastType } : null;
    return me
      ? {
          name: me.name, avatar: me.avatar, score: me.score, count: me.hand.length,
          dealer: st.players[st.dealerIndex]?.id === id, eliminated: me.eliminated,
          myTurn: isMyTurnToPlay(st, id), canDraw: isMyTurnToPlay(st, id) && st.phase === 'playing',
          stackTotal: stack?.total ?? 0, stackType: stack?.lastType ?? null
        }
      : null;
  });
  if (!view) return null;
  const myTurn = !dealing && view.myTurn;

  return (
    <div className="relative z-30 bg-gradient-to-t from-black/85 via-black/55 to-transparent pt-3 pb-2.5 px-3 sm:px-6">
      <div className="flex items-center justify-between max-w-5xl mx-auto mb-1.5 gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div id="local-avatar-anchor" className={`turn-ring rounded-full ${myTurn ? 'is-active' : ''}`}>
            <Avatar src={view.avatar} name={view.name} size={36} />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold flex items-center gap-2">
              <span className="truncate">{view.name} {t('youSuffix')}</span>
              {myTurn && <span data-testid="your-turn" className="px-2 py-0.5 rounded-full bg-yellow-400 text-slate-950 text-[10px] font-extrabold uppercase shrink-0">{t('yourTurn')}</span>}
              {view.dealer && <span data-testid="my-dealer-badge" className="px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[10px] font-extrabold uppercase shrink-0">{t('dealerBadge')}</span>}
              {view.eliminated && <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold uppercase shrink-0">{t('eliminatedBadge')}</span>}
              <TurnCountdown playerId={myId} />
            </div>
            <div className="text-[11px] text-slate-300">{t('cardsCount', { n: dealt ?? view.count })} • {t('scoreLabel')}: {view.score}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <EmotePicker />
          {myTurn && view.canDraw && (
            <button type="button" data-testid="draw-button" onClick={() => void actions.draw()} className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-slate-950 font-display font-bold text-xs shadow">
              <Icon name="layers" size={14} /><span>{t('drawCard')}</span>
            </button>
          )}
        </div>
      </div>
      {!dealing && view.stackTotal > 0 && (
        <div className="animate-pop max-w-md mx-auto mb-2 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-red-950/90 border border-red-400/60 shadow-xl" data-testid="stack-banner" role="alert">
          <div className="flex-1 min-w-0">
            <div className="font-display font-extrabold text-lg text-red-200 leading-tight">{t('stackIncomingTitle', { n: view.stackTotal })}</div>
            <div className="text-[11px] text-red-100/90">{t(view.stackType === 'wild4' ? 'stackIncomingWild4' : 'stackIncomingDraw2')}</div>
          </div>
          <button type="button" data-testid="take-penalty" onClick={() => void actions.acceptPenalty()} className="game-btn shrink-0 px-4 py-2 rounded-xl bg-red-500 hover:bg-red-400 text-white font-display font-extrabold text-sm">
            {t('takePenaltyBtn', { n: view.stackTotal })}
          </button>
        </div>
      )}
      <SelectionBar playLabel={n => t('playSelectedBtn', { n })} cancelLabel={t('cancelBtn')} hint={t('selectHint')} />
      <LocalHand />
    </div>
  );
}
