import test from 'node:test';
import assert from 'node:assert/strict';
import { type GameRuntime, RuntimeActionError } from '@play-platform/contracts';
import { movementRuntime, MOVEMENT_MODULE_ID } from '@play-platform/games-movement';

const baseCtx = {
  sessionId: 'ses_1',
  gameInstanceId: 'gin_1',
  actorId: 'par_1',
  actorKind: 'human' as const,
  grantedScopes: new Set(['game.action.submit']),
};

test('create/apply/snapshot/restore round trip', async () => {
  const s = await movementRuntime.create({ sessionId: 'ses_1', gameInstanceId: 'gin_1', seed: 'abc' });
  const s2 = await movementRuntime.applyAction({ actionId: 'a', type: 'move', payload: { dx: 3, dy: -1 } }, baseCtx, s);
  const snap = await movementRuntime.snapshot(s2);
  assert.deepEqual(snap, { bounds: { width: 10, height: 10 }, players: { par_1: { x: 3, y: 0 } }, seed: 'abc' });
  const restored = await movementRuntime.restore(snap);
  assert.deepEqual(restored.players, { par_1: { x: 3, y: 0 } });
});

test('movement is clamped to bounds', async () => {
  const s = await movementRuntime.create({ sessionId: 'ses_1', gameInstanceId: 'gin_1', seed: 'abc' });
  const s2 = await movementRuntime.applyAction({ actionId: 'a', type: 'move', payload: { dx: 999, dy: 999 } }, baseCtx, s);
  // Oversized step is invalid payload, but if it ever passed, clamping holds:
  assert.ok(s2.players['par_1']!.x <= 10);
  await assert.rejects(
    () => movementRuntime.validateAction({ actionId: 'a', type: 'move', payload: { dx: 999, dy: 0 } }, baseCtx, s),
    RuntimeActionError,
  );
});

test('restore rejects garbage', async () => {
  await assert.rejects(() => movementRuntime.restore('nope'), RuntimeActionError);
});

test('module id matches manifest server.moduleId convention', () => {
  assert.equal(MOVEMENT_MODULE_ID, 'org.play.movement-runtime');
  const rt: GameRuntime = movementRuntime;
  assert.equal(typeof rt.create, 'function');
});