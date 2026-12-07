'use client';

import { useState, type ReactNode } from 'react';
import { setLang, settingsStore, updateSettings, type AnimationIntensity, type CardSpeed } from '@/store/appStores';
import { useStore } from '@/store/createStore';
import { useLang, useT, type TranslationKey } from '@/localization';
import { runEngineSelfTests, type SelfTestResult } from '@/engine/selfTests';
import { audio } from '@/services/audio';
import { Icon } from '../shared/Icon';
import { Toggle, inputClass } from '../shared/ui';

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block py-1.5">
      <span className="flex justify-between text-sm font-semibold text-slate-200 mb-1"><span>{label}</span><span className="text-slate-400 font-mono">{Math.round(value * 100)}%</span></span>
      <input type="range" min={0} max={1} step={0.05} value={value} onChange={e => onChange(Number(e.target.value))} className="w-full accent-yellow-400" />
    </label>
  );
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="py-1.5">
      <div className="text-sm font-semibold text-slate-200 mb-1.5">{label}</div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label={label}>
        {options.map(o => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
            className={`px-2 py-1.5 rounded-xl text-xs font-bold border transition ${value === o.value ? 'bg-yellow-400 text-slate-950 border-yellow-300' : 'bg-slate-950 text-slate-300 border-white/15 hover:bg-white/10'}`}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-slate-950/50 border border-white/10 p-4">
      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">{title}</h3>
      {children}
    </section>
  );
}

const RULES: TranslationKey[] = ['rule1', 'rule2', 'rule3', 'rule4', 'rule5', 'rule6', 'rule7', 'rule8', 'rule9', 'rule10', 'rule11'];

/** Used by the Settings screen and the in-game settings modal (showQa only on the screen). */
export function SettingsPanel({ showQa = true }: { showQa?: boolean }) {
  const t = useT();
  const lang = useLang();
  const s = useStore(settingsStore, x => x);
  const [results, setResults] = useState<SelfTestResult[] | null>(null);

  return (
    <div className="space-y-3">
      <Section title={t('languageLabel')}>
        <Segmented value={lang} onChange={v => setLang(v)} label={t('languageLabel')} options={[{ value: 'en', label: 'English' }, { value: 'id', label: 'Bahasa Indonesia' }]} />
      </Section>

      <Section title={t('audioSection')}>
        <Slider label={t('masterVol')} value={s.masterVolume} onChange={v => updateSettings({ masterVolume: v })} />
        <Slider label={t('sfxVol')} value={s.sfxVolume} onChange={v => updateSettings({ sfxVolume: v })} />
        <Slider label={t('musicVol')} value={s.musicVolume} onChange={v => { updateSettings({ musicVolume: v }); audio.unlock(); }} />
        <Toggle label={t('muteAll')} checked={s.muted} onChange={v => updateSettings({ muted: v })} />
      </Section>

      <Section title={t('animIntensity')}>
        <Segmented<AnimationIntensity> label={t('animIntensity')} value={s.animationIntensity} onChange={v => updateSettings({ animationIntensity: v })}
          options={[{ value: 'minimal', label: t('intensityMinimal') }, { value: 'balanced', label: t('intensityBalanced') }, { value: 'full', label: t('intensityFull') }]} />
        <Segmented<CardSpeed> label={t('cardSpeed')} value={s.cardSpeed} onChange={v => updateSettings({ cardSpeed: v })}
          options={[{ value: 'slow', label: t('speedSlow') }, { value: 'normal', label: t('speedNormal') }, { value: 'fast', label: t('speedFast') }, { value: 'instant', label: t('speedInstant') }]} />
        <Toggle label={t('gameplayAnims')} checked={s.gameplayAnimations} onChange={v => updateSettings({ gameplayAnimations: v })} />
        <Toggle label={t('reduceMotion')} checked={s.reduceMotion} onChange={v => updateSettings({ reduceMotion: v })} />
        <Toggle label={t('autoSortHand')} checked={s.autoSortHand} onChange={v => updateSettings({ autoSortHand: v })} />
      </Section>

      <Section title={t('emotesTitle')}>
        <Toggle label={t('showEmotesLabel')} checked={s.showEmotes} onChange={v => updateSettings({ showEmotes: v })} />
        <Toggle label={t('showEmoteFeedLabel')} checked={s.showEmoteFeed} onChange={v => updateSettings({ showEmoteFeed: v })} />
        <label className="flex items-center justify-between gap-3 py-1.5">
          <span className="text-sm font-semibold text-slate-200">{t('emoteCooldownLabel')}</span>
          <select value={s.emoteCooldown} onChange={e => updateSettings({ emoteCooldown: Number(e.target.value) })} className={`${inputClass} !w-28`}>
            {[500, 1000, 2000, 3000, 5000].map(ms => <option key={ms} value={ms}>{t('cooldownOption', { s: ms / 1000 })}</option>)}
          </select>
        </label>
      </Section>

      <Section title={t('rulesTitle')}>
        <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-300 leading-relaxed">
          {RULES.map(k => <li key={k}>{t(k)}</li>)}
        </ol>
      </Section>

      {showQa && (
        <Section title={t('qaSectionTitle')}>
          <button type="button" data-testid="run-qa" onClick={() => { audio.play('click'); setResults(runEngineSelfTests()); }}
            className="game-btn flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-500 text-white text-xs font-bold">
            <Icon name="flask" size={14} />{t('runTestsBtn')}
          </button>
          {results && (
            <div className="mt-3" data-testid="qa-results">
              <div className="text-sm font-bold mb-2 text-emerald-300">{t('testsPassedSummary', { pass: results.filter(r => r.pass).length, total: results.length })}</div>
              <ul className="space-y-1 max-h-64 overflow-y-auto pr-1">
                {results.map(r => (
                  <li key={r.name} className="flex items-start gap-2 text-[11px]">
                    <Icon name={r.pass ? 'check-circle' : 'alert-triangle'} size={13} className={r.pass ? 'text-emerald-400 mt-0.5' : 'text-red-400 mt-0.5'} />
                    <span className="text-slate-300">{r.name}{r.pass ? '' : ` — ${r.detail}`}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>
      )}
    </div>
  );
}
