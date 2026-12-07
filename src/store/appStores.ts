'use client';

import { createStore } from './createStore';
import { STORAGE_KEYS, readJSON, readString, writeJSON, writeString } from '@/services/storage';
import { generateAvatarUrl, generateId } from '@/utils/ids';
import type { Lang } from '@/localization';

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */
export type AnimationIntensity = 'minimal' | 'balanced' | 'full';
export type CardSpeed = 'slow' | 'normal' | 'fast' | 'instant';

export interface Settings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
  animationIntensity: AnimationIntensity;
  reduceMotion: boolean;
  cardSpeed: CardSpeed;
  gameplayAnimations: boolean;
  autoSortHand: boolean;
  emoteCooldown: number;
  showEmotes: boolean;
  showEmoteFeed: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  masterVolume: 0.7,
  sfxVolume: 0.8,
  musicVolume: 0.25,
  muted: false,
  animationIntensity: 'full',
  reduceMotion: false,
  cardSpeed: 'normal',
  gameplayAnimations: true,
  autoSortHand: true,
  emoteCooldown: 2000,
  showEmotes: true,
  showEmoteFeed: true
};

export const settingsStore = createStore<Settings>(DEFAULT_SETTINGS);

export function updateSettings(patch: Partial<Settings>): void {
  settingsStore.setState(patch);
  writeJSON(STORAGE_KEYS.settings, settingsStore.getState());
}

/* ------------------------------------------------------------------ */
/* Profile + per-tab session identity                                  */
/* ------------------------------------------------------------------ */
export interface Profile {
  /** Per-tab player id (fix D2: each tab is a distinct player). */
  id: string;
  name: string;
  avatar: string;
}

export const profileStore = createStore<Profile>({ id: '', name: '', avatar: '' });

export function saveProfile(name: string, avatar: string): void {
  profileStore.setState({ name, avatar });
  writeJSON(STORAGE_KEYS.profile, { name, avatar });
}

/* ------------------------------------------------------------------ */
/* Language                                                            */
/* ------------------------------------------------------------------ */
export const langStore = createStore<{ lang: Lang }>({ lang: 'en' });

export function setLang(lang: Lang): void {
  langStore.setState({ lang });
  writeString(STORAGE_KEYS.lang, lang);
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

/* ------------------------------------------------------------------ */
/* Boot (client only)                                                  */
/* ------------------------------------------------------------------ */
let booted = false;

/**
 * Loads persisted state. The player id is kept in sessionStorage so each tab is
 * its own player while a reload of the same tab keeps its identity (reconnect).
 */
export function bootClientState(): void {
  if (booted || typeof window === 'undefined') return;
  booted = true;

  const osReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const saved = readJSON<Partial<Settings>>(STORAGE_KEYS.settings, {});
  settingsStore.replace({ ...DEFAULT_SETTINGS, reduceMotion: osReduced, ...saved });

  const savedLang = readString(STORAGE_KEYS.lang);
  const navLang = (navigator.language || 'en').toLowerCase();
  setLang(savedLang === 'id' || savedLang === 'en' ? savedLang : navLang.startsWith('id') ? 'id' : 'en');

  let sessionId = readString(STORAGE_KEYS.session, 'session');
  if (!sessionId) {
    sessionId = generateId('pl');
    writeString(STORAGE_KEYS.session, sessionId, 'session');
  }
  const p = readJSON<{ name?: string; avatar?: string }>(STORAGE_KEYS.profile, {});
  profileStore.replace({
    id: sessionId,
    name: typeof p.name === 'string' ? p.name : '',
    avatar: p.avatar || generateAvatarUrl(`uno_${Math.random().toString(36).slice(2, 7)}`)
  });
}

/** Called when another tab is found using the same session id (duplicated tab). */
export function regenerateSessionId(): string {
  const id = generateId('pl');
  writeString(STORAGE_KEYS.session, id, 'session');
  profileStore.setState({ id });
  return id;
}
