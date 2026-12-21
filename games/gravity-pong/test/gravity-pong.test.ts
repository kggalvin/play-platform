import test from 'node:test';
import assert from 'node:assert/strict';
import { type ActionContext, type GameAction, SCOPE_BY_ROLE } from '@play-platform/contracts';
import { AuthoritativeRuntime } from '@play-platform/game-runtime';
import {
  createGravityPongRuntime,
  FIELD,
  GRAVITY_PONG_MODULE_ID,
  type GravityPongPlayerSnapshot,
  type GravityPongSnapshot,
  type GravityPongState,
} from '../src/index.js';

const host: ActionContext = {
  sessionId: 'session',
  gameInstanceId: 'arena',
  actorId: 'host',
  actorKind: 'human',
  grantedScopes: SCOPE_BY_ROLE.host,
};
const guest: ActionContext = { ...host, actorId: 'guest', grantedScopes: SCOPE_BY_ROLE.player };
const observer: ActionContext = { ...host, actorId: 'watcher', grantedScopes: SCOPE_BY_ROLE.observer };

function runtimeAt(clock: { now: number }) {
  return createGravityPongRuntime(() => clock.now);
}

test('module id is stable and matches the published manifest', () => {
  assert.equal(GRAVITY_PONG_MODULE_ID, 'org.play.gravity-pong-runtime');
});

test('two players take walls, the host serves and the server simulates the rally', async () => {
  const clock = { now: 0 };
  const runtime = new AuthoritativeRuntime(runtimeAt(clock));
  await runtime.createInstance({ sessionId: 'session', gameInstanceId: 'arena', seed: 'seed' });
  let sequence = 0;
  const submit = (actor: ActionContext, type: string, payload: unknown = {}) =>
    runtime.submit('arena', actor, { actionId: `action-${sequence++}`, type, payload });

  assert.equal((await submit(host, 'join')).receipt.status, 'accepted');
  assert.equal((await submit(guest, 'join')).receipt.status, 'accepted');
  assert.equal((await submit(guest, 'join')).receipt.status, 'rejected', 'A player cannot hold two walls');
  assert.equal((await submit(guest, 'start', { round: 0 })).receipt.status, 'rejected', 'Only the host starts');
  assert.equal((await submit(host, 'start', { round: 1 })).receipt.status, 'rejected', 'Stale round token is refused');
  assert.equal((await submit(host, 'start', { round: 0 })).receipt.status, 'accepted');

  const started = (await runtime.snapshotFor('arena'))!.state as GravityPongSnapshot;
  assert.equal(started.phase, 'rally');
  assert.equal(started.seats.length, 2);
  assert.deepEqual(started.seats.map((seat) => seat.side), ['left', 'right']);
  assert.ok(started.ball, 'The server serves the ball');
  assert.equal(started.wells.length, 2);

  assert.equal((await submit(guest, 'paddle', { round: 1, pos: 0.2 })).receipt.status, 'accepted');
  const moved = (await runtime.snapshotFor('arena'))!.state as GravityPongSnapshot;
  assert.equal(moved.seats[1]!.pos, 0.2);

  clock.now = 1000;
  const ticked = await runtime.advanceTime('arena');
  const flying = ticked!.state as GravityPongSnapshot;
  assert.equal(flying.tick, 20, 'One second of wall time is twenty simulation ticks');
  assert.ok(flying.ball, 'The ball stays in play against two walls');
  assert.notDeepEqual(flying.wells, started.wells, 'Gravity wells drift over time');
});

test('duplicate action ids are idempotent and stale revisions are refused', async () => {
  const clock = { now: 0 };
  const runtime = new AuthoritativeRuntime(runtimeAt(clock));
  await runtime.createInstance({ sessionId: 'session', gameInstanceId: 'arena', seed: 'seed' });
  await runtime.submit('arena', host, { actionId: 'join-host', type: 'join', payload: {} });
  await runtime.submit('arena', host, { actionId: 'start', type: 'start', payload: { round: 0 } });

  const paddle: GameAction = { actionId: 'paddle-1', type: 'paddle', payload: { round: 1, pos: 0.3 } };
  assert.equal((await runtime.submit('arena', host, paddle)).receipt.status, 'accepted');
  assert.equal((await runtime.submit('arena', host, paddle)).applied, false, 'Replaying an action id does not reapply it');

  const revision = runtime.getInstance('arena')!.revision;
  const stale = await runtime.submit('arena', host, {
    actionId: 'paddle-2', type: 'paddle', payload: { round: 1, pos: 0.4 }, expectedRevision: revision - 1,
  });
  assert.equal(stale.receipt.status, 'rejected');
  assert.equal(stale.receipt.error?.code, 'stale_revision');
});

test('observers cannot act and malformed paddle payloads are rejected', async () => {
  const clock = { now: 0 };
  const runtime = runtimeAt(clock);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'arena', seed: 'seed' });
  state = await runtime.applyAction({ actionId: 'j', type: 'join', payload: {} }, host, state);
  state = await runtime.applyAction({ actionId: 's', type: 'start', payload: { round: 0 } }, host, state);

  const paddle: GameAction = { actionId: 'p', type: 'paddle', payload: { round: 1, pos: 0.5 } };
  await assert.rejects(runtime.validateAction(paddle, observer, state), /Player access/);
  await assert.rejects(
    runtime.validateAction({ actionId: 'x', type: 'teleport', payload: {} }, host, state),
    /Unknown Gravity Pong action/,
  );
  for (const payload of [null, [], 'nope', { round: 1 }, { round: 1, pos: -0.2 }, { round: 1, pos: 1.4 }, { round: 1, pos: Number.NaN }, { round: 0, pos: 0.5 }, { round: 1, pos: 0.5, boost: 9 }]) {
    await assert.rejects(runtime.validateAction({ ...paddle, payload }, host, state), `payload ${JSON.stringify(payload)} must be refused`);
  }
  await assert.rejects(
    runtime.validateAction(paddle, { ...guest, grantedScopes: SCOPE_BY_ROLE.player }, state),
    /Take a wall/,
  );
});

