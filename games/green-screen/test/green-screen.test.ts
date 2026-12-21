import test from 'node:test';
import assert from 'node:assert/strict';
import { type ActionContext, SCOPE_BY_ROLE } from '@play-platform/contracts';
import { AuthoritativeRuntime } from '@play-platform/game-runtime';
import { runtime, type GreenState } from '../src/index.js';
import { places } from '../src/green-places.js';
import { wearables } from '../src/green-wear.js';

test('original sets, wardrobe, shared layout and prop passing use authenticated actors', async () => {
  const authority = new AuthoritativeRuntime(runtime);
  await authority.createInstance({ sessionId: 'session', gameInstanceId: 'game', seed: 'seed' });
  const host: ActionContext = { sessionId: 'session', gameInstanceId: 'game', actorId: 'host', actorKind: 'human', grantedScopes: SCOPE_BY_ROLE.host };
  const guest = { ...host, actorId: 'guest', grantedScopes: SCOPE_BY_ROLE.player };
  let counter = 0;
  const submit = (actor: ActionContext, type: string, payload: unknown = {}) => authority.submit('game', actor, { actionId: String(counter++), type, payload });
  const state = async () => (await authority.snapshotFor('game'))!.state as GreenState;
  assert.equal(places.length, 90);
  assert.ok(wearables.length >= 30);
  await submit(host, 'ready'); await submit(guest, 'ready');
  await submit(guest, 'place', { id: places[1]!.id });
  assert.equal((await state()).place, places[1]!.id);
  await submit(host, 'move', { x: 200, bottom: -100, actorId: 'guest' });
  assert.equal((await state()).people[0]!.x, 96);
  assert.equal((await state()).people[0]!.bottom, -32);
  assert.equal((await state()).people[1]!.x, 75);
  const prop = wearables.find(item => item.group === 'Props')!;
  await submit(host, 'wear', { id: prop.id });
  await submit(host, 'pass', { to: 'guest' });
  assert.deepEqual((await state()).people[0]!.items, []);
  assert.deepEqual((await state()).people[1]!.items, [prop.id]);
  assert.equal((await submit(host, 'pass', { to: 'guest' })).receipt.status, 'rejected');
  await submit(host, 'line'); await submit(host, 'swap'); await submit(host, 'spot');
  assert.ok((await state()).spot);
  for (const [type, payload] of [['place', { id: 'missing' }], ['wear', { id: 'missing' }], ['move', { x: NaN, bottom: 0 }]] as const) {
    assert.equal((await submit(host, type, payload)).receipt.status, 'rejected');
  }
  assert.equal((await submit({ ...guest, grantedScopes: SCOPE_BY_ROLE.observer }, 'ready')).receipt.status, 'rejected');
  assert.deepEqual(await runtime.restore(await state()), await state());
  await submit(guest, 'leave'); assert.equal((await state()).people.length, 1);
});