import test from 'node:test';
import assert from 'node:assert/strict';
import { type ActionContext, type GameAction, SCOPE_BY_ROLE } from '@play-platform/contracts';
import { AuthoritativeRuntime } from '@play-platform/game-runtime';
import {
  BARRIER_X,
  createQuantumMazeRuntime,
  EXIT,
  GRID,
  passable,
  QUANTUM_MAZE_MODULE_ID,
  type MazeCell,
  type MazeChamber,
  type QuantumMazePlayerSnapshot,
  type QuantumMazeSnapshot,
  type QuantumMazeState,
} from '../src/index.js';

const host: ActionContext = {
  sessionId: 'session',
  gameInstanceId: 'maze',
  actorId: 'host',
  actorKind: 'human',
  grantedScopes: SCOPE_BY_ROLE.host,
};
const guest: ActionContext = { ...host, actorId: 'guest', grantedScopes: SCOPE_BY_ROLE.player };
const observer: ActionContext = { ...host, actorId: 'watcher', grantedScopes: SCOPE_BY_ROLE.observer };

/** Shortest legal path through a chamber's currently unsealed barriers. */
function route(chamber: Readonly<MazeChamber>, to: MazeCell): Array<[number, number]> | null {
  const key = (cell: MazeCell): string => `${cell.x},${cell.y}`;
  const queue: MazeCell[] = [chamber.runner];
  const cameFrom = new Map<string, { from: MazeCell; move: [number, number] }>();
  const seen = new Set([key(chamber.runner)]);
  while (queue.length) {
    const cell = queue.shift()!;
    if (cell.x === to.x && cell.y === to.y) {
      const steps: Array<[number, number]> = [];
      let cursor = cell;
      while (cameFrom.has(key(cursor))) {
        const hop = cameFrom.get(key(cursor))!;
        steps.unshift(hop.move);
        cursor = hop.from;
      }
      return steps;
    }
    for (const move of [[0, -1], [0, 1], [-1, 0], [1, 0]] as Array<[number, number]>) {
      const next = { x: cell.x + move[0], y: cell.y + move[1] };
      if (seen.has(key(next)) || !passable(chamber, cell, next)) continue;
      seen.add(key(next));
      cameFrom.set(key(next), { from: cell, move });
      queue.push(next);
    }
  }
  return null;
}

test('module id is stable and matches the published manifest', () => {
  assert.equal(QUANTUM_MAZE_MODULE_ID, 'org.play.quantum-maze-runtime');
  assert.deepEqual([...BARRIER_X], [2, 4, 6]);
});

test('two entangled chambers are solved by latching switches for each other', async () => {
  const clock = { now: 0 };
  const runtime = createQuantumMazeRuntime(() => clock.now);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'maze', seed: 'entangled' });
  state = await runtime.applyAction({ actionId: 'j1', type: 'join', payload: {} }, host, state);
  state = await runtime.applyAction({ actionId: 'j2', type: 'join', payload: {} }, guest, state);
  assert.deepEqual(state.seats.map((seat) => seat.chamber), [0, 1]);

  state = await runtime.applyAction({ actionId: 'go', type: 'start', payload: { round: 0 } }, host, state);
  assert.equal(state.phase, 'running');
  assert.equal(state.wiring, 'cross', 'Two staffed chambers are wired across');
  assert.deepEqual(state.chambers[0]!.open, [false, false, false]);

  let sequence = 0;
  const walk = async (actor: ActionContext, chamber: number, target: MazeCell): Promise<void> => {
    const steps = route(state.chambers[chamber]!, target);
    assert.ok(steps, `chamber ${chamber} can reach ${target.x},${target.y}`);
    for (const [dx, dy] of steps) {
      const action: GameAction = { actionId: `m-${sequence++}`, type: 'step', payload: { round: state.round, dx, dy } };
      await runtime.validateAction(action, actor, state);
      state = await runtime.applyAction(action, actor, state);
    }
    assert.deepEqual(state.chambers[chamber]!.runner, target);
  };

  // Each band must be cleared in lockstep: switch i in one chamber unseals barrier i in the other.
  for (let band = 0; band < BARRIER_X.length; band += 1) {
    await walk(host, 0, state.chambers[0]!.switches[band]!);
    await walk(guest, 1, state.chambers[1]!.switches[band]!);
    assert.equal(state.chambers[1]!.open[band], true, `chamber A switch ${band + 1} unsealed chamber B`);
    assert.equal(state.chambers[0]!.open[band], true, `chamber B switch ${band + 1} unsealed chamber A`);
  }

  await walk(host, 0, { ...EXIT });
  assert.equal(state.chambers[0]!.solved, true);
  assert.equal(state.phase, 'running', 'One chamber alone does not finish the maze');
  await walk(guest, 1, { ...EXIT });
  assert.equal(state.phase, 'solved');
  assert.ok(state.log.length <= 12, 'The chamber log stays bounded');
});

