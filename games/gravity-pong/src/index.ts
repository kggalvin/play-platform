/**
 * Gravity Pong: a server-authoritative arcade rally. Paddles guard the walls
 * that players occupy while drifting gravity wells bend the ball between
 * them. Clients send a paddle position and nothing else; this runtime owns
 * the ball, the wells, every concession and the winner.
 */
import {
  type ActionContext,
  type GameAction,
  type GameRuntime,
  RuntimeActionError,
  RUNTIME_ERROR_CODES as E,
} from '@play-platform/contracts';

export const GRAVITY_PONG_MODULE_ID = 'org.play.gravity-pong-runtime';

export const FIELD = { width: 1000, height: 640 } as const;
export const SIDES = ['left', 'right', 'top', 'bottom'] as const;
export type Side = (typeof SIDES)[number];

/**
 * Simulation rate. The session clock calls advanceTime more often than this,
 * and the runtime catches up to wall time one tick at a time, so collisions
 * stay deterministic regardless of clock jitter.
 */
const HZ = 20;
const SUBSTEPS = 4;
const MAX_SEATS = 4;
const TARGET = 5;
const BALL_RADIUS = 10;
const PADDLE_SPAN = 0.24;
const PADDLE_INSET = 28;
const MIN_SPEED = 320;
const MAX_SPEED = 860;
const MAX_PULL = 1_100;
const WELL_STRENGTH = 9_600_000;
const WELL_FLOOR = 72 * 72;
const SERVE_DELAY_TICKS = HZ;

export interface PongSeat {
  id: string;
  side: Side;
  pos: number;
  score: number;
  lost: number;
}

export interface PongBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface PongWell {
  x: number;
  y: number;
  pull: number;
}

interface WellSpec {
  cx: number;
  cy: number;
  ax: number;
  ay: number;
  rate: number;
  phase: number;
  polarity: number;
}

export interface GravityPongState {
  phase: 'ready' | 'rally' | 'finished';
  round: number;
  tick: number;
  startedAt: number;
  members: string[];
  seats: PongSeat[];
  ball: PongBall | null;
  wells: PongWell[];
  target: number;
  winner: number;
  rally: number;
  best: number;
  serveAt: number;
  conceded: Side | null;
  /** Private checkpoint fields; these never reach a browser. */
  seed: number;
  random: number;
  specs: WellSpec[];
}

export interface GravityPongSnapshot {
  phase: GravityPongState['phase'];
  round: number;
  tick: number;
  field: { width: number; height: number };
  seats: PongSeat[];
  ball: PongBall | null;
  wells: PongWell[];
  target: number;
  winner: number;
  rally: number;
  best: number;
  conceded: Side | null;
  paddle: { span: number; inset: number; radius: number };
}

export interface GravityPongPlayerSnapshot extends GravityPongSnapshot {
  /** Seat index of the requesting actor; -1 for observers and spectators. */
  me: number;
}

function fail(message: string): never {
  throw new RuntimeActionError(E.invalidPayload, message, false);
}

function hash(seed: string): number {
  let value = 2166136261;
  for (const letter of seed) value = Math.imul(value ^ letter.charCodeAt(0), 16777619) >>> 0;
  return value >>> 0;
}

function nextRandom(state: GravityPongState): number {
  state.random = (Math.imul(state.random, 1664525) + 1013904223) >>> 0;
  return state.random / 4294967296;
}

function wellSpecs(seed: number): WellSpec[] {
  let value = seed >>> 0;
  const roll = (): number => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
  return [0, 1].map((index) => ({
    cx: FIELD.width * (index === 0 ? 0.34 : 0.66),
    cy: FIELD.height * (0.34 + 0.32 * roll()),
    ax: 90 + 70 * roll(),
    ay: 70 + 90 * roll(),
    rate: 0.28 + 0.24 * roll(),
    phase: roll() * Math.PI * 2,
    polarity: index === 0 ? 1 : roll() < 0.35 ? -1 : 1,
  }));
}

