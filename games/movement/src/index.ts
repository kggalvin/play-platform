/**
 * Demo game: shared-state movement arena. Server-authoritative; this module
 * is the `server.moduleId` referenced by the movement plugin manifest.
 */
import {
  type ActionContext,
  type GameAction,
  type GameRuntime,
  RuntimeActionError,
  RUNTIME_ERROR_CODES as E,
} from '@play-platform/contracts';

export const MOVEMENT_MODULE_ID = 'org.play.movement-runtime';

export interface MovementState {
  seed: string;
  bounds: { width: number; height: number };
  players: Record<string, { x: number; y: number }>;
}

const MAX_STEP = 4;

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export const movementRuntime: GameRuntime<MovementState> = {
  async create({ seed }) {
    return {
      seed,
      bounds: { width: 10, height: 10 },
      players: {},
    };
  },

  async validateAction(a: GameAction, c: ActionContext, s: Readonly<MovementState>) {
    if (a.type !== 'move') {
      throw new RuntimeActionError(E.unknownActionType, `Unknown action type: ${a.type}`, false);
    }
    if (!c.grantedScopes.has('game.action.submit')) {
      throw new RuntimeActionError(E.missingScope, 'Actor lacks game.action.submit scope.', false);
    }
    const p = a.payload as { dx?: unknown; dy?: unknown };
    if (!isNum(p.dx) || !isNum(p.dy)) {
      throw new RuntimeActionError(E.invalidPayload, 'move payload requires numeric dx and dy.', false);
    }
    if (Math.abs(p.dx) > MAX_STEP || Math.abs(p.dy) > MAX_STEP) {
      throw new RuntimeActionError(E.invalidPayload, `move step exceeds max ${MAX_STEP}.`, false);
    }
  },

  async applyAction(a: GameAction, c: ActionContext, s: Readonly<MovementState>): Promise<MovementState> {
    const p = a.payload as { dx: number; dy: number };
    const cur = s.players[c.actorId] ?? { x: 0, y: 0 };
    const x = Math.min(s.bounds.width, Math.max(0, cur.x + p.dx));
    const y = Math.min(s.bounds.height, Math.max(0, cur.y + p.dy));
    return {
      ...s,
      players: { ...s.players, [c.actorId]: { x, y } },
    };
  },

  async snapshot(s: Readonly<MovementState>) {
    return { bounds: s.bounds, players: s.players, seed: s.seed };
  },

  async restore(s: unknown) {
    const st = s as MovementState;
    if (typeof st !== 'object' || st === null || !('players' in st)) {
      throw new RuntimeActionError(E.invalidPayload, 'Cannot restore movement state.', false);
    }
    return st;
  },

  async shutdown() {
    // Stateless movement game: nothing to release.
  },
};