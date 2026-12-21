/**
 * Swords & Wizards: a server-authoritative tactical dungeon arena inspired by
 * classic tabletop rules (d20 checks vs armor class, hit points, movement in
 * five-foot squares) and virtual tabletops like Open-VTT (grid maps, tokens,
 * area targeting, rule-driven monster stand-ins for the DM). This module is
 * the `server.moduleId` referenced by the swords-and-wizards manifest.
 *
 * Design notes
 * - Party of heroes (human players) fights a rule-driven monster band. The
 *   host opens the delve; every seated hero gets one move and one action per
 *   round. When every standing hero has acted, the monsters act (they chase
 *   the nearest hero and strike), then the next round begins.
 * - Attack resolution follows the tabletop formula: roll d20 + attack bonus
 *   vs the target's armor class, then roll damage dice on a hit. All dice are
 *   rolled server-side from a deterministic per-action stream so snapshots,
 *   restores and observers all see the same battle log.
 * - Two classes: `swords` (fighter: durable, melee) and `wizards` (fragile,
 *   ranged bolts). Observers may watch; only seated heroes act.
 */
import {
  type ActionContext,
  type GameAction,
  type GameRuntime,
  RuntimeActionError,
  RUNTIME_ERROR_CODES as E,
} from '@play-platform/contracts';

export const SWORDS_WIZARDS_MODULE_ID = 'org.play.swords-and-wizards-runtime';

export type HeroClass = 'swords' | 'wizards';
export type Phase = 'muster' | 'delve' | 'victory' | 'defeat';

export interface Cell { x: number; y: number }
export interface Combatant {
  id: string;
  kind: 'hero' | 'monster';
  cls?: HeroClass;
  name: string;
  hp: number;
  maxHp: number;
  ac: number;
  attack: number;
  damage: [count: number, sides: number, bonus: number];
  speed: number;
  range: number;
  pos: Cell;
  moved: boolean;
  acted: boolean;
  down: boolean;
}
export interface LogEntry { round: number; text: string; roll?: { d20: number; total: number; ac: number; hit: boolean; damage?: number } }

export interface GameState {
  seed: string;
  phase: Phase;
  round: number;
  /** Deterministic dice stream counter; every roll consumes one value. */
  rolls: number;
  grid: { width: number; height: number; walls: Cell[] };
  heroes: Record<string, Combatant>;
  monsters: Record<string, Combatant>;
  log: LogEntry[];
}

export interface SnapshotCombatant {
  id: string; kind: 'hero' | 'monster'; cls?: HeroClass; name: string;
  hp: number; maxHp: number; ac: number; pos: Cell; down: boolean;
  moved: boolean; acted: boolean; range: number;
}
export interface GameSnapshotState {
  phase: Phase;
  round: number;
  grid: { width: number; height: number; walls: Cell[] };
  heroes: Record<string, SnapshotCombatant>;
  monsters: Record<string, SnapshotCombatant>;
  log: LogEntry[];
  seats: number;
}

const GRID_WIDTH = 12;
const GRID_HEIGHT = 12;
const MAX_SEATS = 4;
const MAX_LOG = 60;

const HERO_STATS: Record<HeroClass, { hp: number; ac: number; attack: number; damage: [number, number, number]; speed: number; range: number; label: string }> = {
  swords: { hp: 24, ac: 16, attack: 5, damage: [1, 8, 3], speed: 5, range: 1, label: 'Swordfighter' },
  wizards: { hp: 14, ac: 12, attack: 6, damage: [1, 6, 2], speed: 4, range: 5, label: 'Wizard' },
};

interface MonsterSpec { name: string; hp: number; ac: number; attack: number; damage: [number, number, number]; speed: number; range: number; spawn: Cell }
const MONSTER_BAND: MonsterSpec[] = [
  { name: 'Goblin Sneak', hp: 7, ac: 13, attack: 4, damage: [1, 6, 2], speed: 5, range: 1, spawn: { x: 9, y: 2 } },
  { name: 'Goblin Archer', hp: 6, ac: 12, attack: 5, damage: [1, 6, 1], speed: 4, range: 4, spawn: { x: 10, y: 9 } },
  { name: 'Orc Bruiser', hp: 15, ac: 13, attack: 5, damage: [1, 10, 3], speed: 4, range: 1, spawn: { x: 9, y: 6 } },
  { name: 'Cave Ogre', hp: 26, ac: 11, attack: 6, damage: [2, 6, 4], speed: 3, range: 1, spawn: { x: 6, y: 9 } },
];

