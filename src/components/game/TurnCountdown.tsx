'use client';

import { actingPlayerId, turnTimerFor } from '@/engine';
import { useCountdown } from '@/hooks/useCountdown';
import { useGameSelector } from '@/hooks/useGameView';
import { useDealing } from '@/hooks/useGameView';

/** Extreme turn timer chip, shown on the player who must act. */
export function TurnCountdown({ playerId, className = '' }: { playerId: string; className?: string }) {
  const dealing = useDealing();
  const view = useGameSelector(st => ({
    deadline: !st.quiz && !st.dealerPick && actingPlayerId(st) === playerId ? st.turnDeadline : null,
    total: turnTimerFor(st) ?? 15_000
  }));
  const secs = useCountdown(view?.deadline ?? null, view?.total ?? 15_000);
  if (!view?.deadline || dealing) return null;
  // The clock includes a short grace for animations; never show more than the turn's length.
  const shown = Math.min(secs, Math.round((view.total ?? 15_000) / 1000));
  const urgent = shown <= 3;
  return (
    <span data-testid="turn-countdown" className={`inline-flex items-center justify-center min-w-[30px] h-[22px] px-1.5 rounded-full text-[11px] font-mono font-extrabold shadow ${urgent ? 'bg-red-600 text-white animate-pulse' : 'bg-yellow-400 text-slate-950'} ${className}`}>
      {shown}s
    </span>
  );
}
