'use client';

import { useT } from '@/localization';
import { useNav } from '@/hooks/useNav';
import { SettingsPanel } from '../settings/SettingsPanel';
import { BackButton, ScreenCard, ScreenTitle } from '../shared/ui';

export function SettingsScreen() {
  const t = useT();
  const nav = useNav();
  return (
    <ScreenCard wide>
      <div className="flex items-center justify-between mb-5">
        <BackButton onClick={() => nav('/')} />
        <span className="text-[11px] text-slate-500">{t('versionNote')}</span>
      </div>
      <ScreenTitle icon="settings">{t('settingsTitle')}</ScreenTitle>
      <SettingsPanel />
    </ScreenCard>
  );
}
