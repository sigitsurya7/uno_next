import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newDeck, shuffle, type PCard, type Suit } from '../cards';
import { HAND, compareHands, evaluate } from '../hands';
import { isFoul, matchup, naturalOf, rowValues, seatOf, settleChips, type Arrangement } from '../scoring';
import { bestArrangement } from '../arrange';
import { CHIP_PER_POINT, START_CHIPS, dealCapsaRound, everyoneSubmitted, newCapsaGame, resolveCapsaRound, submitArrangement } from '../game';

const c = (s: string): PCard => {
  const suit = s.slice(-1) as Suit;
  const r = s.slice(0, -1);
  const rank = ({ J: 11, Q: 12, K: 13, A: 14 } as Record<string, number>)[r] ?? Number(r);
  return { id: `${rank}${suit}`, rank, suit };
};
const cs = (s: string) => s.split(' ').map(c);
function seeded(seed: number) {
  let x = seed >>> 0;
  return () => { x = (x + 0x6d2b79f5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

test('Capsa: hand categories (including A-2-3-4-5 and royal flush)', () => {
  assert.equal(evaluate(cs('10S JS QS KS AS')).cat, HAND.straightFlush);
  assert.equal(evaluate(cs('10S JS QS KS AS')).royal, true);
  assert.equal(evaluate(cs('AS 2H 3C 4D 5S')).cat, HAND.straight);
  assert.equal(evaluate(cs('AS 2H 3C 4D 5S')).kick[0], 5);
  assert.equal(evaluate(cs('9S 9H 9C 4D 4S')).cat, HAND.fullHouse);
  assert.equal(evaluate(cs('9S 9H 9C 9D 4S')).cat, HAND.quads);
  assert.equal(evaluate(cs('2H 7H 9H JH KH')).cat, HAND.flush);
  assert.equal(evaluate(cs('9S 9H 4C 4D KS')).cat, HAND.twoPair);
  assert.equal(evaluate(cs('QS QH QC')).cat, HAND.trips);
  assert.ok(compareHands(evaluate(cs('AS AH 2C')), evaluate(cs('KS KH QC'))) > 0);
  assert.ok(compareHands(evaluate(cs('6S 7H 8C 9D 10S')), evaluate(cs('AS 2H 3C 4D 5S'))) > 0);
});

test('Capsa: foul when the back is weaker than the middle or the middle weaker than the front', () => {
  const ok: Arrangement = { front: cs('2S 3H 5C'), middle: cs('9S 9H 4C 6D 7S'), back: cs('KS KH KC 8D 8S') };
  assert.equal(isFoul(rowValues(ok)), false);
  const bad: Arrangement = { front: cs('AS AH 5C'), middle: cs('9S 10H 4C 6D 7S'), back: cs('KS KH KC 8D 8S') };
  assert.equal(isFoul(rowValues(bad)), true);
});

test('Capsa: sweep doubles, royalties add, a foul is swept', () => {
  const strong: Arrangement = { front: cs('QS QH QC'), middle: cs('9S 9H 9C 4D 4S'), back: cs('2C 3C 4C 5C 6C') };
  const weak: Arrangement = { front: cs('2S 3H 5D'), middle: cs('8S 10H JC 6D 7H'), back: cs('AS KH JD 9D 7S') };
  const a = seatOf([...strong.front, ...strong.middle, ...strong.back], strong);
  const b = seatOf([...weak.front, ...weak.middle, ...weak.back], weak);
  const m = matchup(a, b);
  assert.equal(m.sweep, 'a');
  // 3 rows x2 = 6, + front trips 3 + middle full house 2 + back straight flush 5 = 16
  assert.equal(m.points, 16);
  const foul: Arrangement = { front: cs('AS AH KD'), middle: cs('8S 10H JC 6D 7H'), back: cs('2S 3H 5D 9D 7S') };
  const f = seatOf([...foul.front, ...foul.middle, ...foul.back], foul);
  assert.ok(f.foul);
  const mf = matchup(b, f);
  assert.equal(mf.reason, 'foulB');
  assert.equal(mf.points, 6);
});

test('Capsa: special hands (dragon, six pairs) win outright', () => {
  assert.equal(naturalOf(cs('2S 3H 4C 5D 6S 7H 8C 9D 10S JH QC KD AS')), 'dragon');
  assert.equal(naturalOf(cs('2S 2H 4C 4D 6S 6H 8C 8D 10S 10H QC QD AS')), 'sixPairs');
  assert.equal(naturalOf(cs('2S 2H 4C 5D 6S 7H 8C 9D 10S JH QC KD AS')), null);
});

test('Capsa: chips are zero-sum and nobody goes below zero', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const chips = { a: 1000, b: 30, c: 500, d: 0 + 5 };
  const pts: Record<string, number> = { 'a|b': 40, 'a|c': -10, 'a|d': 20, 'b|c': -5, 'b|d': 3, 'c|d': 12 };
  const delta = settleChips(ids, chips, (x, y) => pts[`${x}|${y}`], CHIP_PER_POINT);
  assert.equal(Object.values(delta).reduce((s, n) => s + n, 0), 0);
  for (const id of ids) assert.ok(chips[id as keyof typeof chips] + delta[id] >= 0, id);
});

test('Capsa: the auto-arranger always finds a legal arrangement', () => {
  const rand = seeded(7);
  for (let i = 0; i < 60; i++) {
    const hand = shuffle(newDeck(), rand).slice(0, 13);
    const a = bestArrangement(hand);
    assert.equal(a.front.length + a.middle.length + a.back.length, 13);
    assert.equal(isFoul(rowValues(a)), false);
  }
});

test('Capsa: a bot-only game conserves chips and ends', () => {
  const rand = seeded(3);
  const seeds = [0, 1, 2, 3].map(i => ({ id: `p${i}`, name: `P${i}`, avatar: '', isBot: true }));
  let st = newCapsaGame(seeds, rand, 0);
  let rounds = 0;
  while (st.phase !== 'over' && rounds < 400) {
    for (const id of Object.keys(st.submitted)) st = submitArrangement(st, id, bestArrangement(st.hands[id]))!;
    assert.ok(everyoneSubmitted(st));
    st = resolveCapsaRound(st, 'p0');
    const total = st.players.reduce((s, p) => s + p.chips, 0);
    assert.equal(total, START_CHIPS * 4, `round ${rounds}`);
    assert.ok(st.players.every(p => p.chips >= 0));
    if (st.phase !== 'over') st = dealCapsaRound(st, rand, 0);
    rounds++;
  }
  assert.ok(rounds > 0);
});
