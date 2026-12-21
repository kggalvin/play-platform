import test from 'node:test';
import assert from 'node:assert/strict';
import { SCOPE_BY_ROLE, type ActionContext } from '@play-platform/contracts';
import { AuthoritativeRuntime } from '@play-platform/game-runtime';
import { createStageRuntime, type StageView } from '../src/index.js';
const host: ActionContext = { sessionId: 'session', gameInstanceId: 'game', actorId: 'host', actorKind: 'human', grantedScopes: SCOPE_BY_ROLE.host };
const guest = { ...host, actorId: 'guest', grantedScopes: SCOPE_BY_ROLE.player };

for (const format of ['murder', 'show', 'shoulder'] as const) {
  test(`${format}: preserved turn engine, recipient projection and platform authority`, async () => {
    const runtime = new AuthoritativeRuntime(createStageRuntime(format));
    await runtime.createInstance({ sessionId: 'session', gameInstanceId: 'game', seed: 'seed' });
    let counter = 0;
    const submit = (actor: ActionContext, type: string, payload: unknown = {}) => runtime.submit('game', actor, { actionId: String(counter++), type, payload });
    const frame = async (actor = host) => ((await runtime.snapshotFor('game', actor))!.state as StageView).frame!;
    assert.equal((await submit(guest, 'ready')).receipt.status, 'rejected');
    await submit(host, 'ready'); await submit(guest, 'ready');
    assert.equal((await submit(guest, 'command', { op: 'start' })).receipt.status, 'rejected');
    assert.equal((await submit(host, 'command', { op: 'switchGame', format: 'jam' })).receipt.status, 'rejected');
    await submit(host, 'command', { op: 'start' });
    assert.equal(((await runtime.snapshotFor('game'))!.state as StageView).frame, null);
    assert.equal(((await runtime.snapshotFor('game', { ...host, grantedScopes: SCOPE_BY_ROLE.observer }))!.state as StageView).frame, null);
    assert.notEqual((await frame()).me, (await frame(guest)).me);
    assert.equal(JSON.stringify(await frame()).includes('"token"'), false);
    const before = await frame();
    assert.equal((await submit(guest, 'command', { op: 'submit', turn: 'old', choice: 0, line: 'test' })).receipt.status, 'rejected');
    if (format === 'murder') {
      await submit(host, 'command', { op: 'submit', turn: before.turn, choice: 0 });
      await submit(guest, 'command', { op: 'submit', turn: before.turn, choice: 0 });
      await submit(host, 'command', { op: 'cut', turn: before.turn });
      const accuse = await frame();
      assert.equal(accuse.phase, 'accuse');
      assert.equal('votes' in (accuse.show as object), false);
      assert.equal('killer' in (accuse.show as object), false);
      await submit(host, 'command', { op: 'cut', turn: accuse.turn });
      assert.equal((await frame()).phase, 'verdict');
    } else {
      assert.equal((await submit(host, 'command', { op: 'pass', turn: before.turn })).receipt.status, 'accepted');
      assert.equal((await submit(guest, 'command', { op: 'pass', turn: before.turn })).receipt.status, 'accepted');
      assert.equal((await submit(host, 'command', { op: 'cut', turn: (await frame()).turn })).receipt.status, 'accepted');
      assert.notEqual((await frame()).turn, before.turn);
    }
  });
}

test('radio: four shared phrases with sealed echoes and server scores', async () => {
  const runtime = new AuthoritativeRuntime(createStageRuntime('radio'));
  await runtime.createInstance({ sessionId: 'session', gameInstanceId: 'game', seed: 'seed' });
  let count = 0;
  const frame = async (actor = host) => ((await runtime.snapshotFor('game', actor))!.state as StageView).frame!;
  const send = async (actor: ActionContext, op: string, fields = {}) => runtime.submit('game', actor, {
    actionId: String(count++), type: 'command', payload: { turn: (await frame(actor)).turn, op, ...fields },
  });
  for (const actor of [host, guest]) await runtime.submit('game', actor, { actionId: 'ready', type: 'ready', payload: {} });
  await send(host, 'start');
  for (let phrase = 0; phrase < 4; phrase++) {
    const current = await frame();
    const caller = current.focus === current.me ? host : guest;
    const listener = caller === host ? guest : host;
    assert.equal((await send(caller, 'submit', { choice: 0 })).receipt.status, 'accepted');
    assert.equal((await send(listener, 'submit', { choice: 0 })).receipt.status, 'accepted');
    assert.equal((await frame()).phase, 'remix');
    await send(host, 'cut');
  }
  const final = await frame();
  assert.equal(final.phase, 'encore');
  assert.equal((final.show as { finished: boolean }).finished, true);
});