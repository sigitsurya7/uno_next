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
  const view = useGameSelector(st => ({ round: st.roundNumber, target: st.config.targetScore, event: st.lastEvent as LogEvent | null, intensity: st.config.intensity, stacking: st.config.stacking }));
  if (!view) return null;
  const eventText = dealing ? t('dealingCards') : formatLogEvent(lang, view.event);

  return (
    <div className="relative z-30 flex items-center justify-between gap-2 px-2.5 sm:px-6 py-2 bg-black/55 border-b border-white/10">
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        <span className="font-display font-extrabold text-lg sm:text-xl text-yellow-400 shrink-0">UNO!</span>
        <span className="text-[11px] sm:text-xs px-2 sm:px-2.5 py-0.5 rounded-full bg-white/10 text-emerald-200 font-semibold whitespace-nowrap truncate">
          {t('roundLabel', { n: view.round })}<span className="hidden sm:inline"> • {t('targetShort', { t: view.target || t('singleRound') })}</span>
        </span>
        <ModeChips config={{ intensity: view.intensity, stacking: view.stacking }} className="hidden sm:inline-flex" />
      </div>
      <div className="hidden md:flex items-center gap-2 text-xs font-medium text-emerald-100/90 bg-black/35 px-4 py-1.5 rounded-full border border-white/10 min-w-0" aria-live="polite" data-testid="event-text">
        <Icon name="sparkles" size={13} className="text-yellow-300" />
        <span className="truncate">{eventText}</span>
      </div>
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <LangToggle />
        <MuteToggle />
        <button type="button" onClick={onSettings} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition" title={t('settingsBtn')} aria-label={t('settingsBtn')}>
          <Icon name="settings" size={16} />
        </button>
        <button type="button" data-testid="leave-game" onClick={onLeave} className="h-9 min-w-9 flex items-center justify-center gap-1 px-2 sm:px-3 rounded-xl bg-red-500/20 hover:bg-red-500/35 text-red-200 text-xs font-bold" aria-label={t('leaveBtn')}>
          <Icon name="log-out" size={14} />
          <span className="hidden sm:inline">{t('leaveBtn')}</span>
        </button>
      </div>
      {/* Mobile event line */}
      <div className="md:hidden absolute left-0 right-0 top-full text-center text-[11px] text-emerald-100/90 py-1 bg-black/30 truncate px-3">{eventText}</div>
    </div>
  );
}
