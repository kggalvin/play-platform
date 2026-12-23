import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { MemoryDurableStore } from '../../services/session-service/dist/src/store.js';
import { createRooms } from './rooms.mjs';

async function start(t, env = {}) {
  const rooms = createRooms(env);
  const server = createServer(rooms.handle);
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rooms.close();
  });
  const url = 'http://127.0.0.1:' + server.address().port + '/deck/';
  return async (op, body = {}, token, status = 200) => {
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = 'Bearer ' + token;
    const response = await fetch(url + op, {
      method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, status, op + ' ' + (data.error ?? response.status));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    if (status !== 200) {
      assert.deepEqual(Object.keys(data), ['error']);
      assert.ok(data.error);
    } else if (op === 'media') {
      assert.deepEqual(Object.keys(data).sort(), data.url ? ['token', 'url'] : ['url']);
    } else {
      const keys = ['code', 'me', 'host', 'players', 'game', 'epoch', 'gameCode', 'mediaEnabled'];
      if (data.game === 'charades') keys.push('scene', 'revision');
      if (op === 'create' || op === 'join') keys.push('token');
      assert.deepEqual(Object.keys(data).sort(), keys.sort());
      for (const p of data.players) {
        assert.deepEqual(Object.keys(p).sort(), ['friend', 'id', 'name']);
        if (p.friend !== null) assert.deepEqual(Object.keys(p.friend).sort(), ['icon', 'name', 'style']);
      }
    }
    return data;
  };
}

test('switches retain the platform session, media room and seats across new instances', async t => {
  const post = await start(t);
  const updates = t.mock.method(MemoryDurableStore.prototype, 'updateActiveGame');
  const host = await post('create', { name: '  Ada  ' });
  assert.match(host.code, /^[A-Z]{4}$/);
  assert.equal(host.host, host.me);
  assert.equal(host.game, 'lobby');
  assert.equal(host.epoch, 0);
  assert.equal(host.gameCode, null);
  const guest = await post('join', { code: host.code.toLowerCase(), name: 'Bea' });
  assert.deepEqual(guest.players, [{ id: host.me, name: 'Ada', friend: null }, { id: guest.me, name: 'Bea', friend: null }]);
  assert.notEqual(guest.me, host.me);
  assert.notEqual(guest.token, host.token);
  const games = ['graphogram', 'sherlock-hmmms', 'sticky-fingers', 'sticky-fingers', 'lobby'];
  const ids = new Set(), mediaRooms = new Set(), instances = new Set();
  for (const [index, game] of games.entries()) {
    const next = await post('switch', { game }, host.token);
    assert.equal(next.epoch, index + 1);
    assert.equal(next.game, game);
    assert.equal(next.gameCode, null);
    const update = updates.mock.calls[index];
    const session = await update.this.getSession(update.arguments[0]);
    ids.add(session.sessionId);
    mediaRooms.add(session.mediaRoomId);
    instances.add(session.gameInstanceId);
    assert.equal(next.epoch, session.switchEpoch);
    assert.equal(next.host, session.hostParticipantId);
    if (game !== 'lobby') {
      await post('ready', { epoch: next.epoch, gameCode: 'abc' }, host.token);
    }
    const restored = await post('state', {}, guest.token);
    assert.deepEqual(restored, { ...next, me: guest.me, gameCode: game === 'lobby' ? null : 'ABC' });
    assert.deepEqual(restored.players, guest.players);
    assert.deepEqual(await post('state', {}, guest.token), restored);
  }
  assert.equal(ids.size, 1);
  assert.equal(mediaRooms.size, 1);
  assert.equal(instances.size, games.length);
});

