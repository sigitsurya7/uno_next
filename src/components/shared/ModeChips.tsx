'use client';

import type { GameConfig } from '@/engine';
import { useT } from '@/localization';

/** Small chips for non-default rules (penalty mode, stacking). */
export function ModeChips({ config, className = '' }: { config: Pick<GameConfig, 'intensity' | 'stacking'>; className?: string }) {
  const t = useT();
  if (config.intensity === 'normal' && !config.stacking) return null;
  return (
    <span className={`items-center gap-1.5 ${className || 'inline-flex'}`} data-testid="mode-chips">
      {config.intensity !== 'normal' && (
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${config.intensity === 'superExtreme' ? 'bg-fuchsia-600 text-white' : 'bg-red-600 text-yellow-200'}`}>
          {t(config.intensity === 'superExtreme' ? 'intensityShortSuper' : 'intensityShortExtreme')}
        </span>
      )}
      {config.stacking && <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-sky-600 text-white">{t('stackingLabel')}</span>}
    </span>
  );
}
