import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from '../roomManager';
import { actingPlayerId, countAllCards, decideBotMove, seededRandom } from '../../src/engine/index';
import { expandLobby, type ServerMsg, type WireLobby } from '../../src/services/multiplayer/wire';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Fake socket client recording every message. */
function client(rm: RoomManager, playerId: string, secret = `s_${playerId}`) {
  const inbox: ServerMsg[] = [];
  const id = rm.connect(m => inbox.push(m));
  const c = {
    id, inbox, playerId,
    send: (m: unknown) => rm.handle(id, m),
    lobby: (): WireLobby | null => {
      for (let i = inbox.length - 1; i >= 0; i--) { const m = inbox[i]; if (m.t === 'lobby') return m.lobby; }
      return null;
    },
    errors: () => inbox.filter((m): m is Extract<ServerMsg, { t: 'error' }> => m.t === 'error').map(m => m.error)
  };
  c.send({ t: 'hello', playerId, secret, name: playerId.toUpperCase(), avatar: '' });
  return c;
}

test('online rooms: create, join, start, hidden hands, full round with 2 humans + bot', async () => {
  const rm = new RoomManager({ rand: seededRandom(42), botDelay: [1, 3], pickDealer: false });
  const a = client(rm, 'alice');
  const b = client(rm, 'bob');
  a.send({ t: 'create', nonce: 'n1', name: 'Table', maxPlayers: 4, isPublic: true, config: { deckVariant: 'extended', stacking: true, intensity: 'extreme', targetScore: 0 } });
  const code = a.lobby()!.code;
  assert.equal(code.length, 6);

  const listing: ServerMsg[] = [];
  const lister = rm.connect(m => listing.push(m));
  rm.handle(lister, { t: 'hello', playerId: 'eve', secret: 'x', name: 'Eve', avatar: '' });
  rm.handle(lister, { t: 'list' });
  const list = listing.find(m => m.t === 'lobbies');
  assert.ok(list && list.t === 'lobbies' && list.list.some(l => l.code === code), 'public room listed');

  b.send({ t: 'join', nonce: 'n2', code: code.toLowerCase() });
  assert.equal(a.lobby()!.players.length, 2);
  b.send({ t: 'start', nonce: 'n3' });
  assert.ok(b.errors().includes('errCannotPlay'), 'non-host cannot start');
  b.send({ t: 'ready', ready: true });
  a.send({ t: 'addBot' });
  a.send({ t: 'start', nonce: 'n4' });

  const view = b.lobby()!;
  assert.ok(view.game, 'game started');
  const g = view.game!;
  assert.equal((g as unknown as { drawPile?: unknown }).drawPile, undefined, 'draw pile not sent');
  assert.ok(g.drawCount > 100, 'draw count sent (2 decks)');
  const aliceInBob = g.players.find(p => p.id === 'alice')!;
  assert.ok(aliceInBob.hand.every(c => c.id.startsWith('hidden_')), "alice's hand hidden from bob");
  assert.ok(g.players.find(p => p.id === 'bob')!.hand.every(c => !c.id.startsWith('hidden_')), 'own hand visible');
  assert.equal(g.config.intensity, 'extreme');
  assert.equal(g.config.stacking, true);

  // Someone else's action is rejected.
  a.send({ t: 'action', nonce: 'x', action: { type: 'DRAW_CARD', playerId: 'bob' }, version: g.version });
  assert.ok(a.errors().includes('errNotTurn'));

  // Both humans play with the bot policy on their own (redacted) views until the round ends.
  const total = countAllCards(rm.debugRoom(code)!.game!);
  const rand = seededRandom(7);
  for (let i = 0; i < 4000; i++) {
    const real = rm.debugRoom(code)!.game!;
    assert.equal(countAllCards(real), total, 'card count constant');
    if (real.phase === 'round_over' || real.phase === 'match_over') break;
    const actor = actingPlayerId(real);
    for (const c of [a, b]) {
      if (actor !== c.playerId) continue;
      const st = expandLobby(c.lobby()!).game!;
      const d = decideBotMove(st, c.playerId, rand);
      if (d) c.send({ t: 'action', nonce: `a${i}`, action: d.action, version: st.version });
    }
    await sleep(2);
  }
  const end = rm.debugRoom(code)!.game!;
  assert.ok(end.phase === 'match_over', `round finished (phase ${end.phase})`);
  const endView = b.lobby()!.game!;
  assert.ok(endView.players.every(p => p.hand.every(c => !c.id.startsWith('hidden_'))), 'hands revealed at round end');
});

