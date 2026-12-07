'use client';

import { useStore } from '@/store/createStore';
import { cardLabel, useLang, useT } from '@/localization';
import { favoriteCardKey, resetStats, statsStore } from '@/services/stats';
import { showToast } from '@/services/toast';
import { audio } from '@/services/audio';
import { useNav } from '@/hooks/useNav';
import type { Card, CardColorOrWild, CardType } from '@/engine';
import { Icon } from '../shared/Icon';
import { BackButton, LangToggle, ScreenCard, ScreenTitle } from '../shared/ui';

function keyToCard(key: string): Card | null {
  const [color, type, value] = key.split(':');
  if (!color || !type) return null;
  return { id: key, color: color as CardColorOrWild, type: type as CardType, value: value !== undefined ? Number(value) : null };
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="p-3 rounded-2xl bg-slate-950/70 border border-white/10">
      <div className="text-[11px] text-slate-400 font-semibold">{label}</div>
      <div className="font-display font-bold text-xl text-white mt-0.5 truncate">{value}</div>
    </div>
  );
}

export function StatsScreen() {
  const t = useT();
  const lang = useLang();
  const nav = useNav();
  const s = useStore(statsStore, x => x);
  const lost = s.matchesPlayed - s.matchesWon;
  const rate = s.matchesPlayed ? Math.round((s.matchesWon / s.matchesPlayed) * 100) : 0;
  const favKey = favoriteCardKey(s);
  const fav = favKey ? keyToCard(favKey) : null;

  return (
    <ScreenCard wide>
      <div className="flex items-center justify-between mb-5">
        <BackButton onClick={() => nav('/')} />
        <LangToggle />
      </div>
      <ScreenTitle icon="bar-chart-3" tone="text-violet-300">{t('statsTitle')}</ScreenTitle>

      <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">{t('statMatchesTitle')}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4" data-testid="stats-matches">
        <Stat label={t('statPlayed')} value={s.matchesPlayed} />
        <Stat label={t('statWon')} value={s.matchesWon} />
        <Stat label={t('statLost')} value={lost} />
        <Stat label={t('statWinRate')} value={`${rate}%`} />
      </div>
      <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">{t('statRoundsTitle')}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5" data-testid="stats-rounds">
        <Stat label={t('statRounds')} value={s.roundsPlayed} />
        <Stat label={t('statRoundsWon')} value={s.roundsWon} />
        <Stat label={t('statTotalPts')} value={s.totalPoints} />
        <Stat label={t('statBestRound')} value={s.bestRoundPoints} />
      </div>
      <div className="mb-5"><Stat label={t('statFavCard')} value={fav ? cardLabel(lang, fav) : '—'} /></div>

      <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">{t('recentMatchesTitle')}</div>
      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1 mb-5">
        {s.history.length ? s.history.map((h, i) => (
          <div key={`${h.date}_${i}`} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/60 border border-white/10 text-xs">
            <span className={`font-bold flex items-center gap-1.5 ${h.won ? 'text-emerald-300' : 'text-red-300'}`}>
              <Icon name={h.won ? 'trophy' : 'x'} size={13} />{h.won ? t('historyWon') : t('historyLost')}
            </span>
            <span className="text-slate-300">{t(h.mode === 'online' ? 'modeOnline' : 'modeBots')} • {t('historyOpponents', { n: h.opponents })}</span>
            <span className="text-slate-400">{new Date(h.date).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US')}</span>
          </div>
        )) : <div className="p-4 rounded-2xl bg-slate-950/50 text-xs text-slate-400 text-center">{t('noMatchesYet')}</div>}
      </div>

      <button type="button" onClick={() => { audio.play('click'); resetStats(); showToast(t('statsCleared'), 'success'); }} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/35 text-red-200 text-xs font-bold">
        <Icon name="trash-2" size={14} />{t('resetStatsBtn')}
      </button>
    </ScreenCard>
  );
}
