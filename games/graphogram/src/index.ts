import {
  type GameRuntime,
  RuntimeActionError,
  RUNTIME_ERROR_CODES as E,
} from '@play-platform/contracts';

export const GRAPHOGRAM_MODULE_ID = 'org.little-games.graphogram-runtime';

export interface GraphogramState {
  seed: string;
  players: Record<string, { dx: number; dy: number }>;
  links: Array<{ from: string; to: string }>;
}

function invalid(message: string): never {
  throw new RuntimeActionError(E.invalidPayload, message, false);
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export const graphogramRuntime: GameRuntime<GraphogramState> = {
  async create({ seed }) {
    return { seed, players: {}, links: [] };
  },

  async validateAction(action, context, state) {
    if (!context.grantedScopes.has('game.action.submit')) {
      throw new RuntimeActionError(E.missingScope, 'Actor lacks game.action.submit scope.', false);
    }
    if (action.type !== 'move' && action.type !== 'link-voices') {
      throw new RuntimeActionError(E.unknownActionType, `Unknown action type: ${action.type}`, false);
    }
    const payload = action.payload;
    if (!record(payload)) invalid('An object payload is required.');
    if (action.type === 'move') {
      if (!Number.isSafeInteger(payload.dx) || !Number.isSafeInteger(payload.dy)
        || Math.abs(payload.dx as number) > 4 || Math.abs(payload.dy as number) > 4) {
        invalid('move requires integer dx/dy between -4 and 4.');
      }
    } else {
      if (payload.fromId !== undefined && payload.fromId !== context.actorId) invalid('Only your own voice may originate a link.');
      if (typeof payload.toId !== 'string' || payload.toId === context.actorId
        || !Object.hasOwn(state.players, context.actorId) || !Object.hasOwn(state.players, payload.toId)) {
        invalid('Links require two distinct players who have entered the graph.');
      }
    }
  },

  async applyAction(action, context, state) {
    const next: GraphogramState = structuredClone(state);
    if (action.type === 'move') {
      const payload = action.payload as { dx: number; dy: number };
      const current = Object.hasOwn(state.players, context.actorId)
        ? state.players[context.actorId]! : { dx: 0, dy: 0 };
      next.players = { ...next.players, [context.actorId]: {
        dx: Math.max(-10, Math.min(10, current.dx + payload.dx)),
        dy: Math.max(-10, Math.min(10, current.dy + payload.dy)),
      } };
    } else if (action.type === 'link-voices') {
      const fromId = context.actorId;
      const { toId } = action.payload as { toId: string };
      if (!next.links.some(link => (link.from === fromId && link.to === toId)
        || (link.from === toId && link.to === fromId))) {
        next.links.push({ from: fromId, to: toId });
      }
    }
    return next;
  },

  async snapshot(state) {
    return structuredClone(state);
  },

  async restore(snapshot) {
    if (!record(snapshot) || typeof snapshot.seed !== 'string'
      || !record(snapshot.players) || !Array.isArray(snapshot.links)) invalid('Invalid graph snapshot.');
    for (const player of Object.values(snapshot.players)) {
      if (!record(player) || !Number.isSafeInteger(player.dx) || !Number.isSafeInteger(player.dy)
        || Math.abs(player.dx as number) > 10 || Math.abs(player.dy as number) > 10) invalid('Invalid player position.');
    }
    for (const link of snapshot.links) {
      if (!record(link) || typeof link.from !== 'string' || typeof link.to !== 'string'
        || link.from === link.to || !Object.hasOwn(snapshot.players, link.from)
        || !Object.hasOwn(snapshot.players, link.to)) invalid('Invalid voice link.');
    }
    return structuredClone(snapshot) as unknown as GraphogramState;
  },

  async shutdown() {},
};