test('only the host can switch or publish once per epoch, including retries and delayed frames', async t => {
  const post = await start(t);
  const host = await post('create', { name: 'A' });
  const guest = await post('join', { code: host.code, name: 'B' });
  const other = await post('create', { name: 'A' });
  const game = 'sherlock-hmmms';
  const ready = { epoch: 1, gameCode: 'XYZ' };
  await post('state', { code: host.code }, undefined, 401);
  await post('state', {}, host.token + 'bad', 401);
  await post('switch', { game, host: guest.me, me: host.me }, guest.token, 403);
  await post('switch', { game: 'unknown' }, host.token, 400);
  await post('ready', { ...ready, epoch: 0 }, host.token, 409);
  await post('switch', { game }, host.token);
  await post('ready', ready, guest.token, 403);
  await post('ready', { ...ready, gameCode: 'X4Y' }, host.token, 400);
  await post('ready', { ...ready, epoch: '1' }, host.token, 409);
  const first = await post('ready', ready, host.token);
  assert.deepEqual(await post('ready', ready, host.token), first);
  await post('ready', { ...ready, gameCode: 'NEW' }, host.token, 409);
  assert.equal((await post('state', { code: host.code }, other.token)).gameCode, null);
  assert.equal((await post('join', { code: host.code, name: 'C' })).gameCode, 'XYZ');
  await post('switch', { game, epoch: 1 }, host.token);
  await post('ready', ready, host.token, 409);
  await post('switch', { game: 'lobby', epoch: 1 }, host.token, 409);
  assert.equal((await post('state', {}, guest.token)).gameCode, null);
});

test('an eighth seat is atomic and can be reused after guests leave, even after seven invite redemptions', async t => {
  const post = await start(t);
  const host = await post('create', { name: 'Host' });
  const join = name => post('join', { name, code: host.code });
  await Promise.all(Array.from({ length: 6 }, (_, i) => join('Player ' + i)));
  const results = await Promise.allSettled([join('Seven'), join('Eight')]);
  const winners = results.filter(r => r.status === 'fulfilled');
  assert.equal(winners.length, 1);
  assert.match(results.find(r => r.status === 'rejected').reason.message, /full/);
  let player = winners[0].value;
  assert.equal(player.players.length, 8);
  for (let i = 0; i < 3; i++) {
    assert.equal((await post('leave', {}, player.token)).players.length, 7);
    await post('state', {}, player.token, 401);
    const next = await join('Returning');
    assert.notEqual(next.me, player.me);
    assert.equal(next.players.length, 8);
    player = next;
  }
  assert.deepEqual((await post('leave', {}, host.token)).players, []);
  await post('state', {}, host.token, 401);
  await post('state', {}, player.token, 401);
  await post('join', { code: host.code, name: 'New' }, undefined, 404);
});

test('invalid input and duplicate names never take a seat', async t => {
  const post = await start(t);
  await post('bad', {}, undefined, 404);
  await post('create', '{', undefined, 400);
  await post('create', { name: 'x'.repeat(32768) }, undefined, 413);
  for (const name of ['', '    ', false, 'x'.repeat(21), 'two\nlines']) {
    await post('create', { name }, undefined, 400);
  }
  const { code, token } = await post('create', { name: 'Anna' });
  await post('join', { code, name: ' ANNA ' }, undefined, 409);
  await post('join', { code: code + 'A', name: 'B' }, undefined, 400);
  await post('join', { code, name: 'x'.repeat(20) });
  assert.equal((await post('state', {}, token)).players.length, 2);
});

