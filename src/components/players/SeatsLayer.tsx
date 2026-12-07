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

  return (
    <div className="absolute inset-0">
      {seats.map(s => <Seat key={s.id} playerId={s.id} pos={s.pos} />)}
    </div>
  );
}