test('a sealed barrier stops the runner instead of mutating the maze', async () => {
  const runtime = createQuantumMazeRuntime(() => 0);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'maze', seed: 'sealed' });
  state = await runtime.applyAction({ actionId: 'j', type: 'join', payload: {} }, host, state);
  state = await runtime.applyAction({ actionId: 'go', type: 'start', payload: { round: 0 } }, host, state);
  const aimed: QuantumMazeState = {
    ...state,
    chambers: [{ ...state.chambers[0]!, runner: { x: 1, y: 0 } }, state.chambers[1]!],
  };
  const blocked = await runtime.applyAction({ actionId: 's', type: 'step', payload: { round: 1, dx: 1, dy: 0 } }, host, aimed);
  assert.deepEqual(blocked.chambers[0]!.runner, { x: 1, y: 0 }, 'The sealed barrier holds');
  assert.match(blocked.log.at(-1)!, /sealed barrier/);

  const edge: QuantumMazeState = {
    ...state,
    chambers: [{ ...state.chambers[0]!, runner: { x: 0, y: 0 } }, state.chambers[1]!],
  };
  const offGrid = await runtime.applyAction({ actionId: 'e', type: 'step', payload: { round: 1, dx: 0, dy: -1 } }, host, edge);
  assert.deepEqual(offGrid.chambers[0]!.runner, { x: 0, y: 0 }, 'The chamber wall holds');
});

test('a solo chamber is wired to itself so one person can still rehearse', async () => {
  const runtime = createQuantumMazeRuntime(() => 0);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'maze', seed: 'solo' });
  state = await runtime.applyAction({ actionId: 'j', type: 'join', payload: {} }, host, state);
  state = await runtime.applyAction({ actionId: 'go', type: 'start', payload: { round: 0 } }, host, state);
  assert.equal(state.wiring, 'self');
  const target = state.chambers[0]!.switches[0]!;
  for (const [dx, dy] of route(state.chambers[0]!, target)!) {
    state = await runtime.applyAction({ actionId: `m${dx}${dy}${Math.random()}`, type: 'step', payload: { round: 1, dx, dy } }, host, state);
  }
  assert.equal(state.chambers[0]!.open[0], true, 'A solo runner opens their own barrier');
  assert.equal(state.chambers[1]!.open[0], false, 'The empty chamber is untouched');
});