test('host and guests can update their own lobby profile. Friends are public and take no seats', async t => {
  const post = await start(t);
  const host = await post('create', { name: 'Host' });
  const guest = await post('join', { code: host.code, name: 'Guest' });
  const friend = { name: 'Echo', style: 'curious', icon: 'eye' };
  const updated = await post('profile', {
    name: '   Bea  ', friend: { ...friend, name: ' Echo ', secret: 'private' },
    me: host.me, id: host.me, role: 'host',
  }, guest.token);
  const players = [guest.players[0], { id: guest.me, name: 'Bea', friend }];
  assert.deepEqual(updated, {
    players, code: host.code, epoch: 0, game: 'lobby', gameCode: null, host: host.me, me: guest.me, mediaEnabled: false,
  });
  assert.deepEqual((await post('state', {}, host.token)).players, players);
  await post('switch', { game: 'graphogram' }, guest.token, 403);
  const own = { name: 'z'.repeat(18), style: 'dry', icon: 'star' };
  const both = await post('profile', { name: 'HOST', friend: own }, host.token);
  assert.deepEqual(both.players, [{ id: host.me, name: 'HOST', friend: own }, players[1]]);
  const renamed = await post('profile', { name: 'x'.repeat(20) }, host.token);
  assert.deepEqual(renamed.players[0].friend, own);
  const clear = await post('profile', { name: 'Bea', friend: null }, guest.token);
  assert.equal(clear.players[1].friend, null);
  assert.deepEqual(clear.players[0].friend, own);
  for (let i = 0; i < 6; i++) {
    const joined = await post('join', { code: host.code, name: 'Guest ' + i });
    assert.deepEqual(joined.players.slice(0, 2), clear.players);
  }
  const final = await post('profile', { name: 'Bea', friend: { ...friend, style: 'bold', icon: 'orbit' } }, guest.token);
  assert.equal(final.players.length, 8);
  await post('leave', {}, guest.token);
  await post('profile', { name: 'Gone', friend }, guest.token, 401);
  const replacement = await post('join', { code: host.code, name: 'Bea' });
  assert.equal(replacement.players.at(-1).friend, null);
});

test('profile validation is atomic and rejects unauthenticated edits and edits during games', async t => {
  const post = await start(t);
  const host = await post('create', { name: 'Ada' });
  const guest = await post('join', { name: 'Bea', code: host.code });
  const friend = { name: 'Echo', style: 'dry', icon: 'orbit' };
  const before = await post('profile', { name: 'Bea', friend }, guest.token);
  await post('profile', { name: 'Chris', friend }, undefined, 401);
  await post('profile', { name: ' ADA ', friend: null }, guest.token, 409);
  for (const name of [null, '', 'x'.repeat(21), 'two\nlines']) {
    await post('profile', { name, friend: null }, guest.token, 400);
  }
  for (const invalid of [
    false, [], {}, { ...friend, style: 'unknown' }, { ...friend, icon: 'bad' },
    { ...friend, name: '' }, { ...friend, name: 'x'.repeat(19) }, { ...friend, name: 'a\nb' },
  ]) {
    await post('profile', { name: 'Chris', friend: invalid }, guest.token, 400);
    assert.deepEqual(await post('state', {}, guest.token), before);
  }
  await post('switch', { game: 'graphogram' }, host.token);
  for (const player of [guest, host]) {
    await post('profile', { name: 'Chris', friend: null }, player.token, 409);
  }
  const lobby = await post('switch', { game: 'lobby' }, host.token);
  assert.deepEqual(lobby.players, before.players);
  const after = await post('profile', { name: 'Chris', friend: null }, guest.token);
  assert.equal(after.epoch, lobby.epoch);
  assert.deepEqual(after.players[1], { id: guest.me, name: 'Chris', friend: null });
});

test('polling refreshes a seat. Idle guests expire and an idle host closes the room', async t => {
  const post = await start(t);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const host = await post('create', { name: 'A' });
  const guest = await post('join', { name: 'B', code: host.code });
  now += 9 * 60_000;
  assert.equal((await post('state', {}, host.token)).players.length, 2);
  now += 60_000;
  await post('state', {}, guest.token, 401);
  const another = await post('join', { name: 'B', code: host.code });
  now += 9 * 60_000;
  await post('state', {}, another.token, 401);
  await post('join', { name: 'C', code: host.code }, undefined, 404);
});

