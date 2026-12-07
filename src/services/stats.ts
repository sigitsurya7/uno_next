'use client';

import { STORAGE_KEYS, readJSON, removeKey, writeJSON } from './storage';
import { createStore } from '@/store/createStore';
import type { Card } from '@/engine';

/**
 * Fix D6: rounds and matches are tracked separately (the original counted every
 * round win as a "game"). Card counts are keyed language-neutrally.
 */
export interface MatchHistoryEntry {
  date: number;
  won: boolean;
  points: number;
  opponents: number;
  mode: 'bots' | 'online';
}

export interface Stats {
  roundsPlayed: number;
  roundsWon: number;
  matchesPlayed: number;
  matchesWon: number;
  totalPoints: number;
  bestRoundPoints: number;
  cardCounts: Record<string, number>;
  history: MatchHistoryEntry[];
  /** Dedup keys of recorded rounds (matchId:round), bounded. */
  recorded: string[];
}

const EMPTY: Stats = {
  roundsPlayed: 0, roundsWon: 0, matchesPlayed: 0, matchesWon: 0,
  totalPoints: 0, bestRoundPoints: 0, cardCounts: {}, history: [], recorded: []
};

export const statsStore = createStore<Stats>(EMPTY);

interface LegacyStats { gamesPlayed?: number; gamesWon?: number; totalPoints?: number; highestRound?: number }

export function loadStats(): void {
  const current = readJSON<Stats | null>(STORAGE_KEYS.stats, null);
  if (current) { statsStore.replace({ ...EMPTY, ...current }); return; }
  // One-time migration from the original v2 format (its "games" were rounds).
  const legacy = readJSON<LegacyStats | null>(STORAGE_KEYS.statsLegacy, null);
  if (legacy) {
    statsStore.replace({
      ...EMPTY,
      roundsPlayed: legacy.gamesPlayed ?? 0,
      roundsWon: legacy.gamesWon ?? 0,
      totalPoints: legacy.totalPoints ?? 0,
      bestRoundPoints: legacy.highestRound ?? 0
    });
    save();
  }
}

function save(): void {
  writeJSON(STORAGE_KEYS.stats, statsStore.getState());
}

/** Language-neutral key, e.g. "red:number:7" or "wild:wild4". */
export function cardKey(card: Card): string {
  return card.type === 'number' ? `${card.color}:number:${card.value}` : `${card.color}:${card.type}`;
}

export function recordCardPlayed(card: Card): void {
  const s = statsStore.getState();
  const key = cardKey(card);
  statsStore.setState({ cardCounts: { ...s.cardCounts, [key]: (s.cardCounts[key] ?? 0) + 1 } });
  save();
}

export function recordRoundEnd(opts: {
  matchId: string;
  roundNumber: number;
  won: boolean;
  points: number;
  matchOver: boolean;
  matchWon: boolean;
  opponents: number;
  mode: 'bots' | 'online';
}): void {
  const s = statsStore.getState();
  const key = `${opts.matchId}:${opts.roundNumber}`;
  if (s.recorded.includes(key)) return;
  const next: Partial<Stats> = {
    recorded: [key, ...s.recorded].slice(0, 200),
    roundsPlayed: s.roundsPlayed + 1,
    roundsWon: s.roundsWon + (opts.won ? 1 : 0),
    totalPoints: s.totalPoints + (opts.won ? opts.points : 0),
    bestRoundPoints: opts.won ? Math.max(s.bestRoundPoints, opts.points) : s.bestRoundPoints
  };
  if (opts.matchOver) {
    next.matchesPlayed = s.matchesPlayed + 1;
    next.matchesWon = s.matchesWon + (opts.matchWon ? 1 : 0);
    next.history = [
      { date: Date.now(), won: opts.matchWon, points: opts.points, opponents: opts.opponents, mode: opts.mode },
      ...s.history
    ].slice(0, 12);
  }
  statsStore.setState(next);
  save();
}

export function favoriteCardKey(s: Stats): string | null {
  const entries = Object.entries(s.cardCounts);
  if (!entries.length) return null;
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0][0];
}

export function resetStats(): void {
  statsStore.replace({ ...EMPTY });
  removeKey(STORAGE_KEYS.statsLegacy);
  save();
}