function wellsAt(specs: readonly WellSpec[], tick: number): PongWell[] {
  const t = tick / HZ;
  return specs.map((spec) => ({
    x: spec.cx + spec.ax * Math.sin(spec.rate * t + spec.phase),
    y: spec.cy + spec.ay * Math.cos(spec.rate * 1.31 * t + spec.phase),
    pull: spec.polarity,
  }));
}

/** Wall geometry for a side: paddle plane, sliding axis and inward normal. */
function geometry(side: Side): { axis: 'x' | 'y'; plane: number; extent: number; inward: 1 | -1 } {
  if (side === 'left') return { axis: 'y', plane: PADDLE_INSET, extent: FIELD.height, inward: 1 };
  if (side === 'right') return { axis: 'y', plane: FIELD.width - PADDLE_INSET, extent: FIELD.height, inward: -1 };
  if (side === 'top') return { axis: 'x', plane: PADDLE_INSET, extent: FIELD.width, inward: 1 };
  return { axis: 'x', plane: FIELD.height - PADDLE_INSET, extent: FIELD.width, inward: -1 };
}

function freeSide(seats: readonly PongSeat[]): Side {
  const taken = new Set(seats.map((seat) => seat.side));
  const open = SIDES.find((side) => !taken.has(side));
  if (!open) fail('All four walls are defended.');
  return open;
}

function serve(state: GravityPongState): PongBall {
  const angle = nextRandom(state) * Math.PI * 2;
  const speed = MIN_SPEED + 60 * nextRandom(state);
  return {
    x: FIELD.width / 2,
    y: FIELD.height / 2,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
  };
}

function seatOf(state: Readonly<GravityPongState>, actorId: string): number {
  return state.seats.findIndex((seat) => seat.id === actorId);
}

function view(state: Readonly<GravityPongState>): GravityPongSnapshot {
  return {
    phase: state.phase,
    round: state.round,
    tick: state.tick,
    field: { width: FIELD.width, height: FIELD.height },
    seats: state.seats.map((seat) => ({ ...seat })),
    ball: state.ball ? { ...state.ball } : null,
    wells: state.wells.map((well) => ({ ...well })),
    target: state.target,
    winner: state.winner,
    rally: state.rally,
    best: state.best,
    conceded: state.conceded,
    paddle: { span: PADDLE_SPAN, inset: PADDLE_INSET, radius: BALL_RADIUS },
  };
}

function concede(state: GravityPongState, seatIndex: number): void {
  const loser = state.seats[seatIndex]!;
  loser.lost += 1;
  for (const [index, seat] of state.seats.entries()) {
    if (index !== seatIndex) seat.score += 1;
  }
  state.conceded = loser.side;
  state.rally = 0;
  state.ball = null;
  state.serveAt = state.tick + SERVE_DELAY_TICKS;
  const leader = Math.max(...state.seats.map((seat) => seat.score));
  const over = leader >= state.target || state.seats.some((seat) => seat.lost >= state.target);
  if (!over) return;
  state.phase = 'finished';
  state.serveAt = 0;
  const winners = state.seats.filter((seat) => seat.score === leader);
  state.winner = leader > 0 && winners.length === 1 ? state.seats.indexOf(winners[0]!) : -1;
}