const livekit = {
  DECK_LIVEKIT_KEY: 'deck-test',
  DECK_LIVEKIT_SECRET: randomBytes(32).toString('hex'),
  DECK_LIVEKIT_URL: 'ws://127.0.0.1:17980',
};

test('only active seats can get a short-lived grant for their own persistent media room', async t => {
  const post = await start(t, livekit);
  const host = await post('create', { name: 'Mira' });
  const guest = await post('join', { code: host.code, name: 'Sam' });
  const other = await post('create', { name: 'Mira' });
  assert.ok(host.mediaEnabled && guest.mediaEnabled);
  await post('media', { code: host.code, me: host.me }, undefined, 401);
  await post('media', {}, 'invalid', 401);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(livekit.DECK_LIVEKIT_SECRET),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  async function grant(seat) {
    const now = Math.floor(Date.now() / 1000);
    const { url, token } = await post('media', {
      participantId: other.me, mediaRoomId: 'other-room', roomAdmin: true, canPublishData: true,
    }, seat.token);
    assert.equal(url, livekit.DECK_LIVEKIT_URL);
    assert.notEqual(token, seat.token);
    const [header, payload, signature] = token.split('.');
    assert.equal(await crypto.subtle.verify('HMAC', key, Buffer.from(signature, 'base64url'),
      enc.encode(header + '.' + payload)), true);
    const decode = text => JSON.parse(Buffer.from(text, 'base64url'));
    assert.deepEqual(decode(header), { alg: 'HS256', typ: 'JWT' });
    const claims = decode(payload);
    assert.equal(claims.sub, seat.me);
    assert.equal(claims.iss, livekit.DECK_LIVEKIT_KEY);
    assert.ok(claims.nbf <= now && claims.exp > now && claims.exp <= now + 121);
    assert.ok(claims.video.room && claims.video.room !== 'other-room');
    assert.deepEqual(claims.video, {
      room: claims.video.room, roomJoin: true, canSubscribe: true,
      canPublish: true, canPublishSources: ['camera', 'microphone'], canPublishData: false,
    });
    await post('state', {}, token, 401);
    return claims.video.room;
  }
  const mediaRoom = await grant(host);
  assert.equal(await grant(guest), mediaRoom);
  assert.notEqual(await grant(other), mediaRoom);
  await post('profile', { name: 'Sam II' }, guest.token);
  for (const game of ['graphogram', 'sherlock-hmmms', 'lobby']) {
    assert.equal((await post('switch', { game }, host.token)).mediaEnabled, true);
    assert.equal(await grant(host), mediaRoom);
    assert.equal(await grant(guest), mediaRoom);
  }
  await post('leave', {}, guest.token);
  await post('media', {}, guest.token, 401);
  const late = await post('join', { code: host.code, name: 'Sam' });
  assert.notEqual(late.me, guest.me);
  assert.equal(await grant(late), mediaRoom);
  await post('leave', {}, host.token);
  await post('media', {}, host.token, 401);
  await post('media', {}, late.token, 401);
});

test('missing or unusable media configuration keeps rooms playable without issuing grants', async t => {
  for (const env of [
    {}, { ...livekit, DECK_LIVEKIT_SECRET: '' },
    { ...livekit, DECK_LIVEKIT_URL: 'ws://nonlocal.example' },
    { ...livekit, DECK_LIVEKIT_URL: 'wss://user:password@example.com' },
    { ...livekit, DECK_LIVEKIT_URL: 'not a url' },
  ]) {
    const post = await start(t, env);
    const host = await post('create', { name: 'Mira' });
    assert.equal(host.mediaEnabled, false);
    assert.deepEqual(await post('media', {}, host.token), { url: null });
    await post('media', {}, undefined, 401);
    assert.equal((await post('switch', { game: 'graphogram' }, host.token)).mediaEnabled, false);
  }
});

