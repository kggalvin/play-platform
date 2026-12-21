import test from 'node:test';
import assert from 'node:assert/strict';
import { SCOPE_BY_ROLE, type ActionContext } from '@play-platform/contracts';
import { AuthoritativeRuntime } from '@play-platform/game-runtime';
import { coldReadRuntime, type ColdReadView } from '../src/index.js';
test('fifteen credited scripts, shared cast, director authority, retakes and cue fencing', async () => {
  const runtime = new AuthoritativeRuntime(coldReadRuntime);
  await runtime.createInstance({ sessionId: 'session', gameInstanceId: 'game', seed: 'seed' });
  const host: ActionContext = { sessionId: 'session', gameInstanceId: 'game', actorId: 'host', actorKind: 'human', grantedScopes: SCOPE_BY_ROLE.host };
  const guest = { ...host, actorId: 'guest', grantedScopes: SCOPE_BY_ROLE.player };
  let count = 0;
  const snapshot = async () => (await runtime.snapshotFor('game'))!.state as ColdReadView;
  const submit = async (actor: ActionContext, type: string, payload: object = {}) => runtime.submit('game', actor, { actionId: String(count++), type, payload: { turn: (await snapshot()).current, ...payload } });
  await submit(host, 'ready'); await submit(guest, 'ready');
  assert.equal((await submit(guest, 'start')).receipt.status, 'rejected');
  await submit(host, 'start');
  assert.equal((await snapshot()).scripts.length, 15);
  for (const script of (await snapshot()).scripts) {
    await submit(host, 'direct', { action: 'select', scene: script.index });
    assert.equal((await snapshot()).reading!.title, script.title);
    assert.ok((await snapshot()).reading!.credit.length > 0);
  }
  await submit(host, 'direct', { action: 'select', scene: 0 });
  await submit(host, 'direct', { action: 'rotate' });
  await submit(host, 'direct', { action: 'next' });
  const first = await snapshot();
  assert.equal(first.reading!.actor, 'guest');
  assert.equal((await submit(host, 'line')).receipt.status, 'rejected');
  assert.equal((await submit(guest, 'line')).receipt.status, 'accepted');
  assert.equal((await submit(guest, 'line', { turn: first.current })).receipt.status, 'rejected');
  await submit(host, 'direct', { action: 'back' });
  assert.equal((await snapshot()).reading!.index, 0);
  for (let index = 0; index < first.reading!.count; index++) await submit(host, 'direct', { action: 'next' });
  assert.equal((await snapshot()).phase, 'wrapped');
  await submit(host, 'direct', { action: 'reset' });
  assert.equal((await snapshot()).phase, 'casting');
  await submit(guest, 'leave');
  assert.equal((await snapshot()).reading, null);
});