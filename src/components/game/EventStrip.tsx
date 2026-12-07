'use client';

import type { NusantaraEvent } from '@/engine';
import { useT } from '@/localization';
import type { TranslationKey } from '@/localization/en';
import { useDealing, useGameSelector } from '@/hooks/useGameView';
import { Icon } from '../shared/Icon';

const TONE: Record<NusantaraEvent, string> = {
  gempa: 'bg-amber-950/90 border-amber-500/70 text-amber-100',
  banjir: 'bg-sky-950/90 border-sky-400/70 text-sky-100',
  mudik: 'bg-violet-950/90 border-violet-400/70 text-violet-100',
  pasarMalam: 'bg-fuchsia-950/90 border-fuchsia-400/70 text-fuchsia-100',
  kemarau: 'bg-orange-950/90 border-orange-400/80 text-orange-100'
};

/**
 * What the Nusantara event system is doing right now: the running event with its
 * rule and turns left, or a quiet countdown to the next one (every 4 laps).
 */
export function EventStrip() {
  const t = useT();
  const dealing = useDealing();
  const view = useGameSelector(st => {
    const laps = Math.max(1, st.players.filter(p => !p.eliminated).length);
    return {
      on: st.config.events && !st.dealerPick && st.phase !== 'round_over' && st.phase !== 'match_over',
      event: st.activeEvent?.event ?? null,
      left: st.activeEvent?.turnsLeft ?? 0,
      nextLaps: Math.ceil(st.eventCountdown / laps)
    };
  });
  if (!view?.on || dealing) return null;

  if (!view.event) {
    return (
      <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-2 z-20 whitespace-nowrap" data-testid="event-next">
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/45 border border-white/10 text-[10px] sm:text-[11px] font-semibold text-emerald-100/90">
          <Icon name="sparkles" size={11} className="text-yellow-300" />
          {view.nextLaps <= 1 ? t('eventNextSoon') : t('eventNextIn', { n: view.nextLaps })}
        </span>
      </div>
    );
  }

  return (
    <div className="absolute left-1/2 -translate-x-1/2 bottom-2 z-20 w-[min(94vw,520px)]" data-testid="event-active" data-event={view.event} role="status">
      <div className={`animate-pop flex items-start gap-2.5 rounded-2xl border-2 px-3 py-2 shadow-xl ${TONE[view.event]}`}>
        <Icon name="sparkles" size={16} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-display font-extrabold text-sm uppercase tracking-wide">{t(`event_${view.event}` as TranslationKey)}</span>
            <span className="ml-auto shrink-0 px-2 py-0.5 rounded-full bg-black/35 text-[10px] font-extrabold">{t('eventActiveTurns', { n: view.left })}</span>
          </div>
          <p className="text-[11px] sm:text-xs leading-snug opacity-95">{t(`eventRule_${view.event}` as TranslationKey)}</p>
        </div>
      </div>
    </div>
  );
}