/** One substep of ball motion: gravity, paddles, walls and concessions. */
function integrate(state: GravityPongState, dt: number): void {
  const ball = state.ball;
  if (!ball) return;
  for (const well of state.wells) {
    const dx = well.x - ball.x;
    const dy = well.y - ball.y;
    const distance2 = Math.max(dx * dx + dy * dy, WELL_FLOOR);
    const distance = Math.sqrt(distance2);
    const magnitude = Math.min(MAX_PULL, WELL_STRENGTH / distance2) * well.pull;
    ball.vx += (dx / distance) * magnitude * dt;
    ball.vy += (dy / distance) * magnitude * dt;
  }
  const speed = Math.hypot(ball.vx, ball.vy) || MIN_SPEED;
  const clamped = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
  ball.vx = (ball.vx / speed) * clamped;
  ball.vy = (ball.vy / speed) * clamped;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  for (const side of SIDES) {
    if (!state.ball) return;
    const seatIndex = state.seats.findIndex((seat) => seat.side === side);
    const { axis, plane, extent, inward } = geometry(side);
    const depth = axis === 'y' ? ball.x : ball.y;
    const velocity = axis === 'y' ? ball.vx : ball.vy;
    const along = axis === 'y' ? ball.y : ball.x;
    const wall = inward === 1 ? 0 : axis === 'y' ? FIELD.width : FIELD.height;
    const leading = depth - BALL_RADIUS * inward;

    if (seatIndex < 0) {
      // Undefended wall: a plain reflection keeps the ball in play.
      const crossed = inward === 1 ? leading <= wall : leading >= wall;
      if (crossed && Math.sign(velocity) === -inward) {
        if (axis === 'y') {
          ball.vx = Math.abs(ball.vx) * inward;
          ball.x = wall + BALL_RADIUS * inward;
        } else {
          ball.vy = Math.abs(ball.vy) * inward;
          ball.y = wall + BALL_RADIUS * inward;
        }
      }
      continue;
    }

    const seat = state.seats[seatIndex]!;
    const half = (PADDLE_SPAN * extent) / 2;
    const center = seat.pos * extent;
    const reached = inward === 1 ? leading <= plane : leading >= plane;
    if (reached && Math.sign(velocity) === -inward && Math.abs(along - center) <= half + BALL_RADIUS) {
      const spin = ((along - center) / half) * 190;
      if (axis === 'y') {
        ball.vx = Math.abs(ball.vx) * inward;
        ball.x = plane + BALL_RADIUS * inward;
        ball.vy += spin;
      } else {
        ball.vy = Math.abs(ball.vy) * inward;
        ball.y = plane + BALL_RADIUS * inward;
        ball.vx += spin;
      }
      state.rally += 1;
      state.best = Math.max(state.best, state.rally);
      state.conceded = null;
      continue;
    }

    const escaped = inward === 1 ? depth + BALL_RADIUS < wall : depth - BALL_RADIUS > wall;
    if (escaped) concede(state, seatIndex);
  }
}

