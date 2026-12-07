'use client';

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { bootClientState, langStore, profileStore, settingsStore } from '@/store/appStores';
import { useStore } from '@/store/createStore';
import { gameStore } from '@/store/gameStores';
import { audio } from '@/services/audio';
import { loadStats } from '@/services/stats';
import { multiplayer } from '@/services/multiplayer';
import { wireSession } from '@/services/gameSession';
import { registerFxLayer } from '@/services/animation';
import { registerEmoteLayer, repositionEmotes } from '@/services/emotes';
import { navigate, useNav } from '@/hooks/useNav';
import { Toasts } from './shared/ui';
import { EmoteFeed } from './emotes/EmoteFeed';

const subscribeNoop = () => () => undefined;

/**
 * Client root. The game is entirely client-side (localStorage, BroadcastChannel,
 * Web Audio), so content renders after hydration to avoid server/client mismatches
 * from persisted language and profile.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);
  useNav(); // registers the global navigator
  const booted = useRef(false);

  if (hydrated && !booted.current) {
    booted.current = true;
    bootClientState();
    loadStats();
    audio.init();
    void multiplayer.init();
    wireSession(() => navigate('/'));
  }

  const reduceMotion = useStore(settingsStore, s => s.reduceMotion);
  useEffect(() => { document.body.classList.toggle('reduce-motion', reduceMotion); }, [reduceMotion]);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.lang = langStore.getState().lang;
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    let raf = 0;
    const onResize = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(repositionEmotes); };
    window.addEventListener('resize', onResize);
    // Reconnect after a reload of a tab that was in a lobby.
    if (profileStore.getState().name) {
      void multiplayer.tryReconnect().then(ok => {
        if (!ok) return;
        navigate(gameStore.getState().state ? '/game' : '/lobby/room');
      });
    }
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(raf);
    };
  }, [hydrated]);

  return (
    <>
      <div id="app" className="min-h-screen w-full flex flex-col relative overflow-hidden">
        {hydrated ? children : null}
      </div>
      <div ref={registerFxLayer} className="fixed inset-0 pointer-events-none z-50 overflow-hidden" aria-hidden="true" />
      <div ref={registerEmoteLayer} className="fixed inset-0 pointer-events-none z-[54] overflow-hidden" aria-hidden="true" />
      {hydrated && <EmoteFeed />}
      {hydrated && <Toasts />}
    </>
  );
}
