import test from 'node:test';
import assert from 'node:assert/strict';
import { SCOPE_BY_ROLE } from '@play-platform/contracts';
import { runtime } from '../src/index.js';
test('Sticky Fingers admits eight seats, bounds instrument choices and rejects a ninth', async () => {
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'game', seed: 'seed' });
  const context = { sessionId: 'session', gameInstanceId: 'game', actorId: 'player-0', actorKind: 'human' as const, grantedScopes: SCOPE_BY_ROLE.player };
  const ready = { actionId: 'join', type: 'ready', payload: {} };
  for (let index = 0; index < 8; index++) {
    const actor = { ...context, actorId: `player-${index}` };
    await runtime.validateAction(ready, actor, state);
    state = await runtime.applyAction(ready, actor, state);
  }
  await assert.rejects(runtime.validateAction(ready, { ...context, actorId: 'ninth' }, state));
  await assert.rejects(runtime.validateAction({ actionId: 'bad', type: 'voice', payload: { voice: 'unknown' } }, context, state));
  await assert.rejects(runtime.validateAction({ actionId: 'bad', type: 'pluck', payload: { finger: 5 } }, context, state));
  assert.equal(Object.keys(state.players).length, 8);
});