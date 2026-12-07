'use client';

import { useEffect, useRef, useState } from 'react';
import { useStore } from '@/store/createStore';
import { useT } from '@/localization';
import { audio } from '@/services/audio';
import { showToast } from '@/services/toast';
import { cooldownMs, emoteFeedStore, remainingCooldownMs, sendLocalEmote } from '@/services/emotes';
import { EMOTE_LIST } from './emoteArt';
import { EmoteThumb } from './EmoteFeed';
import { Icon } from '../shared/Icon';

/** Emote button with radial cooldown ring and a 4x3 picker popover (ported). */
export function EmotePicker() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const lastSend = useStore(emoteFeedStore, s => s.lastSendAt);
  const ringRef = useRef<SVGRectElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Cooldown ring: drives stroke-dashoffset directly (no React renders per frame).
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const ring = ringRef.current;
      if (!ring) return;
      const rem = remainingCooldownMs();
      if (rem <= 0) { ring.style.opacity = '0'; return; }
      ring.style.opacity = '1';
      ring.style.strokeDashoffset = String(100 * (1 - rem / cooldownMs()));
      raf = requestAnimationFrame(tick);
    };
    if (lastSend) raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lastSend]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('pointerdown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);

  const send = (id: (typeof EMOTE_LIST)[number]) => {
    const rem = remainingCooldownMs();
    if (rem > 0) { showToast(t('emoteCooldownWait', { s: (rem / 1000).toFixed(1) }), 'warn'); return; }
    if (sendLocalEmote(id)) setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-testid="emote-toggle"
        onClick={() => { audio.play('click'); setOpen(o => !o); }}
        className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-yellow-300 font-semibold text-xs border border-white/15 transition"
        title={t('emotesBtn')}
        aria-expanded={open}
      >
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
          <rect ref={ringRef} x="1.5" y="1.5" width="97" height="37" rx="11" fill="none" stroke="#fde047" strokeWidth="3" pathLength={100} strokeDasharray="100" strokeDashoffset="100" style={{ opacity: 0, transition: 'opacity 0.15s' }} />
        </svg>
        <Icon name="smile-plus" size={15} />
        <span className="hidden sm:inline">{t('emotesBtn')}</span>
      </button>
      {open && (
        <div className="emote-popover" role="dialog" aria-label={t('emotesTitle')}>
          <div className="flex items-center justify-between px-1 pb-2 mb-2 border-b border-white/10">
            <span className="text-xs font-display font-bold text-yellow-300">{t('emotesTitle')}</span>
            <button type="button" onClick={() => setOpen(false)} className="p-1 rounded-lg hover:bg-white/10 text-slate-400" aria-label={t('closeBtn')}><Icon name="x" size={13} /></button>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {EMOTE_LIST.map(id => (
              <button key={id} type="button" data-testid={`emote-${id}`} className="emote-pick-btn" title={t(`emote_${id}`)} onClick={() => send(id)}>
                <EmoteThumb id={id} size={34} />
                <span className="text-[9px] font-semibold text-slate-300 truncate max-w-full">{t(`emote_${id}`)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
