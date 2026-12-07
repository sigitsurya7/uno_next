'use client';

import { actingPlayerId, rulesOf } from '@/engine';
import { useCountdown } from '@/hooks/useCountdown';
import { useGameSelector } from '@/hooks/useGameView';
import { useDealing } from '@/hooks/useGameView';

/** Extreme turn timer chip, shown on the player who must act. */
export function TurnCountdown({ playerId, className = '' }: { playerId: string; className?: string }) {
  const dealing = useDealing();
  const view = useGameSelector(st => ({
    deadline: !st.quiz && actingPlayerId(st) === playerId ? st.turnDeadline : null,
    total: rulesOf(st.config).turnTimerMs ?? 15_000
  }));
  const secs = useCountdown(view?.deadline ?? null, view?.total ?? 15_000);
  if (!view?.deadline || dealing) return null;
  const urgent = secs <= 3;
  return (
    <span data-testid="turn-countdown" className={`inline-flex items-center justify-center min-w-[30px] h-[22px] px-1.5 rounded-full text-[11px] font-mono font-extrabold shadow ${urgent ? 'bg-red-600 text-white animate-pulse' : 'bg-yellow-400 text-slate-950'} ${className}`}>
      {secs}s
    </span>
  );
}