test('only four walls exist and seats are released on departure', async () => {
  const clock = { now: 0 };
  const runtime = runtimeAt(clock);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'arena', seed: 'seed' });
  for (const id of ['a', 'b', 'c', 'd']) {
    state = await runtime.applyAction({ actionId: `j-${id}`, type: 'join', payload: {} }, { ...host, actorId: id }, state);
  }
  assert.equal(state.seats.length, 4);
  await assert.rejects(
    runtime.validateAction({ actionId: 'j-e', type: 'join', payload: {} }, { ...host, actorId: 'e' }, state),
    /All four walls/,
  );
  await assert.rejects(
    runtime.validateAction({ actionId: 'l', type: 'leave', payload: {} }, { ...host, actorId: 'e' }, state),
    /do not hold a wall/,
  );

  state = await runtime.applyAction({ actionId: 's', type: 'start', payload: { round: 0 } }, host, state);
  assert.equal(state.phase, 'rally');
  for (const id of ['a', 'b', 'c', 'd']) {
    state = await runtime.applyAction({ actionId: `l-${id}`, type: 'leave', payload: {} }, { ...host, actorId: id }, state);
  }
  assert.equal(state.seats.length, 0);
  assert.equal(state.members.length, 0, 'Departure does not leave an unbounded roster behind');
  assert.equal(state.phase, 'ready', 'An empty arena resets to the lobby phase');
  assert.equal(state.ball, null);
});

test('a conceded ball scores for the other wall and five points ends the rally', async () => {
  const clock = { now: 0 };
  const runtime = runtimeAt(clock);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'arena', seed: 'seed' });
  state = await runtime.applyAction({ actionId: 'j1', type: 'join', payload: {} }, host, state);
  state = await runtime.applyAction({ actionId: 'j2', type: 'join', payload: {} }, guest, state);
  state = await runtime.applyAction({ actionId: 's', type: 'start', payload: { round: 0 } }, host, state);

  // Aim the ball at the undefended corner of the left wall with both paddles parked away from it.
  const aimed: GravityPongState = {
    ...state,
    seats: state.seats.map((seat) => ({ ...seat, pos: 0.95 })),
    ball: { x: 60, y: 60, vx: -820, vy: 0 },
  };
  clock.now = 250;
  const scored = (await runtime.advanceTime!(aimed))!;
  assert.equal(scored.seats[0]!.lost, 1, 'The left wall concedes');
  assert.equal(scored.seats[1]!.score, 1, 'The right wall scores');
  assert.equal(scored.ball, null, 'A new ball waits for the serve delay');

  let finishing: GravityPongState = { ...scored, seats: scored.seats.map((seat, index) => ({ ...seat, score: index === 1 ? 4 : 0, lost: index === 0 ? 4 : 0 })), ball: { x: 60, y: 60, vx: -820, vy: 0 }, serveAt: 0 };
  clock.now = 500;
  finishing = (await runtime.advanceTime!(finishing))!;
  assert.equal(finishing.phase, 'finished');
  assert.equal(finishing.winner, 1);
  assert.equal(await runtime.advanceTime!(finishing), undefined, 'A finished rally stops the clock');
});

test('snapshots hide the private checkpoint and only name the requesting seat', async () => {
  const clock = { now: 0 };
  const runtime = runtimeAt(clock);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'arena', seed: 'seed' });
  state = await runtime.applyAction({ actionId: 'j1', type: 'join', payload: {} }, host, state);
  state = await runtime.applyAction({ actionId: 'j2', type: 'join', payload: {} }, guest, state);

  const open = (await runtime.snapshot(state)) as Record<string, unknown>;
  for (const hidden of ['random', 'specs', 'seed', 'startedAt', 'serveAt', 'members']) {
    assert.equal(hidden in open, false, `${hidden} must stay off the wire`);
  }
  assert.equal('me' in open, false, 'The public snapshot names no seat');
  assert.deepEqual((open['field'] as Record<string, number>), { width: FIELD.width, height: FIELD.height });

  const forHost = (await runtime.snapshotForPlayer!(state, host)) as GravityPongPlayerSnapshot;
  const forGuest = (await runtime.snapshotForPlayer!(state, guest)) as GravityPongPlayerSnapshot;
  const forObserver = (await runtime.snapshotForPlayer!(state, observer)) as GravityPongPlayerSnapshot;
  assert.equal(forHost.me, 0);
  assert.equal(forGuest.me, 1);
  assert.equal(forObserver.me, -1, 'Observers are given no seat');
  assert.equal('random' in forGuest, false);
});

test('restore requires the private checkpoint and rejects a public snapshot', async () => {
  const runtime = runtimeAt({ now: 0 });
  const state = await runtime.create({ sessionId: 'session', gameInstanceId: 'arena', seed: 'seed' });
  assert.deepEqual(await runtime.restore(state), state);
  await assert.rejects(runtime.restore(await runtime.snapshot(state)), /private Gravity Pong checkpoint/);
  await assert.rejects(runtime.restore('nope'));
  await assert.rejects(runtime.restore(null));
  await runtime.shutdown();
});
