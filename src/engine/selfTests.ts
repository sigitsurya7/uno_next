/**
 * Engine regression suite. Shared by the Node test runner (npm test) and the
 * in-app "Run QA Self-Tests" panel in Settings, as in the original.
 */
import { createDeck, seededRandom } from './cards/deck';
import { applyAction, countAllCards, createNextRound, createRound } from './core/reducer';
import { decideBotMove } from './bots/botAI';
import { actingPlayerId } from './turns/turns';
import { computeSeatLayout } from './layout/seatLayout';
import { handPoints } from './scoring/scoring';
import { MODE_RULES } from './rules/rules';
import type { Card, EngineResult, GameAction, GameState, PlayerSeed } from './types';

export interface SelfTestResult { name: string; pass: boolean; detail: string }

const mkPlayers = (n: number): PlayerSeed[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Player ${i + 1}`, avatar: '', isBot: i > 0 }));

const num = (id: string, color: Card['color'], value: number): Card => ({ id, color, type: 'number', value });
const act = (id: string, color: Card['color'], type: Card['type']): Card => ({ id, color, type, value: null });

/** A deterministic mid-round state with a chosen top card and hands. */
function scenario(n: number, opts: { top?: Card; hands?: Record<number, Card[]>; current?: number } = {}): GameState {
  const { state } = createRound(mkPlayers(n), { deckVariant: 'extended' }, { rand: seededRandom(7) });
  const top = opts.top ?? num('top', 'red', 5);
  // Rule tests start mid-round: no dealer quiz, no timers, no events.
  state.quiz = null;
  state.turnDeadline = null;
  state.config.events = false;
  state.discardPile = [top];
  state.activeColor = top.color === 'wild' ? 'red' : top.color;
  state.phase = 'playing';
  state.pendingAction = null;
  state.direction = 1;
  state.currentPlayerIndex = opts.current ?? 0;
  for (const [idx, hand] of Object.entries(opts.hands ?? {})) state.players[Number(idx)].hand = hand;
  return state;
}

function must(res: EngineResult): GameState {
  if (!res.ok) throw new Error(`action rejected: ${res.error}`);
  return res.state;
}
const run = (s: GameState, a: GameAction) => must(applyAction(s, a, { rand: seededRandom(3) }));

export function runEngineSelfTests(): SelfTestResult[] {
  const results: SelfTestResult[] = [];
  const test = (name: string, fn: () => string | true) => {
    try {
      const out = fn();
      results.push({ name, pass: out === true, detail: out === true ? 'ok' : out });
    } catch (e) {
      results.push({ name, pass: false, detail: e instanceof Error ? e.message : String(e) });
    }
  };

  test('Deck generation: classic 108, extended 112, unique ids', () => {
    const c = createDeck('classic', seededRandom(1));
    const e = createDeck('extended', seededRandom(1));
    if (c.length !== 108) return `classic=${c.length}`;
    if (e.length !== 112) return `extended=${e.length}`;
    if (new Set(e.map(x => x.id)).size !== 112) return 'duplicate ids';
    const wild4 = c.filter(x => x.type === 'wild4').length;
    const zeros = c.filter(x => x.type === 'number' && x.value === 0).length;
    return wild4 === 4 && zeros === 4 ? true : `wild4=${wild4} zeros=${zeros}`;
  });

  test('Card distribution: 2/4/10 players get 7 cards, no card lost', () => {
    for (const n of [2, 4, 10]) {
      for (let seed = 1; seed < 40; seed++) {
        const { state } = createRound(mkPlayers(n), {}, { rand: seededRandom(seed) });
        const top = state.discardPile[0];
        const expected = (i: number) => (top.type === 'draw2' && i === state.startingPlayerIndex ? 9 : 7);
        if (!state.players.every((p, i) => p.hand.length === expected(i))) return `n=${n} seed=${seed}`;
        if (countAllCards(state) !== 108) return `card count ${countAllCards(state)}`;
        if (['wild4', 'swap', 'shuffle', 'custom'].includes(top.type)) return `illegal first card ${top.type}`;
      }
    }
    return true;
  });

  test('Turn rotation follows direction and wraps', () => {
    let s = scenario(4, { hands: { 0: [num('a', 'red', 1), num('x', 'blue', 9)], 1: [num('b', 'red', 2), num('y', 'blue', 9)] } });
    s = run(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' });
    if (s.currentPlayerIndex !== 1) return `expected 1 got ${s.currentPlayerIndex}`;
    s = run(s, { type: 'PLAY_CARD', playerId: 'p1', cardId: 'b' });
    return s.currentPlayerIndex === 2 ? true : `expected 2 got ${s.currentPlayerIndex}`;
  });

  test('Reverse flips direction (4p) and acts as Skip (2p)', () => {
    const s4 = run(scenario(4, { hands: { 0: [act('r', 'red', 'reverse'), num('x', 'blue', 1)] } }), { type: 'PLAY_CARD', playerId: 'p0', cardId: 'r' });
    if (s4.direction !== -1 || s4.currentPlayerIndex !== 3) return `4p dir=${s4.direction} cur=${s4.currentPlayerIndex}`;
    const s2 = run(scenario(2, { hands: { 0: [act('r', 'red', 'reverse'), num('x', 'blue', 1)] } }), { type: 'PLAY_CARD', playerId: 'p0', cardId: 'r' });
    return s2.currentPlayerIndex === 0 ? true : `2p cur=${s2.currentPlayerIndex}`;
  });

  test('Skip jumps one player (2p: same player again)', () => {
    const s4 = run(scenario(4, { hands: { 0: [act('s', 'red', 'skip'), num('x', 'blue', 1)] } }), { type: 'PLAY_CARD', playerId: 'p0', cardId: 's' });
    const s2 = run(scenario(2, { hands: { 0: [act('s', 'red', 'skip'), num('x', 'blue', 1)] } }), { type: 'PLAY_CARD', playerId: 'p0', cardId: 's' });
    return s4.currentPlayerIndex === 2 && s2.currentPlayerIndex === 0 ? true : `4p=${s4.currentPlayerIndex} 2p=${s2.currentPlayerIndex}`;
  });

  test('Draw Two: next player draws 2 and is skipped', () => {
    const s = scenario(4, { hands: { 0: [act('d', 'red', 'draw2'), num('x', 'blue', 1)] } });
    const before = s.players[1].hand.length;
    const n = run(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'd' });
    return n.players[1].hand.length === before + 2 && n.currentPlayerIndex === 2 ? true : 'wrong';
  });

  test('Wild: color choice required, invalid color/actor rejected', () => {
    let s = run(scenario(3, { hands: { 0: [act('w', 'wild', 'wild'), num('x', 'blue', 1)] } }), { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w' });
    if (s.phase !== 'choose_color') return `phase ${s.phase}`;
    if (applyAction(s, { type: 'CHOOSE_COLOR', playerId: 'p1', color: 'blue' }).ok) return 'other player chose color';
    if (applyAction(s, { type: 'CHOOSE_COLOR', playerId: 'p0', color: 'purple' as 'red' }).ok) return 'invalid color accepted';
    if (applyAction(s, { type: 'DRAW_CARD', playerId: 'p1' }).ok) return 'acted during color choice';
    s = run(s, { type: 'CHOOSE_COLOR', playerId: 'p0', color: 'green' });
    return s.activeColor === 'green' && s.currentPlayerIndex === 1 ? true : 'wrong';
  });

  test('Wild +4 challenge: bluff caught (+4 offender), legal play (+6 challenger), accept (+4)', () => {
    const base = scenario(4, { top: num('t', 'green', 7), hands: { 0: [act('w4', 'wild', 'wild4'), num('g', 'green', 2)] } });
    const chosen = run(run(base, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w4' }), { type: 'CHOOSE_COLOR', playerId: 'p0', color: 'red' });
    if (chosen.phase !== 'challenge_wild4') return 'no challenge phase';
    const caught = run(chosen, { type: 'RESOLVE_CHALLENGE', playerId: 'p1', challenge: true });
    if (caught.players[0].hand.length !== 5 || caught.currentPlayerIndex !== 1) return 'bluff not penalised';

    const legal = scenario(4, { top: num('t', 'green', 7), hands: { 0: [act('w4', 'wild', 'wild4'), num('b', 'blue', 2)] } });
    const lc = run(run(legal, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w4' }), { type: 'CHOOSE_COLOR', playerId: 'p0', color: 'red' });
    const before = lc.players[1].hand.length;
    const failed = run(lc, { type: 'RESOLVE_CHALLENGE', playerId: 'p1', challenge: true });
    if (failed.players[1].hand.length !== before + 6 || failed.currentPlayerIndex !== 2) return 'failed challenge wrong';
    const accepted = run(lc, { type: 'RESOLVE_CHALLENGE', playerId: 'p1', challenge: false });
    return accepted.players[1].hand.length === before + 4 && accepted.currentPlayerIndex === 2 ? true : 'accept wrong';
  });

  test('Drawing: playable drawn card can be played or kept; unplayable passes', () => {
    const s = scenario(3, { hands: { 0: [num('x', 'blue', 1)] } });
    s.drawPile.push(num('drawn', 'red', 3));
    const d = run(s, { type: 'DRAW_CARD', playerId: 'p0' });
    if (d.phase !== 'drawn_decision') return 'no decision';
    if (applyAction(d, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'x' }).ok) return 'played non-drawn card';
    const kept = run(d, { type: 'KEEP_DRAWN', playerId: 'p0' });
    if (kept.currentPlayerIndex !== 1) return 'keep did not pass';
    const s2 = scenario(3, { hands: { 0: [num('x', 'blue', 1)] } });
    s2.drawPile.push(num('drawn', 'blue', 3));
    const d2 = run(s2, { type: 'DRAW_CARD', playerId: 'p0' });
    return d2.phase === 'playing' && d2.currentPlayerIndex === 1 ? true : 'unplayable did not pass';
  });

  test('Empty draw pile recycles discard pile, keeping the top card', () => {
    const s = scenario(2, { top: num('top', 'blue', 9), hands: { 0: [num('x', 'green', 1)] } });
    s.drawPile = [];
    s.discardPile = [num('a', 'red', 1), num('b', 'red', 2), num('top', 'blue', 9)];
    const res = applyAction(s, { type: 'DRAW_CARD', playerId: 'p0' });
    if (!res.ok) return res.error;
    const top = res.state.discardPile[res.state.discardPile.length - 1];
    return top.id === 'top' && res.effects.some(e => e.kind === 'recycled') ? true : 'not recycled';
  });

  test('UNO: call at 2 cards protects; forgetting is catchable only until next player acts', () => {
    const s = scenario(3, { hands: { 0: [num('a', 'red', 1), num('b', 'blue', 2)], 1: [num('c', 'red', 3), num('d', 'blue', 4)] } });
    const called = run(run(s, { type: 'CALL_UNO', playerId: 'p0' }), { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' });
    if (applyAction(called, { type: 'CATCH_UNO', playerId: 'p1', targetId: 'p0' }).ok) return 'caught after calling';
    const forgot = run(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' });
    const caught = applyAction(forgot, { type: 'CATCH_UNO', playerId: 'p2', targetId: 'p0' });
    if (!caught.ok || caught.state.players[0].hand.length !== 3) return 'catch failed';
    const late = run(forgot, { type: 'PLAY_CARD', playerId: 'p1', cardId: 'c' });
    if (applyAction(late, { type: 'CATCH_UNO', playerId: 'p2', targetId: 'p0' }).ok) return 'caught after window closed';
    if (applyAction(s, { type: 'CALL_UNO', playerId: 'p2' }).ok && s.players[2].hand.length > 2) return 'invalid UNO accepted';
    return true;
  });

  test('UNO catch window closes when the 1-card player draws again (2p Skip regression)', () => {
    const s = scenario(2, { hands: { 0: [act('s', 'red', 'skip'), num('x', 'blue', 1)], 1: [num('y', 'green', 3)] } });
    const skipped = run(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 's' });
    if (skipped.unoVulnerableId !== 'p0') return 'not vulnerable after forgetting UNO';
    skipped.drawPile.push(num('z', 'yellow', 8));
    const drew = run(skipped, { type: 'DRAW_CARD', playerId: 'p0' });
    if (drew.unoVulnerableId !== null) return 'window still open with 2 cards';
    const bot = decideBotMove({ ...drew, currentPlayerIndex: 1, phase: 'playing', pendingAction: null }, 'p1', () => 0);
    return bot?.action.type !== 'CATCH_UNO' ? true : 'bot tried an invalid catch';
  });

  test('Scoring: official values (9 + 20 + 50 + 40 = 119)', () => {
    const pts = handPoints([{ type: 'number', value: 9 }, { type: 'skip', value: null }, { type: 'wild4', value: null }, { type: 'swap', value: null }]);
    return pts === 119 ? true : `${pts}`;
  });

  test('Winning: emptying the hand ends the round and scores opponents', () => {
    const s = scenario(3, { hands: { 0: [num('a', 'red', 1)], 1: [num('b', 'blue', 9)], 2: [act('c', 'green', 'skip')] } });
    s.config.targetScore = 500;
    const n = run(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' });
    if (n.phase !== 'round_over' || n.players[0].score !== 29) return `phase=${n.phase} score=${n.players[0].score}`;
    if (applyAction(n, { type: 'DRAW_CARD', playerId: 'p1' }).ok) return 'action after round end';
    s.config.targetScore = 0;
    const single = run(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' });
    return single.phase === 'match_over' ? true : 'single round did not end match';
  });

  test('Last-card Draw Two / Custom apply their draw before scoring', () => {
    const s = scenario(3, { hands: { 0: [act('d', 'red', 'draw2')], 1: [num('b', 'blue', 1)] } });
    const n = run(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'd' });
    if (n.phase !== 'round_over' || n.players[1].hand.length !== 3) return 'draw2 last card';
    const c = scenario(3, { hands: { 0: [act('c', 'wild', 'custom')], 1: [num('b', 'blue', 1)] } });
    const cn = run(c, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'c' });
    return cn.phase === 'round_over' && cn.players[1].hand.length === 4 ? true : 'custom last card';
  });

  test('Game reset: next round keeps scores and rotates starter; new match resets', () => {
    const s = scenario(3, { hands: { 0: [num('a', 'red', 1)], 1: [num('b', 'blue', 9)] } });
    s.config.targetScore = 500;
    const ended = run(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' });
    const next = createNextRound(ended, { rand: seededRandom(5) }).state;
    if (next.roundNumber !== ended.roundNumber + 1 || next.players[0].score !== ended.players[0].score) return 'scores lost';
    if (next.startingPlayerIndex !== (ended.startingPlayerIndex + 1) % 3) return 'starter not rotated';
    const fresh = createNextRound(ended, { newMatch: true, rand: seededRandom(5) }).state;
    return fresh.roundNumber === 1 && fresh.players.every(p => p.score === 0) ? true : 'new match not reset';
  });

  test('Invalid actions rejected: out of turn, unmatched card, stale version', () => {
    const s = scenario(3, { hands: { 0: [num('a', 'blue', 1)], 1: [num('b', 'red', 2)] } });
    const r1 = applyAction(s, { type: 'PLAY_CARD', playerId: 'p1', cardId: 'b' });
    const r2 = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' });
    const r3 = applyAction(s, { type: 'DRAW_CARD', playerId: 'p0' }, { expectedVersion: s.version + 1 });
    const r4 = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'nope' });
    if (r1.ok || r1.error !== 'errNotTurn') return 'out of turn';
    if (r2.ok || r2.error !== 'errNoMatch') return 'unmatched';
    if (r3.ok || r3.error !== 'errStale') return 'stale';
    return r4.ok ? 'missing card accepted' : true;
  });

  test('Extended: Swap exchanges hands; Shuffle redistributes and protects 1-card hands', () => {
    const sw = scenario(3, { hands: { 0: [act('sw', 'wild', 'swap'), num('a', 'red', 9)], 2: [num('b', 'blue', 1), num('c', 'green', 2), num('d', 'yellow', 3)] } });
    const swapped = run(run(sw, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'sw' }), { type: 'CHOOSE_SWAP_TARGET', playerId: 'p0', targetId: 'p2' });
    if (swapped.players[0].hand.length !== 3 || swapped.players[2].hand.length !== 1) return 'swap';
    const sh = scenario(3, { hands: { 0: [act('sh', 'wild', 'shuffle'), num('a', 'red', 9)], 1: [num('b', 'blue', 1)], 2: [num('c', 'green', 2)] } });
    const total = sh.players.reduce((t, p) => t + p.hand.length, 0) - 1;
    const shuffled = run(sh, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'sh' });
    const after = shuffled.players.reduce((t, p) => t + p.hand.length, 0);
    if (after !== total || shuffled.phase !== 'choose_color') return 'shuffle';
    return shuffled.players.every(p => p.hand.length !== 1 || p.unoCalled) ? true : '1-card hand not protected';
  });


  test('Intensity: deck sizes 108/216/324 (+4 per extended copy) and printed penalties', () => {
    const sizes: string[] = [];
    for (const [intensity, classic, extended, d2, w4] of [['normal', 108, 112, 2, 4], ['extreme', 216, 224, 4, 8], ['superExtreme', 324, 336, 8, 16]] as const) {
      const c = createRound(mkPlayers(4), { intensity }, { rand: seededRandom(2) }).state;
      const e = createRound(mkPlayers(4), { intensity, deckVariant: 'extended' }, { rand: seededRandom(2) }).state;
      if (countAllCards(c) !== classic || countAllCards(e) !== extended) return `${intensity}: ${countAllCards(c)}/${countAllCards(e)}`;
      const all = [...c.drawPile, ...c.discardPile, ...c.players.flatMap(p => p.hand)];
      if (new Set(all.map(x => x.id)).size !== all.length) return `${intensity}: duplicate ids`;
      if (!all.filter(x => x.type === 'draw2').every(x => x.value === d2)) return `${intensity}: draw2 value`;
      if (!all.filter(x => x.type === 'wild4').every(x => x.value === w4)) return `${intensity}: wild4 value`;
      sizes.push(`${classic}`);
    }
    return true;
  });

  test('Intensity: Extreme +2 gives 4; Super Extreme +4 gives 16, failed challenge 24', () => {
    const ex = scenario(4, { hands: { 0: [act('d', 'red', 'draw2'), num('x', 'blue', 1)] } });
    ex.config.intensity = 'extreme';
    const before = ex.players[1].hand.length;
    if (run(ex, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'd' }).players[1].hand.length !== before + 4) return 'extreme +2';
    const sx = scenario(4, { top: num('t', 'green', 7), hands: { 0: [act('w4', 'wild', 'wild4'), num('b', 'blue', 2)] } });
    sx.config.intensity = 'superExtreme';
    const chosen = run(run(sx, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w4' }), { type: 'CHOOSE_COLOR', playerId: 'p0', color: 'red' });
    const b1 = chosen.players[1].hand.length;
    const acc = run(chosen, { type: 'RESOLVE_CHALLENGE', playerId: 'p1', challenge: false });
    const lost = run(chosen, { type: 'RESOLVE_CHALLENGE', playerId: 'p1', challenge: true });
    // +24 pushes the challenger past the Super Extreme hand limit (25): knocked out instead.
    const lostOk = lost.players[1].hand.length === b1 + 24 || (lost.players[1].eliminated && b1 + 24 > 25);
    return acc.players[1].hand.length === b1 + 16 && lostOk ? true : 'super extreme +4';
  });

  test('Stacking off: several cards at once are rejected', () => {
    const s = scenario(3, { hands: { 0: [num('a', 'red', 1), num('b', 'blue', 1), num('c', 'green', 9)] } });
    s.config.stacking = false;
    const r = applyAction(s, { type: 'PLAY_CARDS', playerId: 'p0', cardIds: ['a', 'b'] });
    return !r.ok && r.error === 'errInvalidStack' ? true : 'accepted';
  });

  test('Stacking: same number any colors; last card sets the color; mixed groups rejected', () => {
    const s = scenario(3, { top: num('t', 'green', 1), hands: { 0: [num('a', 'red', 1), num('b', 'blue', 1), num('c', 'green', 9)] } });
    s.config.stacking = true;
    const n = run(s, { type: 'PLAY_CARDS', playerId: 'p0', cardIds: ['a', 'b'] });
    if (n.activeColor !== 'blue' || n.players[0].hand.length !== 1 || n.currentPlayerIndex !== 1) return 'multi number';
    if (n.discardPile[n.discardPile.length - 1].id !== 'b') return 'top card';
    const bad = applyAction(s, { type: 'PLAY_CARDS', playerId: 'p0', cardIds: ['a', 'c'] });
    if (bad.ok) return 'mixed accepted';
    const firstUnplayable = scenario(3, { top: num('t', 'green', 5), hands: { 0: [num('a', 'red', 1), num('b', 'green', 1), num('z', 'blue', 9)] } });
    firstUnplayable.config.stacking = true;
    const r = applyAction(firstUnplayable, { type: 'PLAY_CARDS', playerId: 'p0', cardIds: ['a', 'b'] });
    return !r.ok && r.error === 'errNoMatch' ? true : 'first card must match';
  });

  test('Stacking: Skips never send the turn back to whoever played them (3+ players); 2 players = go again', () => {
    for (const n of [3, 4]) {
      const s = scenario(n, { hands: { 0: [act('s1', 'red', 'skip'), act('s2', 'blue', 'skip'), act('s3', 'green', 'skip'), num('x', 'green', 1)] } });
      s.config.stacking = true;
      const r = run(s, { type: 'PLAY_CARDS', playerId: 'p0', cardIds: ['s1', 's2', 's3'] });
      if (r.currentPlayerIndex === 0) return `${n} players: turn came back to the player`;
      if (r.currentPlayerIndex !== n - 1) return `${n} players: skips -> ${r.currentPlayerIndex}`;
    }
    const two = scenario(2, { hands: { 0: [act('s1', 'red', 'skip'), act('s2', 'blue', 'skip'), num('x', 'green', 1)] } });
    two.config.stacking = true;
    const t2 = run(two, { type: 'PLAY_CARDS', playerId: 'p0', cardIds: ['s1', 's2'] });
    if (t2.currentPlayerIndex !== 0 || t2.lastEvent?.key !== 'evAgainSkip') return '2 players: should go again with an explanation';
    return true;
  });

  test('Pasar Malam: sold cards go under the whole discard pile, the visible top stays the same', () => {
    const s = scenario(3, { top: num('t', 'red', 9), hands: { 0: [num('a', 'red', 7), num('a2', 'red', 2)], 1: [num('b', 'blue', 8), num('b2', 'blue', 1)], 2: [num('c', 'green', 6), num('c2', 'red', 3)] } });
    s.config.events = true;
    s.eventCountdown = 1;
    const pickPasar = () => 3 / 5 + 0.01; // EVENTS[3] = pasarMalam
    const r = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' }, { rand: pickPasar });
    if (!r.ok || r.state.lastNusantara !== 'pasarMalam') return `event ${r.ok ? r.state.lastNusantara : r.error}`;
    const pile = r.state.discardPile;
    if (pile[pile.length - 1].id !== 'a' || pile[pile.length - 2].id !== 't') return `top of pile changed: ${pile.slice(-3).map(c => c.id).join(',')}`;
    return pile.slice(0, 2).some(c => c.id === 'b' || c.id === 'c') ? true : 'sold cards not at the bottom';
  });

  test('Stacking: two Skips jump two players; two Reverses keep direction', () => {
    const s = scenario(5, { hands: { 0: [act('s1', 'red', 'skip'), act('s2', 'blue', 'skip'), num('x', 'green', 1)] } });
    s.config.stacking = true;
    const sk = run(s, { type: 'PLAY_CARDS', playerId: 'p0', cardIds: ['s1', 's2'] });
    if (sk.currentPlayerIndex !== 3) return `skip x2 -> ${sk.currentPlayerIndex}`;
    const r = scenario(5, { hands: { 0: [act('r1', 'red', 'reverse'), act('r2', 'blue', 'reverse'), num('x', 'green', 1)] } });
    r.config.stacking = true;
    const rv = run(r, { type: 'PLAY_CARDS', playerId: 'p0', cardIds: ['r1', 'r2'] });
    return rv.direction === 1 && rv.currentPlayerIndex === 1 ? true : 'reverse x2';
  });

  test('Stacking: penalties pass on and add up (+2 +2 -> +2 -> Wild +4) until someone takes them', () => {
    const s = scenario(4, {
      hands: {
        0: [act('a', 'red', 'draw2'), act('b', 'blue', 'draw2'), num('x', 'green', 1)],
        1: [act('c', 'yellow', 'draw2'), num('y', 'green', 2)],
        2: [act('w', 'wild', 'wild4'), num('z', 'green', 3)],
        3: [num('q', 'red', 3), num('q2', 'red', 4)]
      }
    });
    s.config.stacking = true;
    let st = run(s, { type: 'PLAY_CARDS', playerId: 'p0', cardIds: ['a', 'b'] });
    const p = st.pendingAction;
    if (st.phase !== 'penalty_stack' || p?.type !== 'penalty_stack' || p.total !== 4 || p.playerId !== 'p1') return 'first stack';
    if (applyAction(st, { type: 'DRAW_CARD', playerId: 'p1' }).ok) return 'drew instead of stack/accept';
    if (applyAction(st, { type: 'PLAY_CARD', playerId: 'p1', cardId: 'y' }).ok) return 'number accepted on stack';
    st = run(st, { type: 'PLAY_CARD', playerId: 'p1', cardId: 'c' });
    st = run(st, { type: 'PLAY_CARD', playerId: 'p2', cardId: 'w' });
    st = run(st, { type: 'CHOOSE_COLOR', playerId: 'p2', color: 'red' });
    const p2 = st.pendingAction;
    if (p2?.type !== 'penalty_stack' || p2.total !== 10 || p2.playerId !== 'p3' || p2.lastType !== 'wild4') return `wild4 stack ${JSON.stringify(p2)}`;
    const before = st.players[3].hand.length;
    st = run(st, { type: 'ACCEPT_PENALTY', playerId: 'p3' });
    return st.players[3].hand.length === before + 10 && st.currentPlayerIndex === 0 && st.phase === 'playing' ? true : 'accept';
  });


  test('Dealer: first dealer draws the highest card (ties redraw); dealer moves one seat per round, into new matches too', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { state } = createRound(mkPlayers(4), {}, { rand: seededRandom(seed) });
      const d = state.dealerDraw;
      if (!d) return 'no dealer draw';
      const last = d.rounds[d.rounds.length - 1];
      const top = Math.max(...last.map(x => x.card.value ?? 0));
      const winners = last.filter(x => x.card.value === top);
      if (winners.length !== 1 || winners[0].playerId !== d.dealerId) return `seed ${seed}: wrong dealer`;
      if (state.players[state.dealerIndex].id !== d.dealerId) return 'dealer index';
      if (state.startingPlayerIndex !== (state.dealerIndex + 1) % 4) return 'starter not left of dealer';
    }
    const s = scenario(3, { hands: { 0: [num('a', 'red', 1)], 1: [num('b', 'blue', 9)] } });
    s.config.targetScore = 0;
    const ended = run(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' });
    const next = createNextRound(ended, { newMatch: true, rand: seededRandom(2) }).state;
    return next.dealerIndex === (ended.dealerIndex + 1) % 3 && next.dealerDraw === null ? true : 'dealer did not move on';
  });

  test('Quiz: blocks play; +7/+5/+3 by step; three misses cost 7 (Normal floors at 0) / 28 (Super Extreme can go negative)', () => {
    const fresh = (intensity: 'normal' | 'superExtreme', score: number) => {
      const st = createRound(mkPlayers(3), { intensity, quiz: true }, { rand: seededRandom(5), dealerIndex: 0, now: 0 }).state;
      st.players[0].score = score;
      return st;
    };
    const st = fresh('normal', 0);
    if (!st.quiz || st.quiz.dealerId !== 'p0') return 'no quiz';
    const blocked = applyAction(st, { type: 'DRAW_CARD', playerId: st.players[st.currentPlayerIndex].id }, { now: 1 });
    if (blocked.ok || blocked.error !== 'errQuizActive') return 'play allowed during quiz';
    const wrongOf = (q: { answer: number }) => (q.answer + 1) % 4;
    const right1 = run(st, { type: 'QUIZ_ANSWER', playerId: 'p0', choice: st.quiz.question.answer });
    if (right1.quiz || right1.players[0].score !== 7) return `step1 ${right1.players[0].score}`;
    const miss1 = run(st, { type: 'QUIZ_ANSWER', playerId: 'p0', choice: wrongOf(st.quiz.question) });
    if (!miss1.quiz || miss1.quiz.step !== 1) return 'no second question';
    const right2 = run(miss1, { type: 'QUIZ_ANSWER', playerId: 'p0', choice: miss1.quiz.question.answer });
    if (right2.players[0].score !== 5) return 'step2 reward';
    const miss2 = run(miss1, { type: 'QUIZ_ANSWER', playerId: 'p0', choice: wrongOf(miss1.quiz.question) });
    const right3 = run(miss2, { type: 'QUIZ_ANSWER', playerId: 'p0', choice: miss2.quiz!.question.answer });
    if (right3.players[0].score !== 3) return 'step3 reward';
    const failed = run(miss2, { type: 'QUIZ_ANSWER', playerId: 'p0', choice: wrongOf(miss2.quiz!.question) });
    if (failed.quiz || failed.players[0].score !== 0) return `normal floor ${failed.players[0].score}`;
    let sx = fresh('superExtreme', 10);
    for (let i = 0; i < 3; i++) sx = run(sx, { type: 'QUIZ_ANSWER', playerId: 'p0', choice: wrongOf(sx.quiz!.question) });
    if (sx.players[0].score !== -18) return `super extreme ${sx.players[0].score}`;
    // Time up counts as a wrong answer, but only once the deadline passed.
    const early = applyAction(st, { type: 'TIMEOUT', playerId: 'p0' }, { now: st.quiz.deadline - 1 });
    const late = applyAction(st, { type: 'TIMEOUT', playerId: 'p0' }, { now: st.quiz.deadline });
    return !early.ok && late.ok && late.state.quiz?.step === 1 ? true : 'quiz timeout';
  });

  test('Extreme: turn timer passes the turn and draws 2; Super Extreme draws 4', () => {
    for (const [intensity, n] of [['extreme', 2], ['superExtreme', 4]] as const) {
      const s = scenario(3, { hands: { 0: [num('a', 'blue', 1), num('b', 'blue', 2)] } });
      s.config.intensity = intensity;
      s.turnDeadline = 1000;
      if (applyAction(s, { type: 'TIMEOUT', playerId: 'p0' }, { now: 999 }).ok) return 'timed out early';
      const t = applyAction(s, { type: 'TIMEOUT', playerId: 'p0' }, { now: 1000, rand: seededRandom(1) });
      if (!t.ok || t.state.players[0].hand.length !== 2 + n || t.state.currentPlayerIndex !== 1) return `${intensity} timeout`;
      if (!t.state.turnDeadline || t.state.turnDeadline <= 1000) return 'timer not restarted';
    }
    return true;
  });

  test('Extreme: last card must be a number; UNO catch +4', () => {
    const s = scenario(3, { hands: { 0: [act('sk', 'red', 'skip')], 1: [num('x', 'red', 1), num('y', 'red', 2)] } });
    s.config.intensity = 'extreme';
    const r = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'sk' });
    if (r.ok || r.error !== 'errLastCardNumber') return 'action card finish allowed';
    const u = scenario(3, { hands: { 0: [num('a', 'red', 1), num('b', 'blue', 2)] } });
    u.config.intensity = 'extreme';
    const forgot = run(u, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' });
    const caught = run(forgot, { type: 'CATCH_UNO', playerId: 'p1', targetId: 'p0' });
    return caught.players[0].hand.length === 5 ? true : 'catch not +4';
  });

  test('Extreme: losers pay 50% (Super Extreme 75%) of their own hand, negative allowed; switches turn features off', () => {
    const s = scenario(3, { hands: { 0: [num('a', 'red', 1)], 1: [act('k', 'blue', 'skip')], 2: [num('n', 'green', 9)] } });
    s.config.intensity = 'extreme';
    s.config.targetScore = 0;
    s.players[1].score = 5;
    const end = run(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' });
    const r = end.roundResult!;
    // Winner +29; Skip (20) -> -10; 9 -> -5 (4.5 rounded).
    if (end.players[0].score !== 29 || end.players[1].score !== -5 || end.players[2].score !== -5) return `scores ${end.players.map(p => p.score)}`;
    if (r.deltas.p1 !== -10 || r.deltas.p0 !== 29) return 'deltas';
    const sx = { ...s, config: { ...s.config, intensity: 'superExtreme' as const } };
    const endSx = run(sx, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' });
    if (endSx.roundResult!.deltas.p1 !== -15) return 'super extreme 75%';
    const off = { ...s, config: { ...s.config, extreme: { ...s.config.extreme, losersPay: false } } };
    if (run(off, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' }).players[1].score !== 5) return 'losersPay switch ignored';
    const noLast = scenario(3, { hands: { 0: [act('sk', 'red', 'skip')] } });
    noLast.config.intensity = 'extreme';
    noLast.config.extreme.lastCardNumber = false;
    if (!applyAction(noLast, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'sk' }).ok) return 'lastCardNumber switch ignored';
    const big = scenario(4, { hands: { 0: [act('d', 'red', 'draw2'), num('z', 'blue', 4)] } });
    big.config.intensity = 'superExtreme';
    big.players[1].hand = Array.from({ length: 24 }, (_, i) => num(`h${i}`, 'yellow', 3));
    const total = countAllCards(big);
    const out = run(big, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'd' });
    if (!out.players[1].eliminated || out.players[1].hand.length !== 0) return 'not knocked out';
    if (countAllCards(out) !== total) return 'cards lost on elimination';
    if (out.players[out.currentPlayerIndex].eliminated) return 'turn on eliminated player';
    if (!(out.players[1].score < 0)) return 'elimination not charged';
    // Last player standing wins the round when everyone else is knocked out.
    const two = scenario(2, { hands: { 0: [act('d2', 'red', 'draw2'), num('z', 'blue', 4)] } });
    two.config.intensity = 'superExtreme';
    two.players[1].hand = Array.from({ length: 24 }, (_, i) => num(`q${i}`, 'yellow', 3));
    const last = run(two, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'd2' });
    return (last.phase === 'round_over' || last.phase === 'match_over') && last.roundResult?.winnerId === 'p0' ? true : 'last player standing did not win';
  });

  test('Nusantara events: Gempa passes hands on, Banjir +2 each, Kemarau limits plays to the active color', () => {
    const always = (pick: number) => () => pick;
    const base = () => {
      const s = scenario(3, { hands: { 0: [num('a', 'red', 1), num('a2', 'red', 3)], 1: [num('b', 'blue', 2), num('b2', 'blue', 4)], 2: [num('c', 'green', 3), num('c2', 'red', 7)] } });
      s.config.events = true;
      s.eventCountdown = 1; // due on the next turn
      return s;
    };
    const g = applyAction(base(), { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' }, { rand: always(0) });
    if (!g.ok || g.state.lastEvent?.event !== 'gempa') return 'gempa not triggered';
    if (g.state.players[1].hand[0]?.id !== 'a2' || g.state.players[2].hand[0]?.id !== 'b') return 'gempa hands';
    const b = applyAction(base(), { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' }, { rand: always(0.25) });
    if (!b.ok || b.state.lastEvent?.event !== 'banjir' || b.state.players[1].hand.length !== 4) return 'banjir';
    const k = applyAction(base(), { type: 'PLAY_CARD', playerId: 'p0', cardId: 'a' }, { rand: always(0.85) });
    if (!k.ok || k.state.lastEvent?.event !== 'kemarau' || k.state.activeEvent?.event !== 'kemarau' || k.state.activeEvent.turnsLeft !== 3) return 'kemarau';
    const blue2 = applyAction({ ...k.state, config: { ...k.state.config, events: false } }, { type: 'PLAY_CARD', playerId: 'p1', cardId: 'b' });
    return !blue2.ok && blue2.error === 'errNoMatch' ? true : 'kemarau allowed a number match';
  });

  test('Nusantara events: random 3-10 laps apart, each stays on for one lap, never twice in a row', () => {
    const s = scenario(3, { hands: { 0: Array.from({ length: 60 }, (_, i) => num(`x${i}`, 'red', 5)), 1: Array.from({ length: 60 }, (_, i) => num(`y${i}`, 'red', 5)), 2: Array.from({ length: 60 }, (_, i) => num(`z${i}`, 'red', 5)) } });
    s.config.events = true;
    s.eventCountdown = 4 * 3;
    let st = s;
    const startedAt: number[] = [];
    const kinds: string[] = [];
    for (let turn = 1; turn <= 110; turn++) {
      const actor = st.players[st.currentPlayerIndex];
      const card = actor.hand.find(c => c.color === st.activeColor || c.value === 5) ?? actor.hand[0];
      const r = applyAction(st, { type: 'PLAY_CARD', playerId: actor.id, cardId: card.id }, { rand: seededRandom(turn) });
      if (!r.ok) return `turn ${turn}: ${r.error}`;
      if (r.effects.some(e => e.kind === 'event')) { startedAt.push(turn); kinds.push(r.state.activeEvent!.event); }
      st = r.state;
      // Keep everyone's hand red 5s so play never stalls (events may reshuffle hands).
      st.activeColor = 'red';
      for (const p of st.players) p.hand = p.hand.map(c => ({ ...c, color: 'red' as const, type: 'number' as const, value: 5 }));
    }
    // Lap = 3 turns: the first one is due at turn 12 here; after that the gaps are random 3-10 laps.
    if (startedAt[0] !== 12) return `first event at turn ${startedAt[0]}`;
    if (startedAt.length < 4) return `too few events: ${startedAt.join(',')}`;
    const gaps = startedAt.slice(1).map((t, i) => t - startedAt[i]);
    if (gaps.some(g => g < 9 || g > 30)) return `gaps ${gaps.join(',')}`;
    if (new Set(gaps).size < 2) return `gaps not random: ${gaps.join(',')}`;
    if (kinds.some((k, i) => i > 0 && k === kinds[i - 1])) return 'same event twice in a row';
    return true;
  });

  test('Dealer pick: players choose face-down cards, highest deals, ties re-pick, no quiz that round', () => {
    const seeds = mkPlayers(3);
    const T = Date.now() + 1e7; // well past every deadline set during the test
    const { state } = createRound(seeds, { quiz: true }, { rand: seededRandom(3), now: 0, pickDealer: true });
    const pick = state.dealerPick;
    if (!pick || pick.slots.length !== 7 || state.players.some(p => p.hand.length)) return 'no pick spread';
    if (applyAction(state, { type: 'DRAW_CARD', playerId: 'p0' }, { now: 1 }).ok) return 'play allowed during pick';
    // Force a tie between p0 and p1 on the first pick, p2 lower.
    pick.slots = pick.slots.map((c, i) => ({ ...c, value: [9, 9, 2, 5, 1, 0, 3][i] }));
    let st = state;
    st = run(st, { type: 'PICK_DEALER_CARD', playerId: 'p0', slot: 0 });
    if (applyAction(st, { type: 'PICK_DEALER_CARD', playerId: 'p1', slot: 0 }, { now: 2 }).ok) return 'slot taken twice';
    st = run(st, { type: 'PICK_DEALER_CARD', playerId: 'p1', slot: 1 });
    st = run(st, { type: 'PICK_DEALER_CARD', playerId: 'p2', slot: 2 });
    if (st.dealerPick?.stage !== 'reveal' || st.dealerPick.winnerId !== null) return 'tie not revealed';
    const early = applyAction(st, { type: 'TIMEOUT', playerId: 'p0' }, { now: 10 });
    if (early.ok) return 'reveal skipped early';
    const again = applyAction(st, { type: 'TIMEOUT', playerId: 'p0' }, { now: T, rand: seededRandom(4) });
    if (!again.ok || again.state.dealerPick?.stage !== 'pick' || again.state.dealerPick.contenders.join() !== 'p0,p1') return 'tie re-pick';
    st = again.state;
    st.dealerPick!.slots[3] = { ...st.dealerPick!.slots[3], value: 8 };
    st.dealerPick!.slots[4] = { ...st.dealerPick!.slots[4], value: 1 };
    if (applyAction(st, { type: 'PICK_DEALER_CARD', playerId: 'p2', slot: 3 }, { now: T }).ok) return 'non-tied player re-picked';
    st = run(st, { type: 'PICK_DEALER_CARD', playerId: 'p1', slot: 3 });
    // p0 runs out of time: a random free slot is picked for them.
    const auto = applyAction(st, { type: 'TIMEOUT', playerId: 'p0' }, { now: T + 1e7, rand: () => 0 });
    if (!auto.ok || auto.state.dealerPick?.stage !== 'reveal') return 'auto pick';
    st = auto.state;
    const winner = st.dealerPick!.winnerId;
    const dealt = applyAction(st, { type: 'TIMEOUT', playerId: 'p0' }, { now: T + 2e7, rand: seededRandom(9) });
    if (!dealt.ok || dealt.state.dealerPick !== null) return 'not dealt';
    const d = dealt.state;
    if (!winner || d.players[d.dealerIndex].id !== winner) return 'wrong dealer';
    if (d.quiz !== null) return 'quiz in the dealer-pick round';
    if (d.players.some(p => p.hand.length < 7)) return 'hands not dealt';
    if (d.currentPlayerIndex !== (d.dealerIndex + 1) % 3 && d.discardPile[0].type === 'number') return 'starter not left of dealer';
    if (!dealt.effects.some(e => e.kind === 'dealt')) return 'no dealt effect';
    // The next round rotates the dealer and brings the quiz back.
    const fin = { ...d, phase: 'round_over' as const };
    const next = createNextRound(fin, { rand: seededRandom(5) }).state;
    return next.dealerIndex === (d.dealerIndex + 1) % 3 && next.quiz !== null ? true : 'quiz not back in round 2';
  });

  test('Challenge result is kept for everyone: proof cards when caught, penalty when wrong', () => {
    const caught = scenario(3, { hands: { 0: [{ id: 'w4', color: 'wild', type: 'wild4', value: null }, num('r1', 'red', 1), num('g1', 'green', 2)] } });
    let st = run(caught, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w4' });
    st = run(st, { type: 'CHOOSE_COLOR', playerId: 'p0', color: 'blue' });
    const prevColor = (st.pendingAction as { previousColor: string }).previousColor;
    st = run(st, { type: 'RESOLVE_CHALLENGE', playerId: 'p1', challenge: true });
    const c = st.lastChallenge;
    if (!c || !c.success || c.penalizedId !== 'p0' || c.penalty !== 4) return `caught ${JSON.stringify(c)}`;
    if (!c.evidence.length || c.evidence.some(e => e.color !== prevColor)) return 'evidence';
    const honest = scenario(3, { hands: { 0: [{ id: 'w4', color: 'wild', type: 'wild4', value: null }, num('g1', 'green', 2)] } });
    honest.activeColor = 'red';
    let h = run(honest, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w4' });
    h = run(h, { type: 'CHOOSE_COLOR', playerId: 'p0', color: 'blue' });
    h = run(h, { type: 'RESOLVE_CHALLENGE', playerId: 'p1', challenge: true });
    const f = h.lastChallenge;
    return f && !f.success && f.penalizedId === 'p1' && f.penalty === 6 && f.evidence.length === 0 ? true : `failed ${JSON.stringify(f)}`;
  });

  test('Turn timer: grace after animations, longer clock when one human plays bots', () => {
    const vsBots = createRound(mkPlayers(4).map((p, i) => ({ ...p, isBot: i > 0 })), { intensity: 'superExtreme', quiz: false }, { rand: seededRandom(1), dealerIndex: 0, now: 0, startDelayMs: 1000 }).state;
    const vsHumans = createRound(mkPlayers(4).map(p => ({ ...p, isBot: false })), { intensity: 'superExtreme', quiz: false }, { rand: seededRandom(1), dealerIndex: 0, now: 0, startDelayMs: 1000 }).state;
    if (vsBots.turnDeadline !== 1000 + 12_000 + 1200) return `vs bots ${vsBots.turnDeadline}`;
    if (vsHumans.turnDeadline !== 1000 + 8_000 + 1200) return `vs humans ${vsHumans.turnDeadline}`;
    return true;
  });

  test('Bot simulation: 1000 full rounds (2-10 players, all modes, stacking on/off) conserve cards, never rejected, terminate', () => {
    for (let g = 0; g < 1000; g++) {
      const n = 2 + (g % 9);
      const rand = seededRandom(1000 + g);
      const intensity = (['normal', 'extreme', 'superExtreme'] as const)[g % 3];
      let { state } = createRound(mkPlayers(n).map(p => ({ ...p, isBot: true })),
        { deckVariant: g % 2 ? 'extended' : 'classic', targetScore: 0, intensity, stacking: g % 4 === 1, quiz: g % 5 !== 0, events: g % 3 !== 2 }, { rand, now: 0 });
      const total = countAllCards(state);
      let steps = 0;
      while (state.phase !== 'round_over' && state.phase !== 'match_over') {
        if (++steps > 5000) return `game ${g} did not finish`;
        const actor = actingPlayerId(state)!;
        const d = decideBotMove(state, actor, rand);
        if (!d) return `game ${g}: no decision in ${state.phase}`;
        if (d.callUnoFirst) {
          const u = applyAction(state, { type: 'CALL_UNO', playerId: actor }, { rand });
          if (u.ok) state = u.state;
        }
        const prevState = state;
        const r = applyAction(state, d.action, { rand });
        if (!r.ok) return `game ${g}: ${d.action.type} rejected (${r.error})`;
        state = r.state;
        if (countAllCards(state) !== total) return `game ${g}: card count changed`;
        const running = state.phase !== 'round_over' && state.phase !== 'match_over';
        // Stacked Skips must never give the turn straight back to the player (3+ players in).
        const act0 = d.action as { type: string; cardIds?: string[] };
        if (act0.type === 'PLAY_CARDS' && running && state.phase === 'playing' && !state.pendingAction && state.players.filter(p => !p.eliminated).length >= 3) {
          const played = prevState.players.find(p => p.id === d.action.playerId)?.hand.find(c => c.id === act0.cardIds![0]);
          if (played?.type === 'skip' && actingPlayerId(state) === d.action.playerId) return `game ${g}: skip stack looped back to ${d.action.playerId}`;
        }
        // A last-card Wild +4 legitimately waits for its color / challenge with an empty hand.
        const pend = state.pendingAction;
        const winningW4 = (pend?.type === 'wild4' || pend?.type === 'challenge_wild4') && pend.isWinningPlay;
        if (running && !winningW4 && state.players.some(p => !p.eliminated && p.hand.length === 0)) return `game ${g}: empty hand mid-round (${d.action.type})`;
      }
      // Losers pay round(hand x rate) in the Extreme modes.
      const rate = MODE_RULES[state.config.intensity].losersPayRate;
      for (const p of state.players) {
        if (p.id === state.roundResult!.winnerId || p.eliminated) continue;
        const want = rate ? -Math.round(handPoints(p.hand) * rate) : 0;
        if ((state.roundResult!.deltas[p.id] ?? 0) !== want && !(want === 0 && !state.roundResult!.deltas[p.id])) {
          return `game ${g}: ${p.id} delta ${state.roundResult!.deltas[p.id]} want ${want}`;
        }
      }
    }
    return true;
  });

  test('Seating: correct pod counts, distinct positions for 2-10 players', () => {
    for (let n = 2; n <= 10; n++) {
      const seats = computeSeatLayout(n, 0, 1280);
      if (seats.length !== n - 1) return `n=${n}`;
      const keys = new Set(seats.map(s => `${s.xPct},${s.yPct}`));
      if (keys.size !== seats.length) return `overlap n=${n}`;
      if (new Set(seats.map(s => s.playerIndex)).size !== n - 1 || seats.some(s => s.playerIndex === 0)) return `index n=${n}`;
    }
    return true;
  });

  return results;
}
