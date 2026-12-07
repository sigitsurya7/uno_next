'use client';

import { useStore } from '@/store/createStore';
import { netStore } from '@/services/multiplayer';
import { useT } from '@/localization';
import { Icon } from './Icon';

/** Tells players whether lobbies are online (any device) or same-browser only. */
export function NetNote() {
  const t = useT();
  const net = useStore(netStore, s => s);
  const online = net.backend === 'online';
  return (
    <p className="mt-4 text-[11px] leading-relaxed flex items-start gap-1.5 text-slate-400" data-testid="net-note" data-backend={net.backend}>
      <Icon name={online ? (net.connected ? 'globe' : 'wifi-off') : 'users'} size={13} className={online ? (net.connected ? 'text-emerald-300 mt-0.5' : 'text-amber-300 mt-0.5') : 'mt-0.5'} />
      <span>{net.backend === 'connecting' ? t('netConnecting') : online ? (net.connected ? t('netOnline') : t('netReconnecting')) : t('sameBrowserNote')}</span>
    </p>
  );
}
