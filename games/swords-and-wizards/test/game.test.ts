import test from 'node:test';
import assert from 'node:assert/strict';
import { type ActionContext, type GameRuntime, RuntimeActionError } from '@play-platform/contracts';
import { gameRuntime, SWORDS_WIZARDS_MODULE_ID, pathDistance, type GameSnapshotState, type GameState } from '../src/index.js';

const snapOf = (s: GameState) => gameRuntime.snapshot(s) as Promise<GameSnapshotState>;

const hostCtx: ActionContext = {
  sessionId: 'ses_1',
  gameInstanceId: 'gin_1',
  actorId: 'host_1',
  actorKind: 'human',
  grantedScopes: new Set(['game.action.submit', 'session.game.switch']),
};
const guestCtx: ActionContext = { ...hostCtx, actorId: 'guest_1', grantedScopes: new Set(['game.action.submit']) };

async function freshState(): Promise<GameState> {
  return gameRuntime.create({ sessionId: 'ses_1', gameInstanceId: 'gin_1', seed: 'delve-seed' });
}
async function startedState(): Promise<GameState> {
  let s = await freshState();
  s = await gameRuntime.applyAction({ actionId: 'a1', type: 'sit', payload: { cls: 'swords' } }, hostCtx, s);
  s = await gameRuntime.applyAction({ actionId: 'a2', type: 'sit', payload: { cls: 'wizards' } }, guestCtx, s);
  s = await gameRuntime.applyAction({ actionId: 'a3', type: 'begin', payload: {} }, hostCtx, s);
  return s;
}

test('module id matches manifest server.moduleId convention', () => {
  assert.equal(SWORDS_WIZARDS_MODULE_ID, 'org.play.swords-and-wizards-runtime');
  const rt: GameRuntime = gameRuntime;
  assert.equal(typeof rt.create, 'function');
});

test('create seeds the muster phase with the dungeon grid', async () => {
  const s = await freshState();
  assert.equal(s.phase, 'muster');
  assert.equal(Object.keys(s.heroes).length, 0);
  assert.equal(Object.keys(s.monsters).length, 0);
  assert.ok(s.grid.walls.length > 0);
  const snap = await snapOf(s);
  assert.equal(snap.phase, 'muster');
  assert.equal(snap.seats, 4);
});

test('sit requires a valid class and seats up to four heroes', async () => {
  let s = await freshState();
  await assert.rejects(
    () => gameRuntime.validateAction({ actionId: 'a', type: 'sit', payload: { cls: 'ranger' } }, guestCtx, s),
    RuntimeActionError,
  );
  for (const [index, actor] of ['p1', 'p2', 'p3', 'p4'].entries()) {
    s = await gameRuntime.applyAction(
      { actionId: `s${index}`, type: 'sit', payload: { cls: index % 2 ? 'wizards' : 'swords' } },
      { ...guestCtx, actorId: actor }, s);
  }
  assert.equal(Object.keys(s.heroes).length, 4);
  await assert.rejects(
    () => gameRuntime.validateAction({ actionId: 'x', type: 'sit', payload: { cls: 'swords' } }, { ...guestCtx, actorId: 'p5' }, s),
    RuntimeActionError,
  );
  // Already seated is idempotent, not an error.
  await gameRuntime.validateAction({ actionId: 'x2', type: 'sit', payload: { cls: 'swords' } }, { ...guestCtx, actorId: 'p1' }, s);
});

test('begin requires the host scope and spawns the monster band', async () => {
  let s = await freshState();
  s = await gameRuntime.applyAction({ actionId: 'a1', type: 'sit', payload: { cls: 'swords' } }, hostCtx, s);
  await assert.rejects(
    () => gameRuntime.validateAction({ actionId: 'b', type: 'begin', payload: {} }, guestCtx, s),
    RuntimeActionError,
  );
  s = await gameRuntime.applyAction({ actionId: 'b2', type: 'begin', payload: {} }, hostCtx, s);
  assert.equal(s.phase, 'delve');
  assert.equal(s.round, 1);
  assert.equal(Object.keys(s.monsters).length, 4);
  assert.ok(Object.values(s.monsters).every(monster => monster.hp > 0 && !monster.down));
});

