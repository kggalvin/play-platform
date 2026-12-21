/**
 * Quantum Maze: two entangled chambers. Each chamber's barriers are unlocked
 * by the switches in the other chamber, and no runner can see where their own
 * barrier openings are. Partners can see each other's openings, so the maze is
 * solved by describing what the other person cannot see.
 *
 * The server owns the layout, every step, every latch and the deadline. A
 * browser never learns its own gate rows except through a metered pulse.
 */
import {
  type ActionContext,
  type GameAction,
  type GameRuntime,
  RuntimeActionError,
  RUNTIME_ERROR_CODES as E,
} from '@play-platform/contracts';

export const QUANTUM_MAZE_MODULE_ID = 'org.play.quantum-maze-runtime';

/** Square chamber lattice; barriers divide it into three bands plus the exit column. */
export const GRID = 7;
export const BARRIER_X = [2, 4, 6] as const;
export const EXIT = { x: GRID - 1, y: 3 } as const;
export const START = { x: 0, y: 3 } as const;

const HZ = 5;
const LIMIT_TICKS = 180 * HZ;
const PULSES = 3;
const PULSE_TICKS = 3 * HZ;
const MAX_SEATS = 8;
const MAX_LOG = 12;

export interface MazeCell {
  x: number;
  y: number;
}

export interface MazeChamber {
  members: string[];
  runner: MazeCell;
  /** Row of the opening in each barrier. Hidden from this chamber's own runners. */
  gates: number[];
  switches: MazeCell[];
  pressed: boolean[];
  open: boolean[];
  solved: boolean;
  pulses: number;
  revealUntil: number;
}

export interface QuantumMazeState {
  phase: 'ready' | 'running' | 'solved' | 'failed';
  round: number;
  tick: number;
  startedAt: number;
  limit: number;
  wiring: 'cross' | 'self';
  seats: Array<{ id: string; chamber: number }>;
  chambers: [MazeChamber, MazeChamber];
  log: string[];
  /** Private checkpoint fields; these never reach a browser. */
  seed: number;
  random: number;
}

export interface ChamberProgress {
  staffed: boolean;
  seats: number;
  solved: boolean;
  open: boolean[];
  pressed: boolean[];
  pulses: number;
}

export interface QuantumMazeSnapshot {
  phase: QuantumMazeState['phase'];
  round: number;
  tick: number;
  remaining: number;
  grid: number;
  barriers: number[];
  exit: MazeCell;
  wiring: QuantumMazeState['wiring'];
  chambers: ChamberProgress[];
  log: string[];
}

export interface MazePrivateView {
  runner: MazeCell;
  switches: MazeCell[];
  /** Populated only while a pulse is active. */
  gates: number[] | null;
  open: boolean[];
  pressed: boolean[];
  solved: boolean;
  pulses: number;
}

export interface MazePartnerView {
  staffed: boolean;
  runner: MazeCell;
  /** The partner's openings: the fact only you can report. */
  gates: number[];
  solved: boolean;
}

export interface QuantumMazePlayerSnapshot extends QuantumMazeSnapshot {
  me: number;
  chamber: number;
  mine: MazePrivateView | null;
  partner: MazePartnerView | null;
}

function fail(message: string): never {
  throw new RuntimeActionError(E.invalidPayload, message, false);
}

function hash(seed: string): number {
  let value = 2166136261;
  for (const letter of seed) value = Math.imul(value ^ letter.charCodeAt(0), 16777619) >>> 0;
  return value >>> 0;
}

