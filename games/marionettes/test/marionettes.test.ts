import test from 'node:test';
import assert from 'node:assert/strict';
import { SCOPE_BY_ROLE } from '@play-platform/contracts';
import { runtime } from '../src/index.js';
test('Marionettes has two actor-owned seats and a restorable stage', async () => {
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'game', seed: 'seed' });
  const context = { sessionId: 'session', gameInstanceId: 'game', actorId: 'first', actorKind: 'human' as const, grantedScopes: SCOPE_BY_ROLE.player };
  const ready = { actionId: 'join', type: 'ready', payload: {} };
  for (const actorId of ['first', 'second']) {
    await runtime.validateAction(ready, { ...context, actorId }, state);
    state = await runtime.applyAction(ready, { ...context, actorId }, state);
  }
  await assert.rejects(runtime.validateAction(ready, { ...context, actorId: 'third' }, state));
  await assert.rejects(runtime.validateAction(ready, { ...context, grantedScopes: SCOPE_BY_ROLE.observer }, state));
  assert.deepEqual(await runtime.restore(await runtime.snapshot(state)), state);
});