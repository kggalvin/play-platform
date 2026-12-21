import test from 'node:test';
import assert from 'node:assert/strict';
import { SCOPE_BY_ROLE, type ActionContext } from '@play-platform/contracts';
import { AuthoritativeRuntime } from '@play-platform/game-runtime';
import { createHandRuntime, type HandState } from '../src/index.js';
test('hand updates are actor-scoped, bounded and throttled; capacity and plucks are enforced', async () => {
  const runtime = new AuthoritativeRuntime(createHandRuntime(2, () => 1000));
  await runtime.createInstance({ sessionId: 's', gameInstanceId: 'g', seed: 'seed' });
  const host: ActionContext = { sessionId: 's', gameInstanceId: 'g', actorId: 'a', actorKind: 'human', grantedScopes: SCOPE_BY_ROLE.player };
  let seq = 0;
  const send = (type: string, payload: unknown = {}, id = 'a') => runtime.submit('g', { ...host, actorId: id }, { actionId: String(seq++), type, payload });
  await send('ready'); await send('ready', {}, 'b');
  assert.equal((await send('ready', {}, 'c')).receipt.status, 'rejected');
  assert.equal((await send('hands', { hands: [[[2, 0]], null] })).receipt.status, 'rejected');
  const hands = [Array.from({ length: 5 }, () => [.4,.6]), null];
  assert.equal((await send('hands', { hands, actorId: 'b' })).receipt.status, 'accepted');
  assert.equal((await send('hands', { hands })).receipt.status, 'rejected');
  await send('pluck', { finger: 3 });
  const state = (await runtime.snapshotFor('g'))!.state as HandState;
  assert.deepEqual(state.players.a!.hands, hands);
  assert.notDeepEqual(state.players.b!.hands, hands);
  assert.equal(state.pluck.finger, 3);
});

test('restored hands reject malformed coordinates, state, and player counts', async () => {
  const runtime = createHandRuntime(2);
  const state = await runtime.create({ sessionId: 's', gameInstanceId: 'g', seed: 'seed' });
  assert.deepEqual(await runtime.restore(state), state);
  const player = { hands: [Array.from({ length: 5 }, () => [.5,.5]), null], costume: 0, lastInput: 0 };
  for (const checkpoint of [null, { ...state, players: [] }, { ...state, pluck: { finger: 5, seq: 0 } },
    { ...state, players: { a: player, b: player, c: player } },
    { ...state, players: { a: { ...player, hands: [[[NaN, 0]], null] } } },
    { ...state, players: { a: { ...player, costume: 14 } } }]) {
    await assert.rejects(runtime.restore(checkpoint));
  }
});