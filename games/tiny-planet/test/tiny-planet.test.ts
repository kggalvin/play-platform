import test from 'node:test';
import assert from 'node:assert/strict';
import { type ActionContext, type GameAction, SCOPE_BY_ROLE } from '@play-platform/contracts';
import { AuthoritativeRuntime } from '@play-platform/game-runtime';
import {
  createTinyPlanetRuntime,
  elevation,
  KINDS,
  TINY_PLANET_MODULE_ID,
  type TinyPlanetPlayerSnapshot,
  type TinyPlanetSnapshot,
  type TinyPlanetState,
} from '../src/index.js';

const host: ActionContext = {
  sessionId: 'session',
  gameInstanceId: 'planet',
  actorId: 'host',
  actorKind: 'human',
  grantedScopes: SCOPE_BY_ROLE.host,
};
const guest: ActionContext = { ...host, actorId: 'guest', grantedScopes: SCOPE_BY_ROLE.player };
const observer: ActionContext = { ...host, actorId: 'watcher', grantedScopes: SCOPE_BY_ROLE.observer };

test('module id is stable and the prop vocabulary is published', () => {
  assert.equal(TINY_PLANET_MODULE_ID, 'org.play.tiny-planet-runtime');
  assert.deepEqual([...KINDS], ['pine', 'boulder', 'bloom', 'beacon', 'arch', 'pond']);
});

test('two walkers land, walk and plant into one shared ledger', async () => {
  const clock = { now: 0 };
  const runtime = new AuthoritativeRuntime(createTinyPlanetRuntime(() => clock.now));
  await runtime.createInstance({ sessionId: 'session', gameInstanceId: 'planet', seed: 'orbit' });
  let sequence = 0;
  const submit = (actor: ActionContext, type: string, payload: unknown = {}) =>
    runtime.submit('planet', actor, { actionId: `action-${sequence++}`, type, payload });

  const quiet = (await runtime.snapshotFor('planet'))!.state as TinyPlanetSnapshot;
  assert.equal(quiet.phase, 'ready');
  assert.equal(quiet.continents.length, 5);

  assert.equal((await submit(host, 'join')).receipt.status, 'accepted');
  assert.equal((await submit(guest, 'join')).receipt.status, 'accepted');
  assert.equal((await submit(guest, 'join')).receipt.status, 'rejected', 'A walker cannot land twice');

  const live = (await runtime.snapshotFor('planet'))!.state as TinyPlanetSnapshot;
  assert.equal(live.phase, 'live');
  assert.equal(live.walkers.length, 2);

  const before = live.walkers[1]!.lon;
  assert.equal((await submit(guest, 'walk', { dlat: 0.1, dlon: 0.1 })).receipt.status, 'accepted');
  const walked = (await runtime.snapshotFor('planet'))!.state as TinyPlanetSnapshot;
  assert.notEqual(walked.walkers[1]!.lon, before, 'A stride moves the walker');

  assert.equal((await submit(host, 'plant', { slot: 0 })).receipt.status, 'accepted');
  assert.equal((await submit(guest, 'plant', { slot: 2 })).receipt.status, 'accepted');
  const planted = (await runtime.snapshotFor('planet'))!.state as TinyPlanetSnapshot;
  assert.equal(planted.props.length, 2);
  assert.deepEqual(planted.props.map((prop) => prop.id), [1, 2]);
  assert.deepEqual(planted.walkers.map((walker) => walker.planted), [1, 1]);
  assert.equal(planted.props[1]!.lat, planted.walkers[1]!.lat, 'A prop lands where its walker stands');
});

test('strides are bounded, latitude is clamped and longitude wraps', async () => {
  const runtime = createTinyPlanetRuntime(() => 0);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'planet', seed: 'bounds' });
  state = await runtime.applyAction({ actionId: 'j', type: 'join', payload: {} }, host, state);

  await assert.rejects(
    runtime.validateAction({ actionId: 'w', type: 'walk', payload: { dlat: 3, dlon: 0 } }, host, state),
    /longer than one stride/,
  );
  const poleward: TinyPlanetState = { ...state, walkers: [{ ...state.walkers[0]!, lat: 1.44, lon: 0.02 }] };
  const north = await runtime.applyAction({ actionId: 'n', type: 'walk', payload: { dlat: 0.14, dlon: -0.1 } }, host, poleward);
  assert.ok(north.walkers[0]!.lat <= 1.45, 'Latitude is clamped at the pole');
  assert.ok(north.walkers[0]!.lon > 6, 'Longitude wraps instead of going negative');
});