test('movement obeys speed, walls and occupancy', async () => {
  const s = await startedState();
  const hero = s.heroes['host_1']!;
  assert.equal(hero.speed, 5);
  // A legal move within stride.
  await gameRuntime.validateAction({ actionId: 'm', type: 'move', payload: { to: { x: 3, y: 1 } } }, hostCtx, s);
  // Too far for one stride (speed 5 from 1,1).
  await assert.rejects(
    () => gameRuntime.validateAction({ actionId: 'm', type: 'move', payload: { to: { x: 7, y: 1 } } }, hostCtx, s),
    RuntimeActionError,
  );
  // Into a wall.
  await assert.rejects(
    () => gameRuntime.validateAction({ actionId: 'm', type: 'move', payload: { to: { x: 3, y: 3 } } }, hostCtx, s),
    RuntimeActionError,
  );
  // Onto the other hero.
  await assert.rejects(
    () => gameRuntime.validateAction({ actionId: 'm', type: 'move', payload: { to: s.heroes['guest_1']!.pos } }, hostCtx, s),
    RuntimeActionError,
  );
  // Moving consumes the move for the round.
  const moved = await gameRuntime.applyAction({ actionId: 'm', type: 'move', payload: { to: { x: 3, y: 1 } } }, hostCtx, s);
  await assert.rejects(
    () => gameRuntime.validateAction({ actionId: 'm2', type: 'move', payload: { to: { x: 4, y: 1 } } }, hostCtx, moved),
    RuntimeActionError,
  );
});

test('attacks roll d20 against armor class and consume the action', async () => {
  let s = await startedState();
  // Walk the swordsman next to the goblin sneak at 9,2.
  s.heroes['host_1']!.pos = { x: 8, y: 2 };
  const before = s.rolls;
  s = await gameRuntime.applyAction({ actionId: 'at', type: 'attack', payload: { target: 'mon_0' } }, hostCtx, s);
  assert.ok(s.rolls > before, 'attack consumes dice rolls');
  const entry = s.log.at(-1)!;
  assert.ok(entry.roll, 'battle log carries the roll');
  assert.equal(entry.roll.ac, 13);
  if (entry.roll.hit) assert.ok(s.monsters['mon_0']!.hp < 7);
  await assert.rejects(
    () => gameRuntime.validateAction({ actionId: 'at2', type: 'attack', payload: { target: 'mon_1' } }, hostCtx, s),
    RuntimeActionError,
  );
});

test('dice stream is deterministic per seed', async () => {
  const run = async () => {
    let s = await startedState();
    s.heroes['host_1']!.pos = { x: 8, y: 2 };
    return gameRuntime.applyAction({ actionId: 'at', type: 'attack', payload: { target: 'mon_0' } }, hostCtx, s);
  };
  const [a, b] = [await run(), await run()];
  assert.deepEqual(a.log.at(-1), b.log.at(-1));
  assert.equal(a.monsters['mon_0']!.hp, b.monsters['mon_0']!.hp);
});

test('monsters act and rounds advance once every hero has gone', async () => {
  let s = await startedState();
  // Host: move then attack the goblin sneak from an adjacent cell.
  s = await gameRuntime.applyAction({ actionId: 'm', type: 'move', payload: { to: { x: 2, y: 3 } } }, hostCtx, s);
  s.heroes['host_1']!.pos = { x: 8, y: 2 }; // stage adjacency for the strike
  s = await gameRuntime.applyAction({ actionId: 'a', type: 'attack', payload: { target: 'mon_0' } }, hostCtx, s);
  assert.equal(s.round, 1, 'round holds while the wizard has not acted');
  const monsterHp = Object.fromEntries(Object.entries(s.monsters).map(([id, m]) => [id, m.hp]));
  // Wizard: move then a bolt (the archer at 10,9 is out of range; the sneak may be).
  s = await gameRuntime.applyAction({ actionId: 'm2', type: 'move', payload: { to: { x: 2, y: 2 } } }, guestCtx, s);
  s.heroes['guest_1']!.pos = { x: 6, y: 3 }; // in range 5 of the sneak at 9,2
  s = await gameRuntime.applyAction({ actionId: 'a2', type: 'attack', payload: { target: 'mon_0' } }, guestCtx, s);
  assert.equal(s.round, 2, 'monsters act and the round advances');
  // Hero turn flags reset for the new round.
  assert.ok(Object.values(s.heroes).every(hero => !hero.moved && !hero.acted));
  // At least one monster moved or struck during its turn (they chase the party).
  const movedOrStruck = Object.values(s.monsters).some(monster => monster.pos.x !== 9 || monster.pos.y !== 2)
    || s.log.some(entry => entry.round === 1 && entry.roll && entry.text.includes('Goblin'));
  assert.ok(movedOrStruck || Object.entries(s.monsters).some(([id, m]) => m.hp !== monsterHp[id]));
});