function roller(start: number): () => number {
  let value = start >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

/**
 * Lay out one chamber. Switch i always sits in band i (columns 2i and 2i+1) so
 * the pair can always reach the next switch once the previous barrier opens.
 */
function layout(roll: () => number): Pick<MazeChamber, 'gates' | 'switches'> {
  const gates = BARRIER_X.map(() => Math.floor(roll() * GRID));
  const switches = BARRIER_X.map((_, band) => ({
    x: 2 * band + (roll() < 0.5 ? 0 : 1),
    y: Math.floor(roll() * GRID),
  }));
  return { gates, switches };
}

function emptyChamber(): MazeChamber {
  return {
    members: [],
    runner: { ...START },
    gates: BARRIER_X.map(() => -1),
    switches: [],
    pressed: BARRIER_X.map(() => false),
    open: BARRIER_X.map(() => false),
    solved: false,
    pulses: PULSES,
    revealUntil: 0,
  };
}

function seatOf(state: Readonly<QuantumMazeState>, actorId: string): number {
  return state.seats.findIndex((seat) => seat.id === actorId);
}

function note(state: QuantumMazeState, line: string): void {
  state.log.push(line);
  if (state.log.length > MAX_LOG) state.log.splice(0, state.log.length - MAX_LOG);
}

function progress(chamber: MazeChamber): ChamberProgress {
  return {
    staffed: chamber.members.length > 0,
    seats: chamber.members.length,
    solved: chamber.solved,
    open: [...chamber.open],
    pressed: [...chamber.pressed],
    pulses: chamber.pulses,
  };
}

function view(state: Readonly<QuantumMazeState>): QuantumMazeSnapshot {
  return {
    phase: state.phase,
    round: state.round,
    tick: state.tick,
    remaining: Math.max(0, Math.ceil((state.limit - state.tick) / HZ)),
    grid: GRID,
    barriers: [...BARRIER_X],
    exit: { ...EXIT },
    wiring: state.wiring,
    chambers: state.chambers.map(progress),
    log: [...state.log],
  };
}

/** Which barrier sits between two horizontally adjacent columns, if any. */
function barrierBetween(from: number, to: number): number {
  const edge = Math.max(from, to);
  return from === to ? -1 : BARRIER_X.indexOf(edge as (typeof BARRIER_X)[number]);
}

export function passable(chamber: Readonly<MazeChamber>, from: MazeCell, to: MazeCell): boolean {
  if (to.x < 0 || to.y < 0 || to.x >= GRID || to.y >= GRID) return false;
  const barrier = barrierBetween(from.x, to.x);
  if (barrier < 0) return true;
  return chamber.open[barrier] === true && chamber.gates[barrier] === to.y;
}

export function createQuantumMazeRuntime(now: () => number = Date.now): GameRuntime<QuantumMazeState> {
  return {
    async create({ seed }) {
      const value = hash(seed);
      return {
        phase: 'ready',
        round: 0,
        tick: 0,
        startedAt: 0,
        limit: LIMIT_TICKS,
        wiring: 'cross',
        seats: [],
        chambers: [emptyChamber(), emptyChamber()],
        log: [],
        seed: value,
        random: value,
      };
    },

    async validateAction(action: GameAction, actor: ActionContext, state: Readonly<QuantumMazeState>) {
      if (!actor.grantedScopes.has('game.action.submit')) {
        throw new RuntimeActionError(E.missingScope, 'Player access is required to act.', false);
      }
      const payload = action.payload;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) fail('Expected an action object.');
      const body = payload as Record<string, unknown>;
      const seat = seatOf(state, actor.actorId);

      if (action.type === 'join') {
        if (seat >= 0) fail('You already stand in a chamber.');
        if (state.seats.length >= MAX_SEATS) fail('Both chambers are full.');
        return;
      }
      if (action.type === 'leave') {
        if (seat < 0) fail('You are not in a chamber.');
        return;
      }
      if (action.type === 'start') {
        if (!actor.grantedScopes.has('session.game.switch')) {
          throw new RuntimeActionError(E.missingScope, 'Only the host opens a new maze.', false);
        }
        if (state.seats.length < 1) fail('At least one chamber must be staffed.');
        if (body['round'] !== state.round) fail('This maze has already changed.');
        return;
      }
      if (action.type === 'step') {
        if (state.phase !== 'running') fail('No maze is running.');
        if (body['round'] !== state.round) fail('This maze has already changed.');
        if (seat < 0) fail('Enter a chamber before moving.');
        const dx = body['dx'];
        const dy = body['dy'];
        if (!Number.isInteger(dx) || !Number.isInteger(dy)) fail('A step needs integer dx and dy.');
        if (Math.abs(dx as number) + Math.abs(dy as number) !== 1) fail('Step one cell at a time.');
        if (Object.keys(body).some((key) => !['round', 'dx', 'dy'].includes(key))) fail('Unexpected step field.');
        if (state.chambers[state.seats[seat]!.chamber]!.solved) fail('Your chamber already reached its exit.');
        return;
      }
      if (action.type === 'pulse') {
        if (state.phase !== 'running') fail('No maze is running.');
        if (body['round'] !== state.round) fail('This maze has already changed.');
        if (seat < 0) fail('Enter a chamber before pulsing.');
        if (state.chambers[state.seats[seat]!.chamber]!.pulses < 1) fail('No pulses remain in this chamber.');
        return;
      }
      throw new RuntimeActionError(E.unknownActionType, `Unknown Quantum Maze action: ${action.type}`, false);
    },

    async applyAction(action: GameAction, actor: ActionContext, state: Readonly<QuantumMazeState>) {
      const next = structuredClone(state) as QuantumMazeState;
      const body = action.payload as Record<string, unknown>;

      if (action.type === 'join') {
        const a = next.chambers[0]!.members.length;
        const b = next.chambers[1]!.members.length;
        const chamber = a <= b ? 0 : 1;
        next.seats.push({ id: actor.actorId, chamber });
        next.chambers[chamber]!.members.push(actor.actorId);
        return next;
      }
      if (action.type === 'leave') {
        const seat = next.seats[seatOf(next, actor.actorId)]!;
        next.chambers[seat.chamber]!.members = next.chambers[seat.chamber]!.members.filter((id) => id !== actor.actorId);
        next.seats = next.seats.filter((item) => item.id !== actor.actorId);
        if (next.seats.length === 0) {
          next.phase = 'ready';
          next.chambers = [emptyChamber(), emptyChamber()];
          next.log = [];
        }
        return next;
      }
      if (action.type === 'start') {
        const roll = roller(next.random ^ ((next.round + 1) * 0x9e3779b1));
        next.random = Math.floor(roll() * 4294967296) >>> 0;
        next.round += 1;
        next.tick = 0;
        next.startedAt = now();
        next.phase = 'running';
        next.log = [];
        const staffed = next.chambers.filter((chamber) => chamber.members.length > 0).length;
        next.wiring = staffed > 1 ? 'cross' : 'self';
        next.chambers = next.chambers.map((chamber) => ({
          ...emptyChamber(),
          members: [...chamber.members],
          ...layout(roll),
        })) as [MazeChamber, MazeChamber];
        note(next, next.wiring === 'cross' 
          ? 'Chambers entangled: your switches open your partner\'s barriers.'
          : 'Solo rehearsal: your switches open your own barriers.');
        return next;
      }

      const seat = next.seats[seatOf(next, actor.actorId)]!;
      const mine = next.chambers[seat.chamber]!;

      if (action.type === 'pulse') {
        mine.pulses -= 1;
        mine.revealUntil = next.tick + PULSE_TICKS;
        note(next, `Chamber ${seat.chamber === 0 ? 'A' : 'B'} spent a pulse (${mine.pulses} left).`);
        return next;
      }

      const target = { x: mine.runner.x + Number(body['dx']), y: mine.runner.y + Number(body['dy']) };
      if (!passable(mine, mine.runner, target)) {
        note(next, `Chamber ${seat.chamber === 0 ? 'A' : 'B'} hit a sealed barrier.`);
        return next;
      }
      mine.runner = target;

      const pressedIndex = mine.switches.findIndex((cell) => cell.x === target.x && cell.y === target.y);
      if (pressedIndex >= 0 && !mine.pressed[pressedIndex]) {
        mine.pressed[pressedIndex] = true;
        const wired = next.wiring === 'cross' ? next.chambers[seat.chamber === 0 ? 1 : 0]! : mine;
        wired.open[pressedIndex] = true;
        note(next, `Chamber ${seat.chamber === 0 ? 'A' : 'B'} latched switch ${pressedIndex + 1}.`);
      }

      if (target.x === EXIT.x && target.y === EXIT.y) {
        mine.solved = true;
        note(next, `Chamber ${seat.chamber === 0 ? 'A' : 'B'} reached the exit.`);
      }
      const staffed = next.chambers.filter((chamber) => chamber.members.length > 0);
      if (staffed.length > 0 && staffed.every((chamber) => chamber.solved)) {
        next.phase = 'solved';
        note(next, 'Every staffed chamber is clear.');
      }
      return next;
    },

    async advanceTime(state: Readonly<QuantumMazeState>) {
      if (state.phase !== 'running') return undefined;
      const target = Math.min(state.limit, Math.floor(((now() - state.startedAt) * HZ) / 1000));
      if (target <= state.tick) return undefined;
      const next = structuredClone(state) as QuantumMazeState;
      next.tick = target;
      if (next.tick >= next.limit) {
        next.phase = 'failed';
        note(next, 'The chambers re-sealed before both runners were clear.');
      }
      return next;
    },

    async snapshot(state: Readonly<QuantumMazeState>) {
      return view(state);
    },

    async snapshotForPlayer(state: Readonly<QuantumMazeState>, actor: ActionContext) {
      const base = view(state);
      const seat = actor.grantedScopes.has('game.action.submit') ? seatOf(state, actor.actorId) : -1;
      if (seat < 0) {
        const observer: QuantumMazePlayerSnapshot = { ...base, me: -1, chamber: -1, mine: null, partner: null };
        return observer;
      }
      const index = state.seats[seat]!.chamber;
      const mine = state.chambers[index]!;
      const other = state.chambers[index === 0 ? 1 : 0]!;
      const revealed = state.phase === 'running' && state.tick < mine.revealUntil;
      const player: QuantumMazePlayerSnapshot = {
        ...base,
        me: seat,
        chamber: index,
        mine: {
          runner: { ...mine.runner },
          switches: mine.switches.map((cell) => ({ ...cell })),
          gates: revealed ? [...mine.gates] : null,
          open: [...mine.open],
          pressed: [...mine.pressed],
          solved: mine.solved,
          pulses: mine.pulses,
        },
        partner: {
          staffed: other.members.length > 0,
          runner: { ...other.runner },
          gates: [...other.gates],
          solved: other.solved,
        },
      };
      return player;
    },

    async restore(saved: unknown) {
      const candidate = saved as QuantumMazeState | null;
      if (
        !candidate ||
        typeof candidate !== 'object' ||
        !Array.isArray(candidate.seats) ||
        !Array.isArray(candidate.chambers) ||
        candidate.chambers.length !== 2 ||
        !Number.isInteger(candidate.random)
      ) {
        fail('A private Quantum Maze checkpoint is required.');
      }
      return structuredClone(candidate) as QuantumMazeState;
    },

    async shutdown() {
      // No timers or sockets are held; the session clock owns the countdown.
    },
  };
}

export const quantumMazeRuntime = createQuantumMazeRuntime();