test('the prop ledger stays finite and composts the oldest prop', async () => {
  const runtime = createTinyPlanetRuntime(() => 0);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'planet', seed: 'ledger' });
  state = await runtime.applyAction({ actionId: 'j', type: 'join', payload: {} }, host, state);
  for (let index = 0; index < 130; index += 1) {
    state = await runtime.applyAction({ actionId: `p${index}`, type: 'plant', payload: { slot: index % 3 } }, host, state);
  }
  assert.equal(state.props.length, 120, 'The ledger is capped at the published capacity');
  assert.equal(state.props[0]!.id, 11, 'The oldest props are composted, not kept');
  assert.equal(state.log.length, 10, 'The planet log stays bounded');
  assert.equal(state.walkers[0]!.planted, 130);
});

test('seed packets are private to their owner and refill after planting', async () => {
  const runtime = createTinyPlanetRuntime(() => 0);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'planet', seed: 'satchel' });
  state = await runtime.applyAction({ actionId: 'j1', type: 'join', payload: {} }, host, state);
  state = await runtime.applyAction({ actionId: 'j2', type: 'join', payload: {} }, guest, state);

  const open = (await runtime.snapshot(state)) as Record<string, unknown>;
  for (const hidden of ['satchels', 'satchel', 'random', 'seed', 'startedAt', 'nextProp', 'me']) {
    assert.equal(hidden in open, false, `${hidden} must stay off the public wire`);
  }

  const forHost = (await runtime.snapshotForPlayer!(state, host)) as TinyPlanetPlayerSnapshot;
  const forGuest = (await runtime.snapshotForPlayer!(state, guest)) as TinyPlanetPlayerSnapshot;
  const forObserver = (await runtime.snapshotForPlayer!(state, observer)) as TinyPlanetPlayerSnapshot;
  assert.equal(forHost.me, 0);
  assert.equal(forGuest.me, 1);
  assert.equal(forHost.satchel!.length, 3);
  assert.equal(forObserver.me, -1);
  assert.equal(forObserver.satchel, null, 'Observers carry no satchel');
  assert.ok(forHost.satchel!.every((kind) => kind >= 0 && kind < KINDS.length), 'Packets name real prop kinds');

  const packet = forHost.satchel![1]!;
  const planted = await runtime.applyAction({ actionId: 'p', type: 'plant', payload: { slot: 1 } }, host, state);
  assert.equal(planted.props[0]!.kind, packet, 'The planted prop is the packet that was held');
  const refilled = (await runtime.snapshotForPlayer!(planted, host)) as TinyPlanetPlayerSnapshot;
  assert.equal(refilled.satchel!.length, 3, 'The slot refills from the seeded deck');
  const guestAfter = (await runtime.snapshotForPlayer!(planted, guest)) as TinyPlanetPlayerSnapshot;
  assert.deepEqual(guestAfter.satchel, forGuest.satchel, 'One player planting does not disturb another satchel');
});