test('Charades keeps prompts private until reveal, scores a correct guess once and fences old actions', async t => {
  const post = await start(t);
  const host = await post('create', { name: 'A' });
  const guest = await post('join', { code: host.code, name: 'B' });
  const { epoch, revision, scene } = await post('switch', { game: 'charades' }, host.token);
  assert.equal(revision, 0);
  assert.equal(scene.phase, 'idle');
  const action = (player, actionId, type, payload = {}, status = 200) =>
    post('action', { epoch, actionId, type, payload }, player.token, status);
  await action(guest, 'guest-ready', 'ready');
  await action(host, 'host-ready', 'ready');
  await action(guest, 'forged-start', 'next', { turn: scene.turn }, 409);
  const started = await action(host, 'start-round', 'next', { turn: scene.turn });
  assert.equal(started.scene.actor, guest.me);
  assert.equal(started.scene.phase, 'playing');
  assert.equal(started.revision, 3);
  assert.ok(!Object.hasOwn(started.scene, 'prompt'));
  const asHost = await post('state', { me: guest.me }, host.token);
  assert.ok(!Object.hasOwn(asHost.scene, 'prompt'));
  assert.equal(asHost.revision, started.revision);
  const { scene: acting } = await post('state', {}, guest.token);
  assert.ok(acting.prompt);
  assert.ok(!Object.hasOwn(acting, 'deck'));
  const guess = { turn: acting.turn, text: acting.prompt };
  const result = await action(host, 'correct-guess', 'guess', guess);
  assert.equal(result.scene.phase, 'reveal');
  assert.equal(result.scene.prompt, acting.prompt);
  assert.equal(result.scene.winner, host.me);
  assert.deepEqual(result.scene.players.map(p => p.points), [1, 1]);
  const retry = await action(host, 'correct-guess', 'guess', guess);
  assert.equal(retry.revision, result.revision);
  assert.deepEqual(retry.scene.players, result.scene.players);
  await post('switch', { game: 'lobby', epoch }, host.token);
  await action(guest, 'late-ready', 'ready', {}, 409);
  const again = await post('switch', { game: 'charades' }, host.token);
  await action(guest, 'late-ready', 'ready', {}, 409);
  const fresh = await post('state', {}, host.token);
  assert.equal(fresh.revision, again.revision);
  assert.deepEqual(fresh.scene.players, []);
});

test('a departing Charades actor releases the seat and the host can direct the next round', async t => {
  const post = await start(t);
  const host = await post('create', { name: 'A' });
  const guest = await post('join', { code: host.code, name: 'B' });
  const { epoch } = await post('switch', { game: 'charades' }, host.token);
  const action = (player, actionId, type, payload = {}, status = 200) =>
    post('action', { epoch, actionId, type, payload }, player.token, status);
  await action(guest, 'take-seat', 'ready');
  await action(host, 'take-seat', 'ready');
  const opening = await action(host, 'start', 'next', { turn: 0 });
  assert.equal(opening.scene.actor, guest.me);
  const changes = { turn: 1, seconds: 15, prompts: ['Looking for the moon'] };
  await action(guest, 'guest-direct', 'direct', changes, 409);
  const changed = await action(host, 'host-direct', 'direct', changes);
  assert.equal(changed.scene.deadline, opening.scene.deadline);
  assert.ok(!Object.hasOwn(changed.scene, 'prompt'));
  await post('leave', {}, guest.token);
  await action(guest, 'wrong-seat', 'ready', {}, 401);
  const { scene } = await post('state', {}, host.token);
  assert.equal(scene.phase, 'reveal');
  assert.equal(scene.reason, 'Actor left');
  assert.deepEqual(scene.players, [{ id: host.me, points: 0 }]);
  const next = await action(host, 'next-round', 'next', { turn: scene.turn });
  assert.equal(next.scene.actor, host.me);
  assert.equal(next.scene.seconds, 15);
  assert.equal(next.scene.prompt, changes.prompts[0]);
});
