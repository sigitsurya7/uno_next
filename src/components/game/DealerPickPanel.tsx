'use client';

import { useRef } from 'react';
import { DEALER_PICK_MS, type Card, type DealerPickState } from '@/engine';
import { useT } from '@/localization';
import { useCountdown } from '@/hooks/useCountdown';
import { useBusy, useGameSelector, useMyId } from '@/hooks/useGameView';
import { actions } from '@/services/gameSession';
import { audio } from '@/services/audio';
import { UnoCard } from '../cards/UnoCard';
import { Avatar } from '../shared/Avatar';

type PickPlayer = { id: string; name: string; avatar: string };

/**
 * First round: a row of face-down number cards. Everyone taps one; they are
 * flipped together and the highest card deals. Ties: only the tied players pick
 * again from the remaining cards. Bots pick after a short think.
 */
export function DealerPickPanel() {
  const t = useT();
  const myId = useMyId();
  const busy = useBusy();
  const barRef = useRef<HTMLDivElement>(null);
  const view = useGameSelector(
    st => (st.dealerPick ? { pick: st.dealerPick, players: st.players.map(p => ({ id: p.id, name: p.name, avatar: p.avatar })) } : null),
    (a, b) => a?.pick === b?.pick && a?.players.length === b?.players.length
  );
  const pick: DealerPickState | null = view?.pick ?? null;
  const secs = useCountdown(pick?.stage === 'pick' ? pick.deadline : null, DEALER_PICK_MS, barRef);
  if (!pick || !view) return null;

  const byId = new Map<string, PickPlayer>(view.players.map(p => [p.id, p]));
  const ownerOf = new Map<number, string>(Object.entries(pick.picks).map(([id, slot]) => [slot, id]));
  const isContender = pick.contenders.includes(myId);
  const myPick = pick.picks[myId];
  const canPick = pick.stage === 'pick' && isContender && myPick === undefined && !busy;
  const waiting = pick.contenders.filter(id => pick.picks[id] === undefined).map(id => (id === myId ? t('pickYou') : byId.get(id)?.name ?? ''));
  const revealing = pick.stage === 'reveal';
  const tieRound = pick.history.length > 0 && pick.stage === 'pick';

  // Reveal: the highest value among this round's picks.
  const picked = Object.entries(pick.picks).map(([id, slot]) => ({ id, card: pick.slots[slot] }));
  const top = revealing ? Math.max(...picked.map(p => p.card.value ?? -1)) : -1;
  const tied = revealing && !pick.winnerId ? picked.filter(p => p.card.value === top).map(p => (p.id === myId ? t('pickYou') : byId.get(p.id)?.name ?? '')) : [];

  let headline = t('pickTitle');
  if (revealing) headline = pick.winnerId ? t('pickDealer', { name: pick.winnerId === myId ? t('pickYou') : byId.get(pick.winnerId)?.name ?? '' }) : t('pickTie', { value: top, names: tied.join(', ') });
  else if (tieRound) headline = t('pickRetry');

  const choose = (slot: number) => {
    if (!canPick) return;
    audio.play('click');
    void actions.pickDealerCard(slot);
  };

  return (
    <div className="fixed inset-0 z-[44] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-0 sm:p-4" data-testid="dealer-pick" data-stage={pick.stage}>
      <div className="animate-pop w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl bg-slate-950/95 border-t-2 sm:border-2 border-yellow-400/60 shadow-2xl px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] max-h-[92vh] overflow-y-auto">
        <h3 className={`font-display font-extrabold text-xl sm:text-2xl leading-tight ${revealing && pick.winnerId ? 'text-emerald-300' : 'text-yellow-300'}`} data-testid="pick-headline">{headline}</h3>
        {!revealing && <p className="text-xs sm:text-sm text-slate-300 mt-1">{t('pickSub')}</p>}

        {!revealing && (
          <div className="flex items-center gap-3 mt-3">
            <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
              <div ref={barRef} className={`h-full origin-left ${secs <= 3 ? 'bg-red-500' : 'bg-yellow-400'}`} style={{ transform: 'scaleX(1)' }} />
            </div>
            <span className="text-sm font-mono font-bold text-white w-10 text-right">{t('timeLeft', { s: secs })}</span>
          </div>
        )}

        <div
          className={`grid ${pick.slots.length > 10 ? 'grid-cols-5 gap-1.5' : 'grid-cols-4 gap-2.5'} sm:grid-cols-7 sm:gap-3 mt-4 justify-items-center`}
          style={pick.slots.length > 10 ? { ['--card-w' as string]: '50px', ['--card-h' as string]: '75px' } : { ['--card-w' as string]: '58px', ['--card-h' as string]: '87px' }}
        >
          {pick.slots.map((card, i) => {
            if (pick.used.includes(i)) return null;
            const owner = ownerOf.get(i);
            const ownerP = owner ? byId.get(owner) : null;
            const mine = owner === myId;
            const shown = revealing && owner && card.value !== null;
            const winner = revealing && owner && owner === pick.winnerId;
            return (
              <button
                key={card.id}
                type="button"
                data-testid={`pick-slot-${i}`}
                data-owner={owner ?? ''}
                disabled={!canPick || !!owner}
                onClick={() => choose(i)}
                aria-label={ownerP ? ownerP.name : t('pickTapHint')}
                className={`relative flex flex-col items-center gap-1 rounded-2xl p-1 transition ${canPick && !owner ? 'hover:-translate-y-1 active:scale-95 cursor-pointer' : 'cursor-default'} ${mine ? 'ring-2 ring-yellow-400 bg-yellow-400/10' : ''} ${winner ? 'ring-2 ring-emerald-400 bg-emerald-400/15' : ''} ${!owner && !canPick ? 'opacity-60' : ''}`}
              >
                <div className={shown ? 'animate-pop' : ''}>
                  <UnoCard card={shown ? (card as Card) : null} />
                </div>
                <span className={`min-h-[18px] max-w-[72px] truncate text-[10px] font-bold ${mine ? 'text-yellow-300' : 'text-slate-200'}`}>
                  {ownerP ? (mine ? t('pickYou') : ownerP.name) : ''}
                </span>
                {ownerP && !mine && (
                  <span className="absolute -top-1 -right-1"><Avatar src={ownerP.avatar} name={ownerP.name} size={20} /></span>
                )}
              </button>
            );
          })}
        </div>

        {!revealing && (
          <div className="mt-3 text-xs text-slate-300 space-y-0.5" data-testid="pick-status">
            <div className="font-bold text-white">
              {canPick ? t('pickTapHint') : myPick !== undefined ? t('pickYouPicked') : waiting.length ? t('pickWaiting', { names: waiting.join(', ') }) : ''}
            </div>
            {canPick && waiting.length > 1 && <div>{t('pickWaiting', { names: waiting.filter(n => n !== t('pickYou')).join(', ') })}</div>}
            <div className="text-slate-400">{t('pickAutoNote')}</div>
          </div>
        )}
      </div>
    </div>
  );
}
