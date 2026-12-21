import test from 'node:test';
import assert from 'node:assert/strict';
import { SCOPE_BY_ROLE, type ActionContext } from '@play-platform/contracts';
import { AuthoritativeRuntime } from '@play-platform/game-runtime';
import { createShapeRuntime, shutter } from '../src/index.js';
import { masks } from '../src/targets.mjs';

test('server scores exact silhouettes, rejects forged scores/early input and finishes the original eight bars', async () => {
  let clock = 1000;
  const authority = new AuthoritativeRuntime(createShapeRuntime(() => clock));
  await authority.createInstance({ sessionId: 's', gameInstanceId: 'g', seed: 'seed' });
  const host: ActionContext = { sessionId: 's', gameInstanceId: 'g', actorId: 'host', actorKind: 'human', grantedScopes: SCOPE_BY_ROLE.host };
  const guest = { ...host, actorId: 'guest', grantedScopes: SCOPE_BY_ROLE.player };
  let sequence = 0;
  const submit = (actor: ActionContext, type: string, payload: unknown = {}) => authority.submit('g', actor, { actionId: String(sequence++), type, payload });
  await submit(host, 'ready'); await submit(guest, 'ready');
  const frame = async () => ((await authority.snapshotFor('g', host))!.state as { frame: { turn: string; phase: string; players: Array<{score: number}>; show: { cards: number[] } } }).frame;
  await submit(host, 'command', { op: 'cut', mode: 'random', turn: (await frame()).turn });
  const turn = (await frame()).turn;
  assert.equal((await submit(host, 'command', { op: 'submit', turn, bar: 0, score: 100 })).receipt.status, 'rejected');
  const first = masks.body[(await frame()).show.cards[0]!]!;
  assert.equal((await submit(host, 'command', { op: 'submit', turn, bar: 0, silhouette: first })).receipt.status, 'rejected');
  for (let bar = 0; bar < 8; bar++) {
    clock = 1000 + shutter(bar);
    const silhouette = masks.body[(await frame()).show.cards[bar]!]!;
    for (const actor of [host, guest]) assert.equal((await submit(actor, 'command', { op: 'submit', turn, bar, silhouette })).receipt.status, 'accepted');
  }
  assert.deepEqual((await frame()).players.map(player => player.score), [800,800]);
  assert.equal((await submit(guest, 'command', { op: 'reset' })).receipt.status, 'rejected');
  clock += 3000;
  await authority.advanceTime('g');
  assert.equal((await frame()).phase, 'results');
});