test('online rooms: identity is bound by secret; reconnect restores the seat; bots cover disconnects', async () => {
  const rm = new RoomManager({ rand: seededRandom(3), botDelay: [1, 2], pickDealer: false });
  const a = client(rm, 'ana');
  const b = client(rm, 'budi');
  a.send({ t: 'create', nonce: 'n', name: 'T', maxPlayers: 3, isPublic: false, config: {} });
  const code = a.lobby()!.code;
  b.send({ t: 'join', nonce: 'j', code });
  b.send({ t: 'ready', ready: true });
  a.send({ t: 'start', nonce: 's' });

  const thief = client(rm, 'ana', 'wrong-secret');
  assert.ok(thief.errors().includes('errIdentity'), 'id hijack rejected');

  rm.disconnect(a.id);
  const room = rm.debugRoom(code)!;
  assert.equal(room.game!.players.find(p => p.id === 'ana')!.connected, false);
  assert.equal(room.hostId, 'budi', 'host moved to the connected human');
  const v0 = room.game!.version;
  // Bob keeps playing his turns; Ana's turns are played by the server.
  const rand = seededRandom(9);
  for (let i = 0; i < 200 && rm.debugRoom(code)!.game!.version < v0 + 12; i++) {
    const real = rm.debugRoom(code)!.game!;
    if (real.phase === 'round_over' || real.phase === 'match_over') break;
    if (actingPlayerId(real) === 'budi') {
      const st = expandLobby(b.lobby()!).game!;
      const d = decideBotMove(st, 'budi', rand);
      if (d) b.send({ t: 'action', nonce: `b${i}`, action: d.action, version: st.version });
    }
    await sleep(3);
  }
  assert.ok(rm.debugRoom(code)!.game!.version > v0 + 2, 'game progressed while ana was away');

  const back = client(rm, 'ana');
  const welcome = back.inbox.find(m => m.t === 'welcome');
  assert.ok(welcome && welcome.t === 'welcome' && welcome.roomCode === code, 'welcome tells the room to rejoin');
  assert.equal(rm.debugRoom(code)!.game!.players.find(p => p.id === 'ana')!.connected, true, 'seat restored');
  assert.ok(back.lobby()?.game, 'state pushed on reconnect');
});

test('online rooms: waiting-room reload grace keeps the player; leaving deletes an empty room', async () => {
  const rm = new RoomManager({ waitingGraceMs: 30 });
  const a = client(rm, 'host1');
  a.send({ t: 'create', nonce: 'n', name: 'T', maxPlayers: 4, isPublic: true, config: {} });
  const code = a.lobby()!.code;
  rm.disconnect(a.id);
  const a2 = client(rm, 'host1');
  a2.send({ t: 'join', nonce: 'j', code });
  await sleep(60);
  assert.ok(rm.debugRoom(code), 'room survived a quick reload');
  a2.send({ t: 'leave' });
  assert.equal(rm.debugRoom(code), null, 'room deleted when the last human leaves');
});

