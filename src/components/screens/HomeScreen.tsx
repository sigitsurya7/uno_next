'use client';

import { profileStore } from '@/store/appStores';
import { useStore } from '@/store/createStore';
import { EntryScreen } from './EntryScreen';
import { MenuScreen } from './MenuScreen';

/** "/" shows the identity screen on first visit, then the main menu. */
export function HomeScreen() {
  const hasName = useStore(profileStore, p => p.name.trim().length >= 2);
  return hasName ? <MenuScreen /> : <EntryScreen onDone={() => undefined} />;
}
