'use client';

import { useMemo } from 'react';
import { computeSeatLayout } from '@/engine';
import { useGameSelector, useViewportWidth } from '@/hooks/useGameView';
import { Seat } from './Seat';

/** Places opponents around the oval (local player is always at the bottom). */
export function SeatsLayer() {
  const width = useViewportWidth();
  const seating = useGameSelector((st, myId) => ({
    ids: st.players.map(p => p.id).join('|'),
    myIdx: Math.max(0, st.players.findIndex(p => p.id === myId))
  }));
  const seats = useMemo(() => {
    if (!seating) return [];
    const ids = seating.ids.split('|');
    return computeSeatLayout(ids.length, seating.myIdx, width).map(s => ({ id: ids[s.playerIndex], pos: { xPct: s.xPct, yPct: s.yPct, side: s.side } }));
  }, [seating, width]);

  // Crowded tables on phones: smaller seat cards so 8-10 players do not overlap.
  const n = seats.length + 1;
  const scale = width < 640 ? (n >= 9 ? 0.6 : n >= 7 ? 0.66 : null) : null;
  return (
    <div className="absolute inset-0" style={scale ? { ['--seat-scale' as string]: String(scale) } : undefined}>
      {seats.map(s => <Seat key={s.id} playerId={s.id} pos={s.pos} />)}
    </div>
  );
}
