'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { nowMs } from '@/services/clock';

/**
 * Seconds left until `deadline` (ms epoch, server clock), re-rendering only when
 * the whole-second value changes. Optionally drives a progress element directly
 * (scaleX) from requestAnimationFrame so the bar is smooth without React renders.
 */
export function useCountdown(deadline: number | null, totalMs: number, barRef?: RefObject<HTMLElement | null>): number {
  const [secs, setSecs] = useState(() => (deadline ? Math.max(0, Math.ceil((deadline - nowMs()) / 1000)) : 0));
  const last = useRef(secs);
  useEffect(() => {
    if (!deadline) return;
    let raf = 0;
    const tick = () => {
      const left = Math.max(0, deadline - nowMs());
      const s = Math.ceil(left / 1000);
      if (s !== last.current) { last.current = s; setSecs(s); }
      if (barRef?.current) barRef.current.style.transform = `scaleX(${Math.min(1, left / totalMs)})`;
      if (left > 0) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [deadline, totalMs, barRef]);
  return deadline ? secs : 0;
}
