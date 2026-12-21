/**
 * Tiny Planet: a shared miniature world. Walkers move across the surface of a
 * seeded globe and plant props from a private satchel of seed packets. The
 * server owns the terrain, every position, the prop ledger, the day cycle and
 * the satchel each player draws from.
 */
import {
  type ActionContext,
  type GameAction,
  type GameRuntime,
  RuntimeActionError,
  RUNTIME_ERROR_CODES as E,
} from '@play-platform/contracts';

export const TINY_PLANET_MODULE_ID = 'org.play.tiny-planet-runtime';

/** Prop vocabulary; indexes are what travels on the wire. */
export const KINDS = ['pine', 'boulder', 'bloom', 'beacon', 'arch', 'pond'] as const;
export type PropKind = (typeof KINDS)[number];

const HZ = 4;
const DAY_SECONDS = 120;
const MAX_WALKERS = 8;
const MAX_PROPS = 120;
const MAX_LOG = 10;
const SATCHEL = 3;
const MAX_STEP = 0.14;
const LAT_LIMIT = 1.45;

export interface PlanetWalker {
  id: string;
  lat: number;
  lon: number;
  hue: number;
  planted: number;
}

export interface PlanetProp {
  id: number;
  lat: number;
  lon: number;
  kind: number;
  hue: number;
}

export interface Continent {
  lat: number;
  lon: number;
  radius: number;
  lift: number;
}

export interface TinyPlanetState {
  phase: 'ready' | 'live';
  round: number;
  tick: number;
  startedAt: number;
  sun: number;
  walkers: PlanetWalker[];
  props: PlanetProp[];
  continents: Continent[];
  nextProp: number;
  log: string[];
  /** Private checkpoint fields; these never reach a browser as a whole. */
  seed: number;
  random: number;
  satchels: Record<string, number[]>;
}

export interface TinyPlanetSnapshot {
  phase: TinyPlanetState['phase'];
  round: number;
  tick: number;
  sun: number;
  kinds: string[];
  capacity: number;
  walkers: PlanetWalker[];
  props: PlanetProp[];
  continents: Continent[];
  log: string[];
}

export interface TinyPlanetPlayerSnapshot extends TinyPlanetSnapshot {
  me: number;
  /** The requesting player's seed packets; absent from every other view. */
  satchel: number[] | null;
}

function fail(message: string): never {
  throw new RuntimeActionError(E.invalidPayload, message, false);
}

function hash(seed: string): number {
  let value = 2166136261;
  for (const letter of seed) value = Math.imul(value ^ letter.charCodeAt(0), 16777619) >>> 0;
  return value >>> 0;
}

function nextRandom(state: TinyPlanetState): number {
  state.random = (Math.imul(state.random, 1664525) + 1013904223) >>> 0;
  return state.random / 4294967296;
}

function continents(seed: number): Continent[] {
  let value = seed >>> 0;
  const roll = (): number => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
  return Array.from({ length: 5 }, () => ({
    lat: (roll() - 0.5) * 2.2,
    lon: roll() * Math.PI * 2,
    radius: 0.45 + roll() * 0.5,
    lift: 0.03 + roll() * 0.06,
  }));
}

function drawPackets(state: TinyPlanetState, count = SATCHEL): number[] {
  return Array.from({ length: count }, () => Math.floor(nextRandom(state) * KINDS.length) % KINDS.length);
}

function walkerOf(state: Readonly<TinyPlanetState>, actorId: string): number {
  return state.walkers.findIndex((walker) => walker.id === actorId);
}

/**
 * Surface lift at a point, derived from the authoritative continent list.
 * Exported so the renderer plants props on exactly the terrain the server
 * describes instead of inventing its own height field.
 */
export function elevation(land: readonly Continent[], lat: number, lon: number): number {
  const point = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)] as const;
  let lift = 0;
  for (const continent of land) {
    const centre = [
      Math.cos(continent.lat) * Math.cos(continent.lon),
      Math.sin(continent.lat),
      Math.cos(continent.lat) * Math.sin(continent.lon),
    ] as const;
    const arc = Math.acos(Math.max(-1, Math.min(1, point[0] * centre[0] + point[1] * centre[1] + point[2] * centre[2])));
    if (arc < continent.radius) lift += continent.lift * (1 - arc / continent.radius);
  }
  return lift;
}

