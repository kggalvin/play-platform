import test from 'node:test';
import assert from 'node:assert/strict';
import { games, createDeckRuntime } from '../packages/deck-games/src/runtime.mjs';

const actor = (id, host = false) => ({ sessionId: 'session', gameInstanceId: 'instance', actorId: id, actorKind: 'human', grantedScopes: new Set(['game.action.submit', ...(host ? ['session.game.switch'] : [])]) });
const host = actor('host', true), guest = actor('guest');
const observer = { ...actor('observer'), grantedScopes: new Set() };
for (const game of games) {
  test(`${game.id}: authoritative round, private views, checkpoints and permissions`, async () => {
    let time = 1000;
    const runtime = createDeckRuntime(game.id, () => time);
    let state = await runtime.create({ seed: 'deterministic' });
    async function submit(type, payload, who = host) {
      const action = { actionId: 'test', type, payload };
      await runtime.validateAction(action, who, state);
      const before = structuredClone(state);
      const next = await runtime.applyAction(action, who, state);
      assert.deepEqual(state, before, 'Actions do not mutate checkpoints');
      state = next;
    }
    await submit('ready', {}); await submit('ready', {}, guest);
    await assert.rejects(submit('start', { bots: 1, round: 0 }, guest));
    await assert.rejects(submit('ready', {}, observer));
    await submit('start', { bots: 1, round: 0 });
    const input = { round: 1, x: .7, y: .3, action: game.buttons.length ? 0 : -1, tap: true, down: false };
    await assert.rejects(submit('input', { ...input, actorId: 'guest' }));
    await assert.rejects(submit('input', { ...input, x: NaN }));
    await assert.rejects(submit('input', { ...input, round: 0 }));
    await assert.rejects(submit('input', input, actor('outsider')));
    await submit('input', input, guest);
    time += 250;
    state = await runtime.advanceTime(state);
    assert.equal(state.tick, 5);
    assert.equal(state.players[1].action, -1);
    const publicView = await runtime.snapshot(state);
    assert.ok(!('random' in publicView) && !('board' in publicView));
    if (game.view) assert.equal(publicView.state, null, 'Private games hide boards from observers');
    const privateView = await runtime.snapshotForPlayer(state, guest);
    if (game.view) assert.ok(!('x' in privateView.players[1]), 'Private decisions hide input coordinates');
    else assert.equal(privateView.players[1].x, .7, 'Public renderers receive authoritative player coordinates');
    assert.deepEqual(privateView.state, game.view ? game.view(structuredClone(state.board), { players: state.players, t: state.tick / 20, dt: .05, me: 0 }, 1) : state.board);
    const checkpoint = await runtime.restore(state);
    time += game.duration * 1000;
    const finished = await runtime.advanceTime(state);
    assert.equal(finished.phase, 'finished');
    assert.deepEqual(await runtime.advanceTime(checkpoint), finished, 'RNG survives restoration');
    assert.equal(await runtime.advanceTime(finished), undefined);
    JSON.stringify(finished, (key, value) => {
      if (typeof value === 'number') assert.ok(Number.isFinite(value), `Finite numeric value: ${key}`);
      return value;
    });
    const solo = await runtime.create({ seed: 'solo' });
    const seated = await runtime.applyAction({ type: 'ready', payload: {} }, host, solo);
    const playing = await runtime.applyAction({ type: 'start', payload: { bots: game.bots ?? 1 } }, host, seated);
    time += game.duration * 1000;
    assert.equal((await runtime.advanceTime(playing)).phase, 'finished', 'Solo bots complete the full rule loop');
  });
}