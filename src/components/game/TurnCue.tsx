'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/localization';
import { useDealing, useGameSelector, isMyTurnToPlay } from '@/hooks/useGameView';

/**
 * A short, unmissable "Your turn!" cue (with a light vibration on phones) every
 * time the turn comes back to the local player.
 */
export function TurnCue() {
  const t = useT();
  const dealing = useDealing();
  const mine = useGameSelector((st, id) => !st.quiz && !st.dealerPick && isMyTurnToPlay(st, id) ? st.version : null);
  const wasMine = useRef(false);
  const [shownAt, setShownAt] = useState<number | null>(null);

  useEffect(() => {
    const now = !dealing && mine !== null;
    if (now && !wasMine.current) {
      setShownAt(Date.now());
      try { navigator.vibrate?.(40); } catch { /* not supported */ }
    }
    wasMine.current = now;
  }, [mine, dealing]);

  useEffect(() => {
    if (shownAt === null) return;
    const timer = setTimeout(() => setShownAt(null), 1500);
    return () => clearTimeout(timer);
  }, [shownAt]);

  if (shownAt === null) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 z-[35] flex justify-center" style={{ bottom: 'calc(var(--card-h) + 96px)' }} data-testid="turn-cue">
      <span key={shownAt} className="animate-pop px-5 py-2 rounded-full bg-yellow-400 text-slate-950 font-display font-extrabold text-lg shadow-2xl ring-4 ring-yellow-300/30">
        {t('yourTurnCue')}
      </span>
    </div>
  );
}
