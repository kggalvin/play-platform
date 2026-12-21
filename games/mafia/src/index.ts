import { type GameRuntime, type ActionContext, RuntimeActionError, RUNTIME_ERROR_CODES as E } from '@play-platform/contracts';
import * as original from './engine.mjs';

export const MAFIA_MODULE_ID = 'org.little-games.mafia-runtime';
interface Person { id: string | null; name: string; alive: boolean; role: string }
interface EngineState {
  game: string; phase: string; turn: number; day: number; winner: string | null; deadline: number;
  people: Person[]; log: string[]; discussion: string[];
}
export interface PrivateTable extends EngineState {
  me: number; role: string; notes: string[]; seen: number[]; canChat: boolean;
  accused: number | null; choices: number[]; chosen: boolean;
}
const engine = original as unknown as {
  deal(ids: string[], seats: number, random?: () => number): EngineState;
  act(game: EngineState, actor: string, action: unknown, random?: () => number): boolean;
  view(game: EngineState, actor: string): PrivateTable | null;
  tick(game: EngineState, now: number, random?: () => number): boolean;
  departed(game: EngineState, ids: string[], random?: () => number): boolean;
};
export interface MafiaState { players: string[]; seats: number; table: EngineState | null }
export interface MafiaView {
  players: string[]; seats: number; table: PrivateTable | null;
  publicTable: null | { phase: string; turn: number; day: number; winner: string | null; deadline: number; people: Person[]; log: string[]; discussion: string[] };
}
function invalid(message: string): never { throw new RuntimeActionError(E.invalidPayload, message, false); }
function publicView(state: Readonly<MafiaState>): MafiaView {
  const table = state.table;
  return { players: [...state.players], seats: state.seats, table: null, publicTable: table ? {
    phase: table.phase, turn: table.turn, day: table.day, winner: table.winner, deadline: table.deadline,
    people: table.people.map(person => ({ id: person.id, name: person.name, alive: person.alive,
      role: table.winner ? person.role : person.alive ? '' : person.role === 'Mafia' ? 'Mafia' : 'Town' })),
    log: [...table.log], discussion: [...table.discussion],
  } : null };
}
export function createMafiaRuntime(random?: () => number, now: () => number = Date.now): GameRuntime<MafiaState> {
  return {
    async create() { return { players: [], seats: 5, table: null }; },
    async validateAction(action, actor, state) {
      if (!actor.grantedScopes.has('game.action.submit')) throw new RuntimeActionError(E.missingScope, 'Player access required.', false);
      if (!['ready', 'leave', 'deal', 'choose', 'accuse', 'chat'].includes(action.type)) throw new RuntimeActionError(E.unknownActionType, 'Unknown Mafia action.', false);
      const seated = state.players.includes(actor.actorId);
      if (action.type === 'ready') {
        if (seated) return;
        if ((state.table && !state.table.winner) || state.players.length >= 5) invalid('Take a seat between games; maximum five human players.');
        return;
      }
      if (action.type === 'leave') { if (!seated) invalid('You do not have a seat.'); return; }
      if (!action.payload || typeof action.payload !== 'object' || Array.isArray(action.payload)) invalid('Invalid Mafia payload.');
      const payload = action.payload as Record<string, unknown>;
      if (action.type === 'deal') {
        if (!actor.grantedScopes.has('session.game.switch')) throw new RuntimeActionError(E.missingScope, 'Only the platform host deals roles.', false);
        if (state.table && !state.table.winner) invalid('Finish this game before dealing again.');
        if (!state.players.length) invalid('At least one player must take a seat.');
        if (!Number.isInteger(payload.seats) || Number(payload.seats) < 5 || Number(payload.seats) > 8) invalid('Choose five to eight seats.');
        return;
      }
      if (!seated || !state.table || state.table.winner) invalid('You are not playing an active game.');
      if (state.table.deadline && now() >= state.table.deadline) invalid('The phase deadline has passed.');
      if (!engine.act(structuredClone(state.table), actor.actorId, { ...payload, type: action.type }, () => 0)) invalid('Action not allowed for this role, phase, target or turn.');
    },
    async applyAction(action, actor, state) {
      const next: MafiaState = structuredClone(state);
      switch (action.type) {
        case 'ready': if (!next.players.includes(actor.actorId)) next.players.push(actor.actorId); break;
        case 'leave':
          next.players = next.players.filter(id => id !== actor.actorId);
          if (next.table) engine.departed(next.table, next.players, random);
          break;
        case 'deal':
          next.seats = (action.payload as { seats: number }).seats;
          next.table = engine.deal(next.players, next.seats, random);
          break;
        default: engine.act(next.table!, actor.actorId, { ...(action.payload as object), type: action.type }, random);
      }
      return next;
    },
    async snapshot(state) { return publicView(state); },
    async snapshotForPlayer(state, actor: ActionContext) {
      const result = publicView(state);
      if (state.table && actor.grantedScopes.has('game.action.submit')) result.table = engine.view(state.table, actor.actorId);
      return result;
    },
    async advanceTime(state) {
      if (!state.table || state.table.winner) return undefined;
      const next: MafiaState = structuredClone(state);
      return engine.tick(next.table!, now(), random) ? next : undefined;
    },
    async restore(saved) {
      const state = saved as MafiaState;
      if (!state || !Array.isArray(state.players) || !Number.isInteger(state.seats) || !('table' in state)
        || (state.table && !(state.table as unknown as { choices: unknown }).choices)) invalid('Private Mafia checkpoint required.');
      return structuredClone(state);
    },
    async shutdown() {},
  };
}
export const mafiaRuntime = createMafiaRuntime();