function note(state: TinyPlanetState, line: string): void {
  state.log.push(line);
  if (state.log.length > MAX_LOG) state.log.splice(0, state.log.length - MAX_LOG);
}

function view(state: Readonly<TinyPlanetState>): TinyPlanetSnapshot {
  return {
    phase: state.phase,
    round: state.round,
    tick: state.tick,
    sun: state.sun,
    kinds: [...KINDS],
    capacity: MAX_PROPS,
    walkers: state.walkers.map((walker) => ({ ...walker })),
    props: state.props.map((prop) => ({ ...prop })),
    continents: state.continents.map((continent) => ({ ...continent })),
    log: [...state.log],
  };
}

export function createTinyPlanetRuntime(now: () => number = Date.now): GameRuntime<TinyPlanetState> {
  return {
    async create({ seed }) {
      const value = hash(seed);
      return {
        phase: 'ready',
        round: 0,
        tick: 0,
        startedAt: 0,
        sun: 0,
        walkers: [],
        props: [],
        continents: continents(value),
        nextProp: 1,
        log: [],
        seed: value,
        random: value,
        satchels: {},
      };
    },

    async validateAction(action: GameAction, actor: ActionContext, state: Readonly<TinyPlanetState>) {
      if (!actor.grantedScopes.has('game.action.submit')) {
        throw new RuntimeActionError(E.missingScope, 'Player access is required to act.', false);
      }
      const payload = action.payload;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) fail('Expected an action object.');
      const body = payload as Record<string, unknown>;
      const index = walkerOf(state, actor.actorId);

      if (action.type === 'join') {
        if (index >= 0) fail('You already walk this planet.');
        if (state.walkers.length >= MAX_WALKERS) fail('The planet holds eight walkers.');
        return;
      }
      if (action.type === 'leave') {
        if (index < 0) fail('You are not on the planet.');
        return;
      }
      if (action.type === 'reset') {
        if (!actor.grantedScopes.has('session.game.switch')) {
          throw new RuntimeActionError(E.missingScope, 'Only the host reseeds the planet.', false);
        }
        if (body['round'] !== state.round) fail('This planet has already been reseeded.');
        return;
      }
      if (action.type === 'walk') {
        if (index < 0) fail('Land on the planet before walking.');
        const dlat = body['dlat'];
        const dlon = body['dlon'];
        for (const value of [dlat, dlon]) {
          if (typeof value !== 'number' || !Number.isFinite(value)) fail('A step needs numeric dlat and dlon.');
          if (Math.abs(value as number) > MAX_STEP) fail('That step is longer than one stride.');
        }
        if (Object.keys(body).some((key) => !['dlat', 'dlon'].includes(key))) fail('Unexpected walk field.');
        return;
      }
      if (action.type === 'plant') {
        if (index < 0) fail('Land on the planet before planting.');
        const slot = body['slot'];
        if (!Number.isInteger(slot) || (slot as number) < 0 || (slot as number) >= SATCHEL) {
          fail(`Choose a seed packet between 0 and ${SATCHEL - 1}.`);
        }
        if (!state.satchels[actor.actorId]) fail('Your satchel is empty.');
        if (Object.keys(body).some((key) => key !== 'slot')) fail('Unexpected plant field.');
        return;
      }
      throw new RuntimeActionError(E.unknownActionType, `Unknown Tiny Planet action: ${action.type}`, false);
    },

    async applyAction(action: GameAction, actor: ActionContext, state: Readonly<TinyPlanetState>) {
      const next = structuredClone(state) as TinyPlanetState;
      const body = action.payload as Record<string, unknown>;

      if (action.type === 'join') {
        const hue = Math.floor(nextRandom(next) * 360);
        next.walkers.push({
          id: actor.actorId,
          lat: (nextRandom(next) - 0.5) * 1.6,
          lon: nextRandom(next) * Math.PI * 2,
          hue,
          planted: 0,
        });
        next.satchels[actor.actorId] = drawPackets(next);
        if (next.phase === 'ready') {
          next.phase = 'live';
          next.startedAt = now();
          next.tick = 0;
        }
        note(next, 'A walker landed on the planet.');
        return next;
      }
      if (action.type === 'leave') {
        next.walkers = next.walkers.filter((walker) => walker.id !== actor.actorId);
        delete next.satchels[actor.actorId];
        note(next, 'A walker left the planet.');
        if (next.walkers.length === 0) {
          next.phase = 'ready';
          next.sun = 0;
          next.tick = 0;
        }
        return next;
      }
      if (action.type === 'reset') {
        next.round += 1;
        next.props = [];
        next.nextProp = 1;
        next.continents = continents((next.random ^ ((next.round + 1) * 0x9e3779b1)) >>> 0);
        for (const walker of next.walkers) next.satchels[walker.id] = drawPackets(next);
        next.walkers = next.walkers.map((walker) => ({ ...walker, planted: 0 }));
        next.log = [];
        note(next, 'The host reseeded the terrain.');
        return next;
      }

      const walker = next.walkers[walkerOf(next, actor.actorId)]!;

      if (action.type === 'walk') {
        walker.lat = Math.max(-LAT_LIMIT, Math.min(LAT_LIMIT, walker.lat + Number(body['dlat'])));
        let lon = (walker.lon + Number(body['dlon'])) % (Math.PI * 2);
        if (lon < 0) lon += Math.PI * 2;
        walker.lon = Math.round(lon * 10000) / 10000;
        walker.lat = Math.round(walker.lat * 10000) / 10000;
        return next;
      }

      const satchel = next.satchels[actor.actorId]!;
      const slot = Number(body['slot']);
      const kind = satchel[slot]!;
      next.props.push({
        id: next.nextProp,
        lat: walker.lat,
        lon: walker.lon,
        kind,
        hue: walker.hue,
      });
      next.nextProp += 1;
      // A finite ledger: the oldest prop is composted once the planet is full.
      if (next.props.length > MAX_PROPS) next.props.splice(0, next.props.length - MAX_PROPS);
      satchel[slot] = drawPackets(next, 1)[0]!;
      walker.planted += 1;
      note(next, `A ${KINDS[kind]} took root.`);
      return next;
    },

    async advanceTime(state: Readonly<TinyPlanetState>) {
      if (state.phase !== 'live') return undefined;
      const target = Math.floor(((now() - state.startedAt) * HZ) / 1000);
      if (target <= state.tick) return undefined;
      const next = structuredClone(state) as TinyPlanetState;
      next.tick = target;
      next.sun = ((next.tick / (HZ * DAY_SECONDS)) * Math.PI * 2) % (Math.PI * 2);
      return next;
    },

    async snapshot(state: Readonly<TinyPlanetState>) {
      return view(state);
    },

    async snapshotForPlayer(state: Readonly<TinyPlanetState>, actor: ActionContext) {
      const me = actor.grantedScopes.has('game.action.submit') ? walkerOf(state, actor.actorId) : -1;
      const satchel = me >= 0 ? state.satchels[actor.actorId] : undefined;
      const player: TinyPlanetPlayerSnapshot = {
        ...view(state),
        me,
        satchel: satchel ? [...satchel] : null,
      };
      return player;
    },

    async restore(saved: unknown) {
      const candidate = saved as TinyPlanetState | null;
      if (
        !candidate ||
        typeof candidate !== 'object' ||
        !Array.isArray(candidate.walkers) ||
        !Array.isArray(candidate.props) ||
        !candidate.satchels ||
        typeof candidate.satchels !== 'object' ||
        !Number.isInteger(candidate.random)
      ) {
        fail('A private Tiny Planet checkpoint is required.');
      }
      return structuredClone(candidate) as TinyPlanetState;
    },

    async shutdown() {
      // No timers or sockets are held; the session clock owns the day cycle.
    },
  };
}

export const tinyPlanetRuntime = createTinyPlanetRuntime();
