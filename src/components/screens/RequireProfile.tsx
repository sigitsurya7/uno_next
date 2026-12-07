'use client';

import { useEffect, type ReactNode } from 'react';
import { profileStore } from '@/store/appStores';
import { useStore } from '@/store/createStore';
import { useNav } from '@/hooks/useNav';

/** Screens other than the entry screen need a display name first. */
export function RequireProfile({ children }: { children: ReactNode }) {
  const hasName = useStore(profileStore, p => p.name.trim().length >= 2);
  const nav = useNav();
  useEffect(() => { if (!hasName) nav('/'); }, [hasName, nav]);
  return hasName ? <>{children}</> : null;
}