test('pulses are metered and reveal only the caller own openings', async () => {
  const runtime = createQuantumMazeRuntime(() => 0);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'maze', seed: 'pulse' });
  state = await runtime.applyAction({ actionId: 'j1', type: 'join', payload: {} }, host, state);
  state = await runtime.applyAction({ actionId: 'j2', type: 'join', payload: {} }, guest, state);
  state = await runtime.applyAction({ actionId: 'go', type: 'start', payload: { round: 0 } }, host, state);

  const dark = (await runtime.snapshotForPlayer!(state, host)) as QuantumMazePlayerSnapshot;
  assert.equal(dark.mine!.gates, null, 'Your own openings are undeveloped by default');
  assert.equal(dark.partner!.gates.length, 3, 'Your partner openings are readable');
  assert.deepEqual(dark.partner!.gates, state.chambers[1]!.gates);

  for (let spent = 0; spent < 3; spent += 1) {
    state = await runtime.applyAction({ actionId: `p${spent}`, type: 'pulse', payload: { round: 1 } }, host, state);
  }
  assert.equal(state.chambers[0]!.pulses, 0);
  await assert.rejects(
    runtime.validateAction({ actionId: 'p4', type: 'pulse', payload: { round: 1 } }, host, state),
    /No pulses remain/,
  );
  assert.equal(state.chambers[1]!.pulses, 3, 'Pulses are metered per chamber');

  const lit = (await runtime.snapshotForPlayer!(state, host)) as QuantumMazePlayerSnapshot;
  assert.deepEqual(lit.mine!.gates, state.chambers[0]!.gates, 'An active pulse develops your own openings');
  const expired = (await runtime.snapshotForPlayer!({ ...state, tick: state.chambers[0]!.revealUntil }, host)) as QuantumMazePlayerSnapshot;
  assert.equal(expired.mine!.gates, null, 'The pulse expires on the server clock');
});

test('observers, stale rounds, duplicates and malformed steps are refused', async () => {
  const runtime = new AuthoritativeRuntime(createQuantumMazeRuntime(() => 0));
  await runtime.createInstance({ sessionId: 'session', gameInstanceId: 'maze', seed: 'guard' });
  let sequence = 0;
  const submit = (actor: ActionContext, type: string, payload: unknown = {}) =>
    runtime.submit('maze', actor, { actionId: `action-${sequence++}`, type, payload });

  await submit(host, 'join');
  assert.equal((await submit(guest, 'start', { round: 0 })).receipt.status, 'rejected', 'Only the host opens a maze');
  assert.equal((await submit(host, 'start', { round: 7 })).receipt.status, 'rejected', 'Stale round token is refused');
  assert.equal((await submit(host, 'start', { round: 0 })).receipt.status, 'accepted');
  assert.equal((await submit(guest, 'step', { round: 1, dx: 1, dy: 0 })).receipt.status, 'rejected', 'Unseated actors cannot move');

  const stepAction: GameAction = { actionId: 'step-once', type: 'step', payload: { round: 1, dx: 0, dy: -1 } };
  assert.equal((await runtime.submit('maze', host, stepAction)).receipt.status, 'accepted');
  assert.equal((await runtime.submit('maze', host, stepAction)).applied, false, 'Replaying a step id does not move twice');

  const revision = runtime.getInstance('maze')!.revision;
  const stale = await runtime.submit('maze', host, {
    actionId: 'late', type: 'step', payload: { round: 1, dx: 0, dy: 1 }, expectedRevision: revision - 1,
  });
  assert.equal(stale.receipt.error?.code, 'stale_revision');

  const plain = createQuantumMazeRuntime(() => 0);
  let state = await plain.create({ sessionId: 'session', gameInstanceId: 'maze', seed: 'guard' });
  state = await plain.applyAction({ actionId: 'j', type: 'join', payload: {} }, host, state);
  state = await plain.applyAction({ actionId: 'go', type: 'start', payload: { round: 0 } }, host, state);
  await assert.rejects(plain.validateAction({ actionId: 'o', type: 'step', payload: { round: 1, dx: 1, dy: 0 } }, observer, state), /Player access/);
  await assert.rejects(plain.validateAction({ actionId: 'u', type: 'teleport', payload: {} }, host, state), /Unknown Quantum Maze action/);
  for (const payload of [null, [], 'nope', { round: 1 }, { round: 1, dx: 2, dy: 0 }, { round: 1, dx: 1, dy: 1 }, { round: 1, dx: 0.5, dy: 0 }, { round: 0, dx: 1, dy: 0 }, { round: 1, dx: 1, dy: 0, jump: true }]) {
    await assert.rejects(plain.validateAction({ actionId: 'bad', type: 'step', payload }, host, state), `payload ${JSON.stringify(payload)} must be refused`);
  }
});