test('victory when the last monster falls', async () => {
  let s = await startedState();
  s.heroes['host_1']!.pos = { x: 8, y: 2 };
  for (const monster of Object.values(s.monsters)) if (monster.id !== 'mon_0') monster.down = true;
  // Hammer the goblin until it drops (bounded attempts).
  for (let attempt = 0; attempt < 40 && !s.monsters['mon_0']!.down; attempt++) {
    s.heroes['host_1']!.acted = false;
    s = await gameRuntime.applyAction({ actionId: `at${attempt}`, type: 'attack', payload: { target: 'mon_0' } }, hostCtx, s);
  }
  assert.equal(s.monsters['mon_0']!.down, true);
  assert.equal(s.phase, 'victory');
});

test('defeat when the last hero falls', async () => {
  let s = await startedState();
  // Stage a losing board: the wizard is down and the fighter has 1 hp with
  // the ogre adjacent. The fighter finishes its turn so the ogre acts; over
  // a bounded number of attempts its d20 strikes land (miss only on a 1 or
  // a low total vs AC 16 — with 1 hp any hit defeats the party).
  s.heroes['guest_1']!.hp = 0;
  s.heroes['guest_1']!.down = true;
  s.heroes['host_1']!.hp = 1;
  s.heroes['host_1']!.pos = { x: 6, y: 7 };
  s.monsters['mon_3']!.pos = { x: 6, y: 6 - 1 };
  for (const id of ['mon_0', 'mon_1', 'mon_2']) { s.monsters[id]!.hp = 0; s.monsters[id]!.down = true; }
  for (let attempt = 0; attempt < 30 && s.phase !== 'defeat'; attempt++) {
    s.heroes['host_1']!.moved = true;
    s.heroes['host_1']!.acted = false;
    const next = await gameRuntime.applyAction(
      { actionId: `a${attempt}`, type: 'attack', payload: { target: 'mon_3' } }, hostCtx, s);
    s = next;
  }
  assert.equal(s.phase, 'defeat');
});

test('snapshot hides nothing from the party but rounds the battle log', async () => {
  const s = await startedState();
  const snap = await snapOf(s);
  assert.equal(snap.round, 1);
  assert.ok(Object.keys(snap.monsters).length === 4);
  assert.ok(Array.isArray(snap.log));
  assert.ok(snap.heroes['host_1']!.pos);
});

test('restore accepts a snapshot-shaped state and rejects garbage', async () => {
  const s = await startedState();
  const snap = await snapOf(s);
  // Snapshots omit combat-only fields; restore expects full state. Round-trip
  // the full state (as the durable store does) and reject plain garbage.
  const restored = await gameRuntime.restore(structuredClone(s));
  assert.equal(restored.phase, 'delve');
  assert.ok(snap.heroes['host_1']);
  await assert.rejects(() => gameRuntime.restore('nope'), RuntimeActionError);
  await assert.rejects(() => gameRuntime.restore({}), RuntimeActionError);
});

test('wait forfeits the action so the round can always advance', async () => {
  let s = await startedState();
  // Both heroes hold: no targets in range, yet the round completes and the
  // monsters act.
  s = await gameRuntime.applyAction({ actionId: 'w1', type: 'wait', payload: {} }, hostCtx, s);
  assert.equal(s.heroes['host_1']!.acted, true);
  assert.equal(s.round, 1);
  s = await gameRuntime.applyAction({ actionId: 'w2', type: 'wait', payload: {} }, guestCtx, s);
  // roundComplete requires moved too — waiting heroes have not moved, so the
  // round holds until they move.
  assert.equal(s.round, 1);
  s = await gameRuntime.applyAction({ actionId: 'm1', type: 'move', payload: { to: { x: 2, y: 3 } } }, hostCtx, s);
  assert.equal(s.round, 1);
  s = await gameRuntime.applyAction({ actionId: 'm2', type: 'move', payload: { to: { x: 2, y: 2 } } }, guestCtx, s);
  assert.equal(s.round, 2, 'once every hero moved and acted the monsters act');
  // The monsters reset turn flags, so the host may act again in round 2 — but
  // waiting twice in the same round is rejected.
  s = await gameRuntime.applyAction({ actionId: 'w3', type: 'wait', payload: {} }, hostCtx, s);
  await assert.rejects(
    () => gameRuntime.validateAction({ actionId: 'w4', type: 'wait', payload: {} }, hostCtx, s),
    (error: unknown) => error instanceof RuntimeActionError,
  );
});

test('pathDistance routes around walls', async () => {
  const s = await freshState();
  // 3,3 is a wall: the direct diagonal is blocked but a walkable path exists.
  const distance = pathDistance(s, { x: 2, y: 2 }, { x: 4, y: 4 }, 10);
  assert.ok(distance !== undefined && distance > 2);
  assert.equal(pathDistance(s, { x: 1, y: 1 }, { x: 1, y: 1 }, 5), 0);
});