export function createGravityPongRuntime(now: () => number = Date.now): GameRuntime<GravityPongState> {
  return {
    async create({ seed }) {
      const value = hash(seed);
      const specs = wellSpecs(value);
      return {
        phase: 'ready',
        round: 0,
        tick: 0,
        startedAt: 0,
        members: [],
        seats: [],
        ball: null,
        wells: wellsAt(specs, 0),
        target: TARGET,
        winner: -1,
        rally: 0,
        best: 0,
        serveAt: 0,
        conceded: null,
        seed: value,
        random: value,
        specs,
      };
    },

    async validateAction(action: GameAction, actor: ActionContext, state: Readonly<GravityPongState>) {
      if (!actor.grantedScopes.has('game.action.submit')) {
        throw new RuntimeActionError(E.missingScope, 'Player access is required to act.', false);
      }
      const payload = action.payload;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) fail('Expected an action object.');
      const body = payload as Record<string, unknown>;

      if (action.type === 'join') {
        if (state.phase === 'rally') fail('Wait for the current rally to finish.');
        if (seatOf(state, actor.actorId) >= 0) fail('You already defend a wall.');
        if (state.seats.length >= MAX_SEATS) fail('All four walls are defended.');
        return;
      }
      if (action.type === 'leave') {
        if (seatOf(state, actor.actorId) < 0) fail('You do not hold a wall.');
        return;
      }
      if (action.type === 'start') {
        if (!actor.grantedScopes.has('session.game.switch')) {
          throw new RuntimeActionError(E.missingScope, 'Only the host starts a rally.', false);
        }
        if (state.phase === 'rally') fail('A rally is already running.');
        if (state.seats.length < 1) fail('At least one wall must be defended.');
        if (body['round'] !== state.round) fail('This round has already changed.');
        return;
      }
      if (action.type === 'paddle') {
        if (state.phase !== 'rally') fail('No rally is running.');
        if (body['round'] !== state.round) fail('This round has already changed.');
        if (seatOf(state, actor.actorId) < 0) fail('Take a wall before moving a paddle.');
        const pos = body['pos'];
        if (typeof pos !== 'number' || !Number.isFinite(pos) || pos < 0 || pos > 1) {
          fail('Paddle position must be between 0 and 1.');
        }
        if (Object.keys(body).some((key) => key !== 'round' && key !== 'pos')) fail('Unexpected paddle field.');
        return;
      }
      throw new RuntimeActionError(E.unknownActionType, `Unknown Gravity Pong action: ${action.type}`, false);
    },

    async applyAction(action: GameAction, actor: ActionContext, state: Readonly<GravityPongState>) {
      const next = structuredClone(state) as GravityPongState;
      const body = action.payload as Record<string, unknown>;

      if (action.type === 'join') {
        if (!next.members.includes(actor.actorId)) next.members.push(actor.actorId);
        next.seats.push({ id: actor.actorId, side: freeSide(next.seats), pos: 0.5, score: 0, lost: 0 });
        return next;
      }
      if (action.type === 'leave') {
        next.seats = next.seats.filter((seat) => seat.id !== actor.actorId);
        next.members = next.members.filter((id) => id !== actor.actorId);
        if (next.seats.length === 0) {
          next.phase = 'ready';
          next.ball = null;
          next.rally = 0;
          next.winner = -1;
          next.serveAt = 0;
        }
        return next;
      }
      if (action.type === 'start') {
        next.round += 1;
        next.tick = 0;
        next.phase = 'rally';
        next.startedAt = now();
        next.winner = -1;
        next.rally = 0;
        next.best = 0;
        next.serveAt = 0;
        next.conceded = null;
        next.seats = next.seats.map((seat) => ({ ...seat, score: 0, lost: 0, pos: 0.5 }));
        next.wells = wellsAt(next.specs, 0);
        next.ball = serve(next);
        return next;
      }
      const seat = next.seats[seatOf(next, actor.actorId)]!;
      seat.pos = Math.round(Number(body['pos']) * 10000) / 10000;
      return next;
    },

    async advanceTime(state: Readonly<GravityPongState>) {
      if (state.phase !== 'rally') return undefined;
      const target = Math.floor(((now() - state.startedAt) * HZ) / 1000);
      if (target <= state.tick) return undefined;
      const next = structuredClone(state) as GravityPongState;
      const dt = 1 / (HZ * SUBSTEPS);
      while (next.tick < target && next.phase === 'rally') {
        next.tick += 1;
        next.wells = wellsAt(next.specs, next.tick);
        if (!next.ball && next.serveAt > 0 && next.tick >= next.serveAt) {
          next.ball = serve(next);
          next.serveAt = 0;
        }
        for (let step = 0; step < SUBSTEPS && next.ball; step += 1) integrate(next, dt);
      }
      return next;
    },

    async snapshot(state: Readonly<GravityPongState>) {
      return view(state);
    },

    async snapshotForPlayer(state: Readonly<GravityPongState>, actor: ActionContext) {
      const me = actor.grantedScopes.has('game.action.submit') ? seatOf(state, actor.actorId) : -1;
      const player: GravityPongPlayerSnapshot = { ...view(state), me };
      return player;
    },

    async restore(saved: unknown) {
      const candidate = saved as GravityPongState | null;
      if (
        !candidate ||
        typeof candidate !== 'object' ||
        !Array.isArray(candidate.seats) ||
        !Array.isArray(candidate.members) ||
        !Array.isArray(candidate.specs) ||
        !Number.isInteger(candidate.random)
      ) {
        fail('A private Gravity Pong checkpoint is required.');
      }
      return structuredClone(candidate) as GravityPongState;
    },

    async shutdown() {
      // No timers or sockets are held; the session clock owns the tick.
    },
  };
}

export const gravityPongRuntime = createGravityPongRuntime();
