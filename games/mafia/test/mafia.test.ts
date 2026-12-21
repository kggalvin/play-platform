import test from 'node:test';
import assert from 'node:assert/strict';
import { type ActionContext, SCOPE_BY_ROLE } from '@play-platform/contracts';
import { AuthoritativeRuntime } from '@play-platform/game-runtime';
import { createMafiaRuntime, type MafiaView } from '../src/index.js';

test('Mafia reuses private roles and bot rules through authenticated platform actions', async () => {
  const runtime = new AuthoritativeRuntime(createMafiaRuntime(() => 0));
  await runtime.createInstance({ sessionId: 'session', gameInstanceId: 'game', seed: 'seed' });
  const host: ActionContext = { sessionId: 'session', gameInstanceId: 'game', actorId: 'host', actorKind: 'human', grantedScopes: SCOPE_BY_ROLE.host };
  const guest = { ...host, actorId: 'guest', grantedScopes: SCOPE_BY_ROLE.player };
  let sequence = 0;
  const submit = (actor: ActionContext, type: string, payload: unknown = {}) => runtime.submit('game', actor, { actionId: `action-${sequence++}`, type, payload });
  await submit(host, 'ready'); await submit(guest, 'ready');
  assert.equal((await submit(guest, 'deal', { seats: 5 })).receipt.status, 'rejected');
  await submit(host, 'deal', { seats: 5 });
  const get = async (actor?: ActionContext) => (await runtime.snapshotFor('game', actor))!.state as MafiaView;
  const mafia = (await get(host)).table!;
  const doctor = (await get(guest)).table!;
  assert.equal(mafia.role, 'Mafia'); assert.equal(doctor.role, 'Doctor');
  assert.equal(doctor.people[0]!.role, null);
  assert.equal((await get()).table, null);
  assert.ok((await get()).publicTable!.people.every(person => person.role === ''));
  assert.equal((await get({ ...host, grantedScopes: SCOPE_BY_ROLE.observer })).table, null);
  const choice = { game: mafia.game, turn: mafia.turn, target: 1 };
  const action = { actionId: 'night', type: 'choose', payload: { ...choice, actorId: 'guest' } };
  assert.equal((await runtime.submit('game', host, action)).receipt.status, 'accepted');
  assert.equal((await runtime.submit('game', host, action)).applied, false);
  assert.equal((await submit(host, 'choose', choice)).receipt.status, 'rejected');
  assert.equal((await submit(guest, 'choose', choice)).receipt.status, 'accepted');
  let discussion = (await get(host)).table!;
  assert.equal(discussion.phase, 'discuss');
  await submit(guest, 'chat', { game: discussion.game, turn: discussion.turn, text: 'Check the clock.' });
  assert.ok((await get(host)).table!.discussion.some(line => line.includes('Check the clock.')));
  await submit(host, 'choose', { game: discussion.game, turn: discussion.turn, target: null });
  await submit(guest, 'choose', { game: discussion.game, turn: discussion.turn, target: null });
  for (let step = 0; step < 24; step++) {
    const before = (await get(host)).table!;
    if (before.winner) break;
    let acted = false;
    for (const actor of [host, guest]) {
      const frame = (await get(actor)).table!;
      if (frame.winner || frame.chosen || !frame.people[frame.me]!.alive) continue;
      const result = await submit(actor, 'choose', { game: frame.game, turn: frame.turn, target: frame.choices[0] ?? null });
      assert.equal(result.receipt.status, 'accepted'); acted = true;
      if ((await get(actor)).table!.turn !== before.turn) break;
    }
    if (!acted) break;
  }
  assert.ok((await get()).publicTable!.winner, 'Game reaches a winner');
});

test('departed player becomes a bot and time advances without browser authority', async () => {
  let time = Date.now();
  const runtime = createMafiaRuntime(() => 0, () => time);
  const actor: ActionContext = { sessionId: 'session', gameInstanceId: 'game', actorId: 'host', actorKind: 'human', grantedScopes: SCOPE_BY_ROLE.host };
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'game', seed: 'seed' });
  for (const id of ['host', 'guest']) state = await runtime.applyAction({ actionId: id, type: 'ready', payload: {} }, { ...actor, actorId: id }, state);
  state = await runtime.applyAction({ actionId: 'deal', type: 'deal', payload: { seats: 8 } }, actor, state);
  assert.equal((await runtime.snapshotForPlayer!(state, actor) as MafiaView).table!.people.length, 8);
  time = state.table!.deadline;
  assert.ok(await runtime.advanceTime!(state));
  state = await runtime.applyAction({ actionId: 'leave', type: 'leave', payload: {} }, { ...actor, actorId: 'guest' }, state);
  assert.equal((await runtime.snapshotForPlayer!(state, { ...actor, actorId: 'guest' }) as MafiaView).table, null);
  assert.deepEqual(await runtime.restore(state), state);
});