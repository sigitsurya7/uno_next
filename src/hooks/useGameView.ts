'use client';

import { useEffect, useState } from 'react';
import { actingPlayerId, type GameState } from '@/engine';
import { profileStore } from '@/store/appStores';
import { shallowEqual, useStore } from '@/store/createStore';
import { gameStore, visualStore } from '@/store/gameStores';
import { canControlRounds, isAuthority } from '@/services/gameSession';

/** Narrow selectors so each table component re-renders only for its own data. */
export function useGameSelector<S>(sel: (st: GameState, myId: string) => S, equal: (a: S, b: S) => boolean = shallowEqual): S | null {
  const myId = useStore(profileStore, p => p.id);
  return useStore(gameStore, s => (s.state ? sel(s.state, myId) : null), (a, b) => (a === null || b === null ? a === b : equal(a, b)));
}

export function useMyId(): string {
  return useStore(profileStore, p => p.id);
}

export function useDealing(): boolean {
  return useStore(visualStore, v => v.dealing !== null);
}

export function useBusy(): boolean {
  return useStore(visualStore, v => v.busy);
}

export function useIsAuthority(): boolean {
  // Re-evaluated when the game store changes (host changes publish a new snapshot).
  return useStore(gameStore, () => isAuthority());
}

export function useCanControlRounds(): boolean {
  return useStore(gameStore, () => canControlRounds());
}

export function isMyTurnToPlay(st: GameState, myId: string): boolean {
  const cur = st.players[st.currentPlayerIndex];
  return cur?.id === myId && (st.phase === 'playing' || st.phase === 'drawn_decision' || st.phase === 'penalty_stack');
}

export function isActing(st: GameState, id: string): boolean {
  return actingPlayerId(st) === id;
}

/** Viewport width, updated at most once per animation frame. */
export function useViewportWidth(): number {
  const [w, setW] = useState(() => (typeof window === 'undefined' ? 1280 : window.innerWidth));
  useEffect(() => {
    let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setW(window.innerWidth)); };
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, []);
  return w;
}