const WALLS: Cell[] = [
  { x: 3, y: 3 }, { x: 4, y: 3 }, { x: 8, y: 3 }, { x: 3, y: 4 }, { x: 8, y: 4 },
  { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 3, y: 8 }, { x: 8, y: 8 }, { x: 3, y: 9 },
  { x: 8, y: 9 }, { x: 5, y: 1 }, { x: 6, y: 10 },
];
const HERO_SPAWNS: Cell[] = [{ x: 1, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 1 }, { x: 1, y: 3 }];

function fail(message: string): never {
  throw new RuntimeActionError(E.invalidPayload, message, false);
}
function isInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v);
}
function key(pos: Cell): string {
  return `${pos.x},${pos.y}`;
}
function chebyshev(a: Cell, b: Cell): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}
function isWall(state: Readonly<GameState>, pos: Cell): boolean {
  return state.grid.walls.some(wall => wall.x === pos.x && wall.y === pos.y);
}
function combatantAt(state: Readonly<GameState>, pos: Cell): Combatant | undefined {
  return [...Object.values(state.heroes), ...Object.values(state.monsters)]
    .find(unit => !unit.down && unit.pos.x === pos.x && unit.pos.y === pos.y);
}
function inBounds(state: Readonly<GameState>, pos: Cell): boolean {
  return pos.x >= 0 && pos.x < state.grid.width && pos.y >= 0 && pos.y < state.grid.height;
}
function walkable(state: Readonly<GameState>, pos: Cell): boolean {
  return inBounds(state, pos) && !isWall(state, pos) && !combatantAt(state, pos);
}
/** Shortest-step distance through walkable cells (BFS), capped at limit. */
export function pathDistance(state: Readonly<GameState>, from: Cell, to: Cell, limit: number): number | undefined {
  if (from.x === to.x && from.y === to.y) return 0;
  const seen = new Set([key(from)]);
  let frontier = [from];
  for (let steps = 1; steps <= limit; steps++) {
    const next: Cell[] = [];
    for (const cell of frontier) {
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const probe = { x: cell.x + dx, y: cell.y + dy };
        if (probe.x === to.x && probe.y === to.y) return steps;
        if (seen.has(key(probe)) || !walkable(state, probe)) continue;
        seen.add(key(probe));
        next.push(probe);
      }
    }
    frontier = next;
    if (!frontier.length) return undefined;
  }
  return undefined;
}

/** Deterministic dice stream: FNV-hash the seed with the roll counter. */
function roller(state: GameState): (sides: number) => number {
  return sides => {
    let hash = 2166136261;
    const text = `${state.seed}:${state.rolls}`;
    for (const character of text) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619) >>> 0;
    state.rolls++;
    return (hash % sides) + 1;
  };
}
function rollDice(roll: (sides: number) => number, [count, sides, bonus]: [number, number, number]): number {
  let total = bonus;
  for (let index = 0; index < count; index++) total += roll(sides);
  return Math.max(1, total);
}

function pushLog(state: GameState, entry: LogEntry): void {
  state.log = [...state.log.slice(-(MAX_LOG - 1)), entry];
}

function makeHero(actorId: string, cls: HeroClass, index: number): Combatant {
  const stats = HERO_STATS[cls];
  return {
    id: actorId, kind: 'hero', cls, name: stats.label,
    hp: stats.hp, maxHp: stats.hp, ac: stats.ac, attack: stats.attack,
    damage: [...stats.damage], speed: stats.speed, range: stats.range,
    pos: { ...HERO_SPAWNS[index % HERO_SPAWNS.length]! },
    moved: false, acted: false, down: false,
  };
}
function makeMonster(spec: MonsterSpec, index: number): Combatant {
  return {
    id: `mon_${index}`, kind: 'monster', name: spec.name,
    hp: spec.hp, maxHp: spec.hp, ac: spec.ac, attack: spec.attack,
    damage: [...spec.damage], speed: spec.speed, range: spec.range,
    pos: { ...spec.spawn }, moved: false, acted: false, down: false,
  };
}

function strike(state: GameState, attacker: Combatant, target: Combatant): void {
  const roll = roller(state);
  const d20 = roll(20);
  const total = d20 + attacker.attack;
  const hit = d20 === 20 || (d20 !== 1 && total >= target.ac);
  const damage = hit ? rollDice(roll, attacker.damage) : undefined;
  if (hit && damage !== undefined) {
    target.hp = Math.max(0, target.hp - damage);
    if (target.hp === 0) target.down = true;
  }
  pushLog(state, {
    round: state.round,
    text: hit
      ? `${attacker.name} hits ${target.name} for ${damage} (${d20}+${attacker.attack} vs AC ${target.ac})${target.down ? ' — down!' : ''}`
      : `${attacker.name} misses ${target.name} (${d20}+${attacker.attack} vs AC ${target.ac})`,
    roll: { d20, total, ac: target.ac, hit, damage },
  });
}

