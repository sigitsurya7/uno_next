'use client';

import { formatLogEvent, useLang, useT } from '@/localization';
import { useDealing, useGameSelector } from '@/hooks/useGameView';
import { Icon } from '../shared/Icon';
import { LangToggle, MuteToggle } from '../shared/ui';
import { ModeChips } from '../shared/ModeChips';
import type { LogEvent } from '@/engine';

export function TopHud({ onSettings, onLeave }: { onSettings: () => void; onLeave: () => void }) {
  const t = useT();
  const lang = useLang();
  const dealing = useDealing();
  const view = useGameSelector(st => ({ round: st.roundNumber, target: st.config.targetScore, event: st.lastEvent as LogEvent | null, intensity: st.config.intensity, stacking: st.config.stacking, kemarau: st.kemarauTurns }));
  if (!view) return null;
  const eventText = dealing ? t('dealingCards') : formatLogEvent(lang, view.event);

  return (
    <div className="relative z-30 flex items-center justify-between gap-2 px-3 sm:px-6 py-2 bg-black/55 border-b border-white/10">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="font-display font-extrabold text-xl text-yellow-400">UNO!</span>
        <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/10 text-emerald-200 font-semibold whitespace-nowrap">
          {t('roundLabel', { n: view.round })} • {t('targetShort', { t: view.target || t('singleRound') })}
        </span>
        <ModeChips config={{ intensity: view.intensity, stacking: view.stacking }} className="hidden sm:inline-flex" />
        {view.kemarau > 0 && (
          <span data-testid="kemarau-badge" className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-orange-600 text-yellow-100 whitespace-nowrap">{t('kemarauBadge', { n: view.kemarau })}</span>
        )}
      </div>
      <div className="hidden md:flex items-center gap-2 text-xs font-medium text-emerald-100/90 bg-black/35 px-4 py-1.5 rounded-full border border-white/10 min-w-0" aria-live="polite" data-testid="event-text">
        <Icon name="sparkles" size={13} className="text-yellow-300" />
        <span className="truncate">{eventText}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <LangToggle />
        <MuteToggle />
        <button type="button" onClick={onSettings} className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition" title={t('settingsBtn')} aria-label={t('settingsBtn')}>
          <Icon name="settings" size={16} />
        </button>
        <button type="button" data-testid="leave-game" onClick={onLeave} className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/35 text-red-200 text-xs font-bold">
          <Icon name="log-out" size={14} />
          <span className="hidden sm:inline">{t('leaveBtn')}</span>
        </button>
      </div>
      {/* Mobile event line */}
      <div className="md:hidden absolute left-0 right-0 top-full text-center text-[11px] text-emerald-100/90 py-1 bg-black/30 truncate px-3">{eventText}</div>
    </div>
  );
}
