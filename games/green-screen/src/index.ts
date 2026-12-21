import { type GameRuntime, RuntimeActionError, RUNTIME_ERROR_CODES as E } from '@play-platform/contracts';
import { cast, change, frameValid } from './green-stage.mjs';

export interface GreenState {
  place: string;
  people: Array<{ id: string; x: number; bottom: number; width: number; items: string[] }>;
  spot?: string;
}
const commands = new Set(['place', 'wear', 'clear', 'size', 'move', 'pass', 'line', 'swap', 'spot']);
function invalid(message: string): never { throw new RuntimeActionError(E.invalidPayload, message, false); }
export const runtime: GameRuntime<GreenState> = {
  async create() { return cast([]) as GreenState; },
  async validateAction(action, actor, state) {
    if (!actor.grantedScopes.has('game.action.submit')) throw new RuntimeActionError(E.missingScope, 'Player access required.', false);
    const seated = state.people.some(person => person.id === actor.actorId);
    if (action.type === 'ready') {
      if (!seated && state.people.length >= 5) invalid('The stage has five players.');
      return;
    }
    if (!seated) invalid('Join the stage first.');
    if (action.type === 'leave') return;
    if (!commands.has(action.type)) throw new RuntimeActionError(E.unknownActionType, 'Unknown stage action.', false);
    if (!action.payload || typeof action.payload !== 'object' || Array.isArray(action.payload)) invalid('Invalid stage payload.');
    if (!change(structuredClone(state), actor.actorId, { ...action.payload, type: action.type })) invalid('Invalid stage change.');
  },
  async applyAction(action, actor, state) {
    const next = structuredClone(state) as GreenState;
    if (action.type === 'ready') {
      if (!next.people.some(person => person.id === actor.actorId)) return cast([...next.people.map(person => person.id), actor.actorId], next) as GreenState;
    } else if (action.type === 'leave') return cast(next.people.filter(person => person.id !== actor.actorId).map(person => person.id), next) as GreenState;
    else change(next, actor.actorId, { ...(action.payload as object), type: action.type });
    return next;
  },
  async snapshot(state) { return structuredClone(state); },
  async restore(value) {
    const state = value as GreenState;
    if (!state || !Array.isArray(state.people) || state.people.length > 5
      || new Set(state.people.map(person => person.id)).size !== state.people.length
      || !frameValid(state, state.people.map(person => person.id))) invalid('Invalid stage checkpoint.');
    return structuredClone(state);
  },
  async shutdown() {},
};