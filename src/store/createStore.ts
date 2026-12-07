'use client';

import { useCallback, useRef, useSyncExternalStore } from 'react';

/**
 * Minimal external store (no extra dependency). Components subscribe with a
 * selector, so only the parts of the UI that read changed data re-render.
 */
export interface Store<T> {
  getState(): T;
  setState(update: Partial<T> | ((prev: T) => Partial<T>)): void;
  replace(next: T): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach(l => l());
  return {
    getState: () => state,
    setState(update) {
      const patch = typeof update === 'function' ? update(state) : update;
      state = { ...state, ...patch };
      emit();
    },
    replace(next) {
      state = next;
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}

export function shallowEqual<A>(a: A, b: A): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  return ka.every(k => Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

export function useStore<T, S>(store: Store<T>, selector: (s: T) => S, equal: (a: S, b: S) => boolean = Object.is): S {
  const cache = useRef<{ src: T; value: S; sel: (s: T) => S } | null>(null);
  const selRef = useRef(selector);
  const eqRef = useRef(equal);
  selRef.current = selector;
  eqRef.current = equal;
  const getSnapshot = useCallback(() => {
    const src = store.getState();
    const sel = selRef.current;
    const prev = cache.current;
    if (prev && prev.src === src && prev.sel === sel) return prev.value;
    const value = sel(src);
    if (prev && eqRef.current(prev.value, value)) {
      cache.current = { src, value: prev.value, sel };
      return prev.value;
    }
    cache.current = { src, value, sel };
    return value;
  }, [store]);
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
}