test('online rooms: quiz answer key and Extreme card counts never reach clients', () => {
  const rm = new RoomManager({ rand: seededRandom(11), botDelay: [5000, 6000], pickDealer: false });
  const a = client(rm, 'host');
  const b = client(rm, 'guest');
  a.send({ t: 'create', nonce: 'n', name: 'T', maxPlayers: 3, isPublic: false, config: { intensity: 'extreme', quiz: true } });
  const code = a.lobby()!.code;
  b.send({ t: 'join', nonce: 'j', code });
  b.send({ t: 'ready', ready: true });
  a.send({ t: 'addBot' });
  a.send({ t: 'start', nonce: 's' });
  const real = rm.debugRoom(code)!.game!;
  assert.ok(real.quiz && real.quiz.question.answer >= 0, 'server knows the answer');
  for (const c of [a, b]) {
    const g = c.lobby()!.game!;
    assert.equal(g.quiz!.question.answer, -1, 'answer hidden from every client, the dealer included');
    for (const p of g.players) {
      if (p.id === c.playerId) continue;
      assert.equal(p.hand.length, 0);
      assert.equal(p.countHidden, true, 'opponent count hidden in Extreme');
    }
  }
  // A client cannot fire timeouts itself.
  a.send({ t: 'action', nonce: 'x', action: { type: 'TIMEOUT', playerId: 'host' }, version: real.version });
  assert.ok(a.errors().includes('errCannotPlay'));
});

test('online rooms: players pick the first dealer; face-down values stay secret until the flip', async () => {
  const rm = new RoomManager({ rand: seededRandom(21), botDelay: [5, 10] });
  const a = client(rm, 'p1');
  const b = client(rm, 'p2');
  a.send({ t: 'create', nonce: 'n', name: 'T', maxPlayers: 3, isPublic: false, config: { quiz: true } });
  const code = a.lobby()!.code;
  b.send({ t: 'join', nonce: 'j', code });
  b.send({ t: 'ready', ready: true });
  a.send({ t: 'addBot' });
  a.send({ t: 'start', nonce: 's' });
  const real = rm.debugRoom(code)!.game!;
  assert.ok(real.dealerPick && real.dealerPick.stage === 'pick', 'pick phase first');
  assert.ok(real.players.every(p => p.hand.length === 0), 'nothing dealt yet');
  const view = b.lobby()!.game!;
  assert.ok(view.dealerPick!.slots.every(c => c.value === null), 'values hidden while picking');
  a.send({ t: 'action', nonce: 'x1', action: { type: 'PICK_DEALER_CARD', playerId: 'p1', slot: 0 }, version: real.version });
  const v1 = rm.debugRoom(code)!.game!.version;
  b.send({ t: 'action', nonce: 'x2', action: { type: 'PICK_DEALER_CARD', playerId: 'p2', slot: 0 }, version: v1 });
  assert.ok(b.errors().includes('errInvalidTarget'), 'a taken card cannot be picked again');
  b.send({ t: 'action', nonce: 'x3', action: { type: 'PICK_DEALER_CARD', playerId: 'p2', slot: 1 }, version: v1 });
  await sleep(60); // the bot picks
  const reveal = b.lobby()!.game!;
  assert.equal(reveal.dealerPick?.stage, 'reveal', 'flipped once everyone picked');
  const shown = reveal.dealerPick!.slots.filter(c => c.value !== null).length;
  assert.equal(shown, 3, 'only the picked cards are shown');
  // After the reveal (and any tie-break picks by the clock), the dealer deals without a quiz.
  for (let i = 0; i < 40 && rm.debugRoom(code)!.game!.dealerPick; i++) {
    const g = rm.debugRoom(code)!.game!;
    for (const c of [a, b]) {
      if (g.dealerPick?.stage === 'pick' && g.dealerPick.contenders.includes(c.playerId) && g.dealerPick.picks[c.playerId] === undefined) {
        const taken = new Set([...g.dealerPick.used, ...Object.values(g.dealerPick.picks)]);
        const slot = g.dealerPick.slots.findIndex((_, i2) => !taken.has(i2));
        c.send({ t: 'action', nonce: `t${i}${c.playerId}`, action: { type: 'PICK_DEALER_CARD', playerId: c.playerId, slot }, version: g.version });
      }
    }
    await sleep(250);
  }
  const dealt = rm.debugRoom(code)!.game!;
  assert.equal(dealt.dealerPick, null, 'dealer picked');
  assert.ok(dealt.players.every(p => p.hand.length >= 7), 'cards dealt');
  assert.equal(dealt.quiz, null, 'no quiz in the dealer-pick round');
});