test('observers, hosts-only reseeds and malformed payloads are refused', async () => {
  const runtime = createTinyPlanetRuntime(() => 0);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'planet', seed: 'guard' });
  state = await runtime.applyAction({ actionId: 'j', type: 'join', payload: {} }, host, state);

  const walk: GameAction = { actionId: 'w', type: 'walk', payload: { dlat: 0.1, dlon: 0 } };
  await assert.rejects(runtime.validateAction(walk, observer, state), /Player access/);
  await assert.rejects(runtime.validateAction({ actionId: 'u', type: 'terraform', payload: {} }, host, state), /Unknown Tiny Planet action/);
  await assert.rejects(runtime.validateAction({ actionId: 'r', type: 'reset', payload: { round: 0 } }, guest, state), /Only the host/);
  await assert.rejects(runtime.validateAction({ actionId: 'r', type: 'reset', payload: { round: 4 } }, host, state), /already been reseeded/);
  await assert.rejects(runtime.validateAction(walk, guest, state), /Land on the planet/);

  for (const payload of [null, [], 'nope', { dlat: 0.1 }, { dlat: Number.NaN, dlon: 0 }, { dlat: 0.1, dlon: 0, jump: 1 }]) {
    await assert.rejects(runtime.validateAction({ ...walk, payload }, host, state), `walk payload ${JSON.stringify(payload)} must be refused`);
  }
  for (const payload of [{ slot: -1 }, { slot: 3 }, { slot: 1.5 }, { slot: 0, kind: 2 }, {}]) {
    await assert.rejects(runtime.validateAction({ actionId: 'p', type: 'plant', payload }, host, state), `plant payload ${JSON.stringify(payload)} must be refused`);
  }
});

test('the session clock turns the day and stops when the planet empties', async () => {
  const clock = { now: 0 };
  const runtime = createTinyPlanetRuntime(() => clock.now);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'planet', seed: 'day' });
  assert.equal(await runtime.advanceTime!(state), undefined, 'An empty planet costs no revisions');

  state = await runtime.applyAction({ actionId: 'j', type: 'join', payload: {} }, host, state);
  assert.equal(await runtime.advanceTime!(state), undefined);
  clock.now = 30_000;
  const noon = (await runtime.advanceTime!(state))!;
  assert.equal(noon.tick, 120);
  assert.ok(noon.sun > 1.5 && noon.sun < 1.65, 'A quarter day advances the sun a quarter turn');

  const empty = await runtime.applyAction({ actionId: 'l', type: 'leave', payload: {} }, host, noon);
  assert.equal(empty.phase, 'ready');
  assert.equal(empty.walkers.length, 0);
  assert.deepEqual(empty.satchels, {}, 'Departure releases the private satchel');
  assert.equal(await runtime.advanceTime!(empty), undefined, 'The day cycle stops with nobody home');
});

test('a host reseed clears the ledger and redraws the terrain', async () => {
  const runtime = createTinyPlanetRuntime(() => 0);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'planet', seed: 'reseed' });
  state = await runtime.applyAction({ actionId: 'j', type: 'join', payload: {} }, host, state);
  state = await runtime.applyAction({ actionId: 'p', type: 'plant', payload: { slot: 0 } }, host, state);
  const before = state.continents;
  const after = await runtime.applyAction({ actionId: 'r', type: 'reset', payload: { round: 0 } }, host, state);
  assert.equal(after.round, 1);
  assert.deepEqual(after.props, []);
  assert.equal(after.nextProp, 1);
  assert.equal(after.walkers[0]!.planted, 0);
  assert.notDeepEqual(after.continents, before, 'Reseeding draws fresh terrain');
  assert.equal(after.walkers.length, 1, 'Walkers keep their place through a reseed');
});

test('elevation follows the authoritative continents', () => {
  const land = [{ lat: 0, lon: 0, radius: 0.6, lift: 0.08 }];
  assert.ok(elevation(land, 0, 0) > 0.079, 'The centre of a continent is highest');
  assert.equal(elevation(land, 0, Math.PI), 0, 'The far side is at sea level');
  assert.equal(elevation([], 0.3, 0.3), 0, 'A planet with no continents is smooth');
});

test('restore requires the private checkpoint and rejects a public snapshot', async () => {
  const runtime = createTinyPlanetRuntime(() => 0);
  const state = await runtime.create({ sessionId: 'session', gameInstanceId: 'planet', seed: 'restore' });
  assert.deepEqual(await runtime.restore(state), state);
  await assert.rejects(runtime.restore(await runtime.snapshot(state)), /private Tiny Planet checkpoint/);
  await assert.rejects(runtime.restore('nope'));
  await assert.rejects(runtime.restore(null));
  await runtime.shutdown();
});
