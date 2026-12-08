/**
 * Capsa Susun — game flow and chips. Pure state transitions (the session drives
 * time and bots). Everyone starts with 1000 chips; 1 point = 10 chips; a player
 * whose chips run out leaves the table. The game ends when the human is out or
 * is the last one with chips.
 */
import { newDeck, shuffle, type PCard, type RandomFn } from './cards';
import { matchup, seatOf, settleChips, type Arrangement, type Matchup, type Seat } from './scoring';

export const START_CHIPS = 1000;
export const CHIP_PER_POINT = 10;
export const ARRANGE_MS = 60_000;

export interface CapsaPlayer {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  chips: number;
  out: boolean;
}

export interface CapsaResult {
  seats: Record<string, Seat>;
  pairs: { a: string; b: string; m: Matchup }[];
  /** Net points per player this round. */
  points: Record<string, number>;
  /** Chip change per player this round. */
  chips: Record<string, number>;
  /** Players who ran out of chips this round. */
  busted: string[];
}

export interface CapsaState {
  players: CapsaPlayer[];
  roundNumber: number;
  phase: 'arrange' | 'result' | 'over';
  hands: Record<string, PCard[]>;
  /** Submitted arrangements (null = still arranging). */
  submitted: Record<string, Arrangement | null>;
  deadline: number;
  result: CapsaResult | null;
  chipPerPoint: number;
}

export interface CapsaSeed { id: string; name: string; avatar: string; isBot: boolean }

export function newCapsaGame(seeds: CapsaSeed[], rand: RandomFn, now: number): CapsaState {
  if (seeds.length < 2 || seeds.length > 4) throw new Error('Capsa needs 2-4 players');
  const state: CapsaState = {
    players: seeds.map(s => ({ ...s, chips: START_CHIPS, out: false })),
    roundNumber: 0,
    phase: 'arrange',
    hands: {},
    submitted: {},
    deadline: 0,
    result: null,
    chipPerPoint: CHIP_PER_POINT
  };
  return dealCapsaRound(state, rand, now);
}

/** 13 cards to every player still at the table (one 52-card deck). */
export function dealCapsaRound(prev: CapsaState, rand: RandomFn, now: number): CapsaState {
  const deck = shuffle(newDeck(), rand);
  const active = prev.players.filter(p => !p.out);
  const hands: Record<string, PCard[]> = {};
  active.forEach((p, i) => { hands[p.id] = deck.slice(i * 13, i * 13 + 13); });
  return {
    ...prev,
    roundNumber: prev.roundNumber + 1,
    phase: 'arrange',
    hands,
    submitted: Object.fromEntries(active.map(p => [p.id, null])),
    deadline: now + ARRANGE_MS,
    result: null
  };
}

function sameCards(a: readonly PCard[], b: readonly PCard[]): boolean {
  if (a.length !== b.length) return false;
  const ids = new Set(a.map(c => c.id));
  return b.every(c => ids.has(c.id));
}

/** A player locks in an arrangement (it must use exactly their 13 cards: 3 + 5 + 5). */
export function submitArrangement(state: CapsaState, playerId: string, a: Arrangement): CapsaState | null {
  if (state.phase !== 'arrange' || !(playerId in state.submitted) || state.submitted[playerId]) return null;
  if (a.front.length !== 3 || a.middle.length !== 5 || a.back.length !== 5) return null;
  if (!sameCards(state.hands[playerId], [...a.front, ...a.middle, ...a.back])) return null;
  return { ...state, submitted: { ...state.submitted, [playerId]: a } };
}

export function everyoneSubmitted(state: CapsaState): boolean {
  return Object.values(state.submitted).every(Boolean);
}

/** Compares everyone with everyone, pays chips, removes busted players. */
export function resolveCapsaRound(state: CapsaState, humanId: string): CapsaState {
  const ids = Object.keys(state.submitted);
  const seats: Record<string, Seat> = {};
  for (const id of ids) seats[id] = seatOf(state.hands[id], state.submitted[id] as Arrangement);
  const pairs: CapsaResult['pairs'] = [];
  const points: Record<string, number> = Object.fromEntries(ids.map(id => [id, 0]));
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const m = matchup(seats[ids[i]], seats[ids[j]]);
      pairs.push({ a: ids[i], b: ids[j], m });
      points[ids[i]] += m.points;
      points[ids[j]] -= m.points;
    }
  }
  const chipsNow = Object.fromEntries(state.players.map(p => [p.id, p.chips]));
  const pairPoints = (a: string, b: string) => pairs.find(p => p.a === a && p.b === b)?.m.points ?? -(pairs.find(p => p.a === b && p.b === a)?.m.points ?? 0);
  const delta = settleChips(ids, chipsNow, pairPoints, state.chipPerPoint);
  const busted: string[] = [];
  const players = state.players.map(p => {
    if (!(p.id in delta)) return p;
    const chips = p.chips + delta[p.id];
    if (chips <= 0 && !p.out) busted.push(p.id);
    return { ...p, chips, out: p.out || chips <= 0 };
  });
  const me = players.find(p => p.id === humanId);
  const left = players.filter(p => !p.out);
  const over = !me || me.out || left.length <= 1;
  return {
    ...state,
    players,
    phase: over ? 'over' : 'result',
    result: { seats, pairs, points, chips: delta, busted }
  };
}