function monstersAct(state: GameState): void {
  for (const monster of Object.values(state.monsters)) {
    if (monster.down) continue;
    const foes = Object.values(state.heroes).filter(hero => !hero.down);
    if (!foes.length) break;
    // Chase the nearest hero; step toward it along the walkable frontier.
    let nearest = foes[0]!;
    let nearestDistance = pathDistance(state, monster.pos, nearest.pos, 60) ?? chebyshev(monster.pos, nearest.pos);
    for (const foe of foes.slice(1)) {
      const distance = pathDistance(state, monster.pos, foe.pos, 60) ?? chebyshev(monster.pos, foe.pos);
      if (distance < nearestDistance) { nearest = foe; nearestDistance = distance; }
    }
    if (chebyshev(monster.pos, nearest.pos) > monster.range) {
      let remaining = monster.speed;
      while (remaining > 0 && chebyshev(monster.pos, nearest.pos) > monster.range) {
        let best: Cell | undefined;
        let bestDistance = chebyshev(monster.pos, nearest.pos);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          if (dx === 0 && dy === 0) continue;
          const probe = { x: monster.pos.x + dx, y: monster.pos.y + dy };
          if (!walkable(state, probe)) continue;
          const distance = chebyshev(probe, nearest.pos);
          if (distance < bestDistance) { best = probe; bestDistance = distance; }
        }
        if (!best) break;
        monster.pos = best;
        remaining--;
      }
    }
    if (chebyshev(monster.pos, nearest.pos) <= monster.range) strike(state, monster, nearest);
  }
  for (const hero of Object.values(state.heroes)) { hero.moved = false; hero.acted = false; }
  state.round++;
  pushLog(state, { round: state.round, text: `Round ${state.round} begins.` });
}

function checkOutcome(state: GameState): void {
  const heroesStanding = Object.values(state.heroes).some(hero => !hero.down);
  const monstersStanding = Object.values(state.monsters).some(monster => !monster.down);
  if (!monstersStanding && state.phase === 'delve') {
    state.phase = 'victory';
    pushLog(state, { round: state.round, text: 'The dungeon falls silent. Victory!' });
  } else if (!heroesStanding && state.phase === 'delve') {
    state.phase = 'defeat';
    pushLog(state, { round: state.round, text: 'The party has fallen. Defeat.' });
  }
}

function snapshotUnit(unit: Combatant): SnapshotCombatant {
  return {
    id: unit.id, kind: unit.kind, cls: unit.cls, name: unit.name,
    hp: unit.hp, maxHp: unit.maxHp, ac: unit.ac, pos: { ...unit.pos },
    down: unit.down, moved: unit.moved, acted: unit.acted, range: unit.range,
  };
}

function roundComplete(state: Readonly<GameState>): boolean {
  const heroes = Object.values(state.heroes).filter(hero => !hero.down);
  return heroes.length > 0 && heroes.every(hero => hero.moved && hero.acted);
}

