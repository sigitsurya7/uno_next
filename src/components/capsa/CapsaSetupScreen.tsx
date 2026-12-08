'use client';

import { useState } from 'react';
import { useT, type TranslationKey } from '@/localization';
import { useNav } from '@/hooks/useNav';
import { audio } from '@/services/audio';
import { startCapsa } from '@/games/capsa/session';
import { Icon } from '../shared/Icon';
import { LangToggle } from '../shared/ui';

export function CapsaSetupScreen() {
  const t = useT();
  const nav = useNav();
  const [players, setPlayers] = useState(4);
  const start = () => {
    audio.play('click');
    startCapsa(players);
    nav('/capsa/play');
  };
  return (
    <div className="flex-1 w-full max-w-xl mx-auto px-4 py-6 flex flex-col gap-5">
      <header className="flex items-center justify-between">
        <button type="button" onClick={() => nav('/')} className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 flex items-center gap-1.5 text-sm font-bold" aria-label={t('capsaMenu')}>
          <Icon name="arrow-left" size={16} /> {t('capsaMenu')}
        </button>
        <LangToggle />
      </header>
      <div>
        <h1 className="font-display font-extrabold text-3xl text-cyan-300">{t('capsaTitle')}</h1>
        <p className="text-sm text-slate-300 mt-1">{t('capsaChipsNote')}</p>
      </div>
      <div className="rounded-3xl bg-black/35 border border-white/10 p-4">
        <div className="text-sm font-bold mb-2">{t('capsaPlayers')}</div>
        <div className="grid grid-cols-3 gap-2">
          {[2, 3, 4].map(n => (
            <button key={n} type="button" data-testid={`capsa-players-${n}`} onClick={() => setPlayers(n)}
              className={`h-12 rounded-2xl font-display font-extrabold text-lg border-2 transition ${players === n ? 'bg-cyan-400 text-slate-950 border-cyan-200' : 'bg-white/5 border-white/15 text-white'}`}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="rounded-3xl bg-black/35 border border-white/10 p-4">
        <div className="text-sm font-bold mb-2">{t('capsaRulesTitle')}</div>
        <ol className="list-decimal pl-5 space-y-1.5 text-[13px] text-slate-200">
          {(['capsaRule1', 'capsaRule2', 'capsaRule3', 'capsaRule4', 'capsaRule5'] as TranslationKey[]).map(k => <li key={k}>{t(k)}</li>)}
        </ol>
      </div>
      <button type="button" data-testid="capsa-start" onClick={start}
        className="game-btn h-14 rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 font-display font-extrabold text-lg shadow-xl">
        {t('capsaStart')}
      </button>
    </div>
  );
}