test('the server clock re-seals the chambers when the deadline passes', async () => {
  const clock = { now: 0 };
  const runtime = createQuantumMazeRuntime(() => clock.now);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'maze', seed: 'clock' });
  state = await runtime.applyAction({ actionId: 'j', type: 'join', payload: {} }, host, state);
  state = await runtime.applyAction({ actionId: 'go', type: 'start', payload: { round: 0 } }, host, state);
  assert.equal(await runtime.advanceTime!(state), undefined, 'No elapsed time means no new revision');

  clock.now = 10_000;
  const ticked = (await runtime.advanceTime!(state))!;
  assert.equal(ticked.tick, 50);
  assert.equal(ticked.phase, 'running');
  assert.equal(((await runtime.snapshot(ticked)) as QuantumMazeSnapshot).remaining, 170);

  clock.now = 200_000;
  const expired = (await runtime.advanceTime!(ticked))!;
  assert.equal(expired.phase, 'failed');
  assert.equal(await runtime.advanceTime!(expired), undefined, 'A failed maze stops the clock');
  await assert.rejects(
    runtime.validateAction({ actionId: 's', type: 'step', payload: { round: 1, dx: 1, dy: 0 } }, host, expired),
    /No maze is running/,
  );
});

test('public and observer snapshots carry no layout, and departure clears the chambers', async () => {
  const runtime = createQuantumMazeRuntime(() => 0);
  let state = await runtime.create({ sessionId: 'session', gameInstanceId: 'maze', seed: 'private' });
  state = await runtime.applyAction({ actionId: 'j1', type: 'join', payload: {} }, host, state);
  state = await runtime.applyAction({ actionId: 'j2', type: 'join', payload: {} }, guest, state);
  state = await runtime.applyAction({ actionId: 'go', type: 'start', payload: { round: 0 } }, host, state);

  const open = (await runtime.snapshot(state)) as Record<string, unknown>;
  for (const hidden of ['random', 'seed', 'startedAt', 'seats', 'mine', 'partner', 'me']) {
    assert.equal(hidden in open, false, `${hidden} must stay off the public wire`);
  }
  const chambers = open['chambers'] as Array<Record<string, unknown>>;
  assert.equal(chambers.length, 2);
  for (const chamber of chambers) {
    assert.deepEqual(
      Object.keys(chamber).sort(),
      ['open', 'pressed', 'pulses', 'seats', 'solved', 'staffed'],
      'Public chamber progress carries no layout',
    );
  }
  assert.equal('runner' in chambers[0]!, false, 'Runner positions never appear in the public snapshot');

  const watching = (await runtime.snapshotForPlayer!(state, observer)) as QuantumMazePlayerSnapshot;
  assert.equal(watching.me, -1);
  assert.equal(watching.mine, null);
  assert.equal(watching.partner, null);

  const forGuest = (await runtime.snapshotForPlayer!(state, guest)) as QuantumMazePlayerSnapshot;
  assert.equal(forGuest.chamber, 1);
  assert.deepEqual(forGuest.partner!.gates, state.chambers[0]!.gates, 'Each runner reads the other chamber openings');
  assert.notDeepEqual(forGuest.mine!.switches, [], 'A runner sees their own switch cells');

  for (const actor of [host, guest]) {
    state = await runtime.applyAction({ actionId: `l-${actor.actorId}`, type: 'leave', payload: {} }, actor, state);
  }
  assert.equal(state.seats.length, 0);
  assert.equal(state.phase, 'ready');
  assert.deepEqual(state.chambers[0]!.switches, [], 'An empty maze is torn down, not accumulated');
  assert.equal(state.log.length, 0);
  assert.equal(GRID, 7);
});

test('restore requires the private checkpoint and rejects a public snapshot', async () => {
  const runtime = createQuantumMazeRuntime(() => 0);
  const state = await runtime.create({ sessionId: 'session', gameInstanceId: 'maze', seed: 'restore' });
  assert.deepEqual(await runtime.restore(state), state);
  await assert.rejects(runtime.restore(await runtime.snapshot(state)), /private Quantum Maze checkpoint/);
  await assert.rejects(runtime.restore('nope'));
  await assert.rejects(runtime.restore(null));
  await runtime.shutdown();
});
