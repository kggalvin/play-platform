import test from 'node:test';
import assert from 'node:assert/strict';
import { type ActionContext, type GameAction, SCOPE_BY_ROLE } from '@play-platform/contracts';
import { AuthoritativeRuntime } from '@play-platform/game-runtime';
import { createDunnoRuntime, type DunnoSnapshot } from '../src/index.js';

const host: ActionContext = { sessionId: 'session', gameInstanceId: 'quiz', actorId: 'host', actorKind: 'human', grantedScopes: SCOPE_BY_ROLE.host };
const player: ActionContext = { ...host, actorId: 'player', grantedScopes: SCOPE_BY_ROLE.player };
test('two players complete five rounds with server scores, private answers and exactly-once submits', async () => {
  const runtime = new AuthoritativeRuntime(createDunnoRuntime(() => 100));
  await runtime.createInstance({ sessionId: 'session', gameInstanceId: 'quiz', seed: 'seed' });
  let sequence = 0;
  const submit = (actor: ActionContext, type: string, payload: unknown = {}) => runtime.submit('quiz', actor, { actionId: `action-${sequence++}`, type, payload });
  await submit(host, 'ready'); await submit(player, 'ready');
  assert.equal((await submit(player, 'next', { turn: 0 })).receipt.status, 'rejected');
  for (let turn = 0; turn < 5; turn++) {
    assert.equal((await submit(host, 'next', { turn })).receipt.status, 'accepted');
    const snapshot = (await runtime.snapshotFor('quiz'))!.state as DunnoSnapshot;
    assert.equal(snapshot.round, turn + 1);
    assert.equal('correct' in snapshot, false);
    assert.equal('picks' in snapshot, false);
    assert.equal('seed' in snapshot, false);
    assert.equal('order' in snapshot, false);
    const action: GameAction = { actionId: `answer-${turn}`, type: 'answer', payload: { turn: turn + 1, choice: 0, actorId: 'player' } };
    assert.equal((await runtime.submit('quiz', host, action)).receipt.status, 'accepted');
    assert.equal((await runtime.submit('quiz', host, action)).applied, false);
    assert.equal((await submit(host, 'answer', { turn: turn + 1, choice: 1 })).receipt.status, 'rejected');
    assert.equal((await submit(player, 'answer', { turn: turn + 1, choice: 0 })).receipt.status, 'accepted');
    const reveal = (await runtime.snapshotFor('quiz'))!.state as DunnoSnapshot;
    assert.equal(reveal.phase, 'reveal');
    assert.equal(reveal.players.host!.points, reveal.players.player!.points);
    assert.equal(typeof reveal.correct, 'number');
  }
  await submit(host, 'next', { turn: 5 });
  const reset = (await runtime.snapshotFor('quiz'))!.state as DunnoSnapshot;
  assert.equal(reset.round, 1);
  assert.equal(reset.players.host!.points, 0);
});

test('server clock closes unanswered rounds; observers, malformed and late actions are denied', async () => {
  let clock = 0;
  const runtime = createDunnoRuntime(() => clock);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'quiz', seed: 'seed' });
  state = await runtime.applyAction({ actionId: 'ready', type: 'ready', payload: {} }, host, state);
  state = await runtime.applyAction({ actionId: 'start', type: 'next', payload: { turn: 0 } }, host, state);
  const answer: GameAction = { actionId: 'answer', type: 'answer', payload: { turn: 1, choice: 0 } };
  await assert.rejects(runtime.validateAction(answer, { ...host, grantedScopes: SCOPE_BY_ROLE.observer }, state));
  for (const payload of [null, [], { turn: 1, choice: -1 }, { turn: 0, choice: 0 }, { turn: 1, choice: 9 }]) {
    await assert.rejects(runtime.validateAction({ ...answer, payload }, host, state));
  }
  assert.equal(await runtime.advanceTime!(state), undefined);
  clock = 30_000;
  await assert.rejects(runtime.validateAction(answer, host, state));
  const ended = await runtime.advanceTime!(state);
  assert.equal(ended?.phase, 'reveal');
  assert.equal(ended?.players.host!.points, 0);
  assert.equal(await runtime.advanceTime!(ended!), undefined);
  assert.deepEqual(await runtime.restore(state), state);
  await assert.rejects(runtime.restore(await runtime.snapshot(state)));
});