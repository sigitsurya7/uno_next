'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';

export type AppRoute =
  | '/'
  | '/profile'
  | '/bots'
  | '/lobby/create'
  | '/lobby/join'
  | '/lobby/room'
  | '/game'
  | '/stats'
  | '/settings'
  | '/capsa'
  | '/capsa/play';

let globalNavigate: ((to: AppRoute) => void) | null = null;

/** Lets non-React services (lobby closed, reconnect) change the route. */
export function navigate(to: AppRoute): void {
  globalNavigate?.(to);
}

export function useNav(): (to: AppRoute) => void {
  const router = useRouter();
  const nav = useCallback((to: AppRoute) => router.push(to), [router]);
  globalNavigate = nav;
  return nav;
}