export const gameRuntime: GameRuntime<GameState> = {
  async create({ seed }) {
    return {
      seed,
      phase: 'muster',
      round: 0,
      rolls: 0,
      grid: { width: GRID_WIDTH, height: GRID_HEIGHT, walls: WALLS.map(wall => ({ ...wall })) },
      heroes: {},
      monsters: {},
      log: [{ round: 0, text: 'The party musters at the dungeon mouth. Choose a class and take a seat.' }],
    };
  },

  async validateAction(a: GameAction, c: ActionContext, s: Readonly<GameState>) {
    if (!c.grantedScopes.has('game.action.submit')) {
      throw new RuntimeActionError(E.missingScope, 'Actor lacks game.action.submit scope.', false);
    }
    if (!['sit', 'begin', 'move', 'attack', 'wait'].includes(a.type)) {
      throw new RuntimeActionError(E.unknownActionType, `Unknown action type: ${a.type}`, false);
    }
    const payload = (typeof a.payload === 'object' && a.payload !== null && !Array.isArray(a.payload) ? a.payload : {}) as Record<string, unknown>;

    if (a.type === 'sit') {
      if (Object.hasOwn(s.heroes, c.actorId)) return; // already seated: idempotent
      if (s.phase !== 'muster') fail('The delve has already begun.');
      if (Object.keys(s.heroes).length >= MAX_SEATS) fail('All four hero seats are occupied.');
      const cls = payload['cls'];
      if (cls !== 'swords' && cls !== 'wizards') fail('Choose the swords or wizards class.');
      return;
    }
    if (a.type === 'begin') {
      if (!c.grantedScopes.has('session.game.switch')) {
        throw new RuntimeActionError(E.missingScope, 'Only the platform host opens the delve.', false);
      }
      if (s.phase !== 'muster') fail('The delve is already underway.');
      if (!Object.keys(s.heroes).length) fail('At least one hero must take a seat.');
      return;
    }

    // In-delve actions.
    if (s.phase !== 'delve') fail('The delve is not underway.');
    const hero = s.heroes[c.actorId];
    if (!hero) fail('Take a seat before adventuring.');
    if (hero.down) fail('You are down.');

    if (a.type === 'move') {
      if (hero.moved) fail('You have already moved this round.');
      const to = payload['to'];
      if (typeof to !== 'object' || to === null) fail('move payload requires a target cell.');
      const { x, y } = to as Cell;
      if (!isInt(x) || !isInt(y)) fail('Target cell must be integer coordinates.');
      if (!inBounds(s, { x, y })) fail('Target cell is outside the dungeon.');
      if (isWall(s, { x, y })) fail('A wall blocks that cell.');
      if (combatantAt(s, { x, y })) fail('That cell is occupied.');
      const distance = pathDistance(s, hero.pos, { x, y }, hero.speed);
      if (distance === undefined) fail(`That cell is beyond your ${hero.speed}-square stride.`);
      return;
    }

    // wait (Dodge/Ready): forfeit the action so the round can advance even
    // when no target is in range — a hero is never stuck.
    if (a.type === 'wait') {
      if (hero.acted) fail('You have already acted this round.');
      return;
    }

    // attack
    if (hero.acted) fail('You have already acted this round.');
    const targetId = payload['target'];
    if (typeof targetId !== 'string') fail('attack payload requires a target id.');
    const target = s.monsters[targetId] ?? s.heroes[targetId];
    if (!target || target.down) fail('That target is not standing.');
    if (target.id === hero.id) fail('You cannot attack yourself.');
    if (chebyshev(hero.pos, target.pos) > hero.range) fail(`${target.name} is out of range.`);
  },

  async applyAction(a: GameAction, c: ActionContext, s: Readonly<GameState>): Promise<GameState> {
    const next: GameState = structuredClone(s);
    const payload = (typeof a.payload === 'object' && a.payload !== null ? a.payload : {}) as Record<string, unknown>;

    if (a.type === 'sit') {
      if (!Object.hasOwn(next.heroes, c.actorId)) {
        next.heroes[c.actorId] = makeHero(c.actorId, payload['cls'] as HeroClass, Object.keys(next.heroes).length);
        pushLog(next, { round: 0, text: `${next.heroes[c.actorId]!.name} joins the party.` });
      }
      return next;
    }
    if (a.type === 'begin') {
      next.phase = 'delve';
      next.round = 1;
      next.monsters = Object.fromEntries(MONSTER_BAND.map((spec, index) => [`mon_${index}`, makeMonster(spec, index)]));
      pushLog(next, { round: 1, text: 'The delve begins! Monsters lurk in the dark.' });
      return next;
    }

    const hero = next.heroes[c.actorId]!;
    if (a.type === 'move') {
      hero.pos = { ...(payload['to'] as Cell) };
      hero.moved = true;
      pushLog(next, { round: next.round, text: `${hero.name} moves to ${hero.pos.x},${hero.pos.y}.` });
    } else if (a.type === 'wait') {
      hero.acted = true;
      pushLog(next, { round: next.round, text: `${hero.name} holds a defensive stance.` });
    } else {
      const target = next.monsters[payload['target'] as string] ?? next.heroes[payload['target'] as string];
      strike(next, hero, target!);
      hero.acted = true;
    }

    if (roundComplete(next) && next.phase === 'delve') monstersAct(next);
    checkOutcome(next);
    return next;
  },

  async snapshot(s: Readonly<GameState>): Promise<GameSnapshotState> {
    return {
      phase: s.phase,
      round: s.round,
      grid: { width: s.grid.width, height: s.grid.height, walls: s.grid.walls.map(wall => ({ ...wall })) },
      heroes: Object.fromEntries(Object.entries(s.heroes).map(([id, hero]) => [id, snapshotUnit(hero)])),
      monsters: Object.fromEntries(Object.entries(s.monsters).map(([id, monster]) => [id, snapshotUnit(monster)])),
      log: s.log.map(entry => ({ ...entry, roll: entry.roll ? { ...entry.roll } : undefined })),
      seats: MAX_SEATS,
    };
  },

  async restore(s: unknown): Promise<GameState> {
    const st = s as GameState;
    if (typeof st !== 'object' || st === null || !('heroes' in st) || !('monsters' in st) || !('grid' in st)) {
      throw new RuntimeActionError(E.invalidPayload, 'Cannot restore swords-and-wizards state.', false);
    }
    return st;
  },

  async shutdown() {
    // Stateless runtime: the durable store owns persistence.
  },
};