/** Safe Web Storage wrappers (private mode / disabled storage never throws). */

export const STORAGE_KEYS = {
  profile: 'uno_profile_v2',
  settings: 'uno_settings_v2',
  statsLegacy: 'uno_stats_v2',
  stats: 'uno_stats_v3',
  lang: 'uno_lang',
  lobbies: 'uno_lobbies_v3',
  session: 'uno_session_v3'
} as const;

function store(kind: 'local' | 'session'): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readString(key: string, kind: 'local' | 'session' = 'local'): string | null {
  try { return store(kind)?.getItem(key) ?? null; } catch { return null; }
}

export function writeString(key: string, value: string, kind: 'local' | 'session' = 'local'): void {
  try { store(kind)?.setItem(key, value); } catch { /* quota or disabled */ }
}

export function removeKey(key: string, kind: 'local' | 'session' = 'local'): void {
  try { store(kind)?.removeItem(key); } catch { /* ignore */ }
}

export function readJSON<T>(key: string, fallback: T, kind: 'local' | 'session' = 'local'): T {
  const raw = readString(key, kind);
  if (raw === null) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

export function writeJSON(key: string, value: unknown, kind: 'local' | 'session' = 'local'): void {
  writeString(key, JSON.stringify(value), kind);
}
