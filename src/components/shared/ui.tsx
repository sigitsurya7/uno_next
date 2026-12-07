'use client';

import { useEffect, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { setLang, settingsStore, updateSettings } from '@/store/appStores';
import { useStore } from '@/store/createStore';
import { useLang, useT } from '@/localization';
import { audio } from '@/services/audio';
import { toastStore, type ToastType } from '@/services/toast';

export function LangToggle() {
  const lang = useLang();
  const t = useT();
  return (
    <button
      type="button"
      data-testid="lang-toggle"
      onClick={() => { audio.play('click'); setLang(lang === 'id' ? 'en' : 'id'); }}
      className="h-9 flex items-center gap-1.5 px-2 sm:px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-emerald-100 border border-white/15 transition"
      title={t('switchLanguage')}
      aria-label={t('switchLanguage')}
    >
      <Icon name="globe" size={14} />
      <span>{lang.toUpperCase()}</span>
    </button>
  );
}

export function MuteToggle() {
  const muted = useStore(settingsStore, s => s.muted);
  const t = useT();
  return (
    <button
      type="button"
      onClick={() => updateSettings({ muted: !muted })}
      className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition"
      title={t('audioToggle')}
      aria-label={t('audioToggle')}
      aria-pressed={muted}
    >
      <Icon name={muted ? 'volume-x' : 'volume-2'} size={16} />
    </button>
  );
}

export function BackButton({ onClick }: { onClick: () => void }) {
  const t = useT();
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-white">
      <Icon name="arrow-left" size={16} />
      <span>{t('backToMenu')}</span>
    </button>
  );
}

export function ScreenCard({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className={`animate-pop w-full ${wide ? 'max-w-2xl' : 'max-w-xl'} rounded-3xl bg-slate-900/90 border border-white/15 p-6 sm:p-7 shadow-2xl`}>
        {children}
      </div>
    </div>
  );
}

export function ScreenTitle({ icon, children, tone = 'text-yellow-300' }: { icon: IconName; children: ReactNode; tone?: string }) {
  return (
    <h2 className={`font-display font-bold text-2xl ${tone} mb-5 flex items-center gap-2`}>
      <Icon name={icon} size={24} />
      <span>{children}</span>
    </h2>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-slate-300 mb-1">{label}</span>
      {children}
    </label>
  );
}

export const inputClass = 'w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm font-semibold text-white focus:outline-none focus:border-yellow-400';

/** Accessible modal: rendered in place, traps nothing fancy but closes on Escape when allowed. */
/**
 * Dialog. On phones it is a bottom sheet; with `dock` it floats just above the
 * player's hand instead, so the hand stays visible (choosing a color, etc.).
 */
export function Modal({ children, onClose, labelledBy, dock = false }: { children: ReactNode; onClose?: () => void; labelledBy?: string; dock?: boolean }) {
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 ${dock ? 'bg-black/35' : 'bg-black/70'}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
      {/* Phones: a bottom sheet within thumb reach (or docked above the hand); larger screens: a centered dialog. */}
      <div
        className={`animate-sheet w-full sm:max-w-md bg-slate-900/95 border-white/15 shadow-2xl overflow-y-auto sm:rounded-3xl sm:border sm:p-6 ${dock
          ? 'dock-sheet mx-3 rounded-3xl border px-4 py-4 max-h-[60vh]'
          : 'rounded-t-3xl border-t px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[88vh] sm:max-h-[92vh]'}`}
      >
        {children}
      </div>
    </div>
  );
}

const TOAST_STYLE: Record<ToastType, string> = {
  info: 'bg-slate-900/95 border-emerald-400/40 text-emerald-100',
  success: 'bg-emerald-950/95 border-emerald-400/70 text-emerald-200',
  warn: 'bg-amber-950/95 border-amber-400/70 text-amber-200',
  error: 'bg-red-950/95 border-red-400/70 text-red-200'
};
const TOAST_ICON: Record<ToastType, IconName> = { info: 'sparkles', success: 'check-circle', warn: 'shield-alert', error: 'alert-triangle' };

export function Toasts() {
  const toasts = useStore(toastStore, s => s.toasts);
  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[70] flex flex-col items-center gap-2 pointer-events-none w-full max-w-md px-4" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} role="status" className={`animate-pop flex items-center gap-2 px-4 py-2.5 rounded-2xl border shadow-2xl text-xs sm:text-sm font-semibold ${TOAST_STYLE[t.type]}`}>
          <Icon name={TOAST_ICON[t.type]} size={16} />
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
      <span className="text-sm font-semibold text-slate-200">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full transition-colors ${checked ? 'bg-emerald-500' : 'bg-slate-700'}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </button>
    </label>
  );
}
