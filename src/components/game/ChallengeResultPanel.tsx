'use client';

import { useEffect, useState } from 'react';
import { CHALLENGE_PANEL_MS, INTENSITY, penaltyOf, type ChallengeResult } from '@/engine';
import { colorName, useLang, useT } from '@/localization';
import { useGameSelector, useMyId } from '@/hooks/useGameView';
import { UnoCard } from '../cards/UnoCard';
import { Icon } from '../shared/Icon';

/**
 * Explains a Wild +4 challenge to everyone at the table: who was right, why,
 * and who draws how many cards. When the bluff is caught, the cards of the old
 * color are shown as proof (only those, not the whole hand).
 */
export function ChallengeResultPanel() {
  const t = useT();
  const lang = useLang();
  const myId = useMyId();
  const view = useGameSelector(
    st => ({ result: st.lastChallenge, players: st.players, config: st.config }),
    (a, b) => a.result?.key === b.result?.key
  );
  const [closedKey, setClosedKey] = useState<number | null>(null);
  const result: ChallengeResult | null = view?.result ?? null;

  useEffect(() => {
    if (!result) return;
    const key = result.key;
    const timer = setTimeout(() => setClosedKey(key), CHALLENGE_PANEL_MS + 400);
    return () => clearTimeout(timer);
  }, [result]);

  if (!view || !result || closedKey === result.key) return null;
  const name = (id: string) => (id === myId ? t('pickYou') : view.players.find(p => p.id === id)?.name ?? '');
  const actor = name(result.actorId);
  const challenger = name(result.challengerId);
  const color = colorName(lang, result.previousColor);
  const w4 = penaltyOf(view.config, 'wild4');
  const extra = INTENSITY[view.config.intensity].draw2;

  const personal = result.success
    ? result.challengerId === myId ? t('challengeYouWin') : result.actorId === myId ? t('challengeYouLose') : null
    : result.challengerId === myId ? t('challengeYouFailed') : result.actorId === myId ? t('challengeYouSafe') : null;
  const body = result.success
    ? t('challengeCaughtBody', { actor, color, n: result.penalty })
    : t('challengeFailedBody', { actor, color, challenger, n: result.penalty, w4, extra });

  return (
    <div className="fixed inset-x-0 top-14 sm:top-20 z-[64] flex justify-center px-3 pointer-events-none">
      <button
        type="button"
        data-testid="challenge-result"
        data-success={result.success ? 'yes' : 'no'}
        onClick={() => setClosedKey(result.key)}
        className={`pointer-events-auto animate-pop w-full max-w-md text-left rounded-3xl border-2 shadow-2xl px-4 py-3.5 ${result.success ? 'bg-emerald-950/95 border-emerald-400/70' : 'bg-red-950/95 border-red-400/70'}`}
      >
        <div className="flex items-center gap-2">
          <Icon name="shield-alert" size={18} className={result.success ? 'text-emerald-300' : 'text-red-300'} />
          <span className={`font-display font-extrabold text-lg ${result.success ? 'text-emerald-200' : 'text-red-200'}`}>
            {result.success ? t('challengeCaughtTitle') : t('challengeFailedTitle')}
          </span>
          <span className="ml-auto shrink-0 px-2.5 py-0.5 rounded-full bg-black/40 text-white font-mono font-extrabold text-sm">
            {name(result.penalizedId)} +{result.penalty}
          </span>
        </div>
        {personal && <div className="mt-1 text-sm font-bold text-yellow-200">{personal}</div>}
        <p className="mt-1.5 text-[13px] leading-snug text-slate-100">{body}</p>
        {result.success && result.evidence.length > 0 && (
          <div className="mt-2.5">
            <div className="text-[11px] font-bold text-emerald-200/90 mb-1">{t('challengeProof', { actor, color })}</div>
            <div className="flex gap-1.5 flex-wrap" style={{ ['--card-w' as string]: '40px', ['--card-h' as string]: '60px' }}>
              {result.evidence.slice(0, 6).map(c => <UnoCard key={c.id} card={c} />)}
              {result.evidence.length > 6 && <span className="self-center text-xs font-bold text-emerald-100">+{result.evidence.length - 6}</span>}
            </div>
          </div>
        )}
        <div className="mt-2 text-[10px] text-slate-400">{t('tapToClose')}</div>
      </button>
    </div>
  );
}
