import { type GameRuntime, RuntimeActionError, RUNTIME_ERROR_CODES as E } from '@play-platform/contracts';
import { valid } from './strings.mjs';
export type Hand = [number, number][];
export interface HandState { players: Record<string, { hands: [Hand | null, Hand | null]; costume: number; lastInput: number }>; voice: string; pluck: { finger: number; seq: number } }
export function createHandRuntime(capacity: number, now: () => number = Date.now): GameRuntime<HandState> {
  function invalid(message: string): never { throw new RuntimeActionError(E.invalidPayload, message, false); }
  return {
    async create() { return { players: {}, voice: 'glass', pluck: { finger: 0, seq: 0 } }; },
    async validateAction(action, actor, state) {
      if (!actor.grantedScopes.has('game.action.submit')) throw new RuntimeActionError(E.missingScope, 'Player access required.', false);
      if (!['ready', 'leave', 'hands', 'costume', 'voice', 'pluck'].includes(action.type)) throw new RuntimeActionError(E.unknownActionType, 'Unknown hand action.', false);
      if (action.type === 'ready') { if (!Object.hasOwn(state.players, actor.actorId) && Object.keys(state.players).length >= capacity) invalid('Room full.'); return; }
      if (!Object.hasOwn(state.players, actor.actorId)) invalid('Join the stage first.');
      if (action.type === 'leave') return;
      if (!action.payload || typeof action.payload !== 'object' || Array.isArray(action.payload)) invalid('Invalid input.');
      const payload = action.payload as { hands?: unknown; costume?: number; voice?: string; finger?: number };
      if (action.type === 'hands') {
        if (!Array.isArray(payload.hands) || payload.hands.length !== 2 || !payload.hands.every(hand => hand === null || valid(hand))) invalid('Supply up to two normalized five-finger hands.');
        if (now() - state.players[actor.actorId]!.lastInput < 90) invalid('Input arrived too quickly.');
      }
      if (action.type === 'costume' && (!Number.isInteger(payload.costume) || payload.costume! < 0 || payload.costume! > 13)) invalid('Invalid puppet costume.');
      if (action.type === 'voice' && !['glass', 'reed', 'wire'].includes(payload.voice ?? '')) invalid('Invalid instrument.');
      if (action.type === 'pluck' && (!Number.isInteger(payload.finger) || payload.finger! < 0 || payload.finger! > 4)) invalid('Invalid string.');
    },
    async applyAction(action, actor, state) {
      const next: HandState = structuredClone(state);
      const payload = action.payload as { hands: [Hand | null, Hand | null]; costume: number; voice: string; finger: number };
      if (action.type === 'ready' && !Object.hasOwn(next.players, actor.actorId)) next.players = { ...next.players, [actor.actorId]: {
        hands: [[[.2,.5],[.35,.4],[.5,.35],[.65,.4],[.8,.5]], null], costume: 0, lastInput: -1000,
      } };
      else if (action.type === 'leave') delete next.players[actor.actorId];
      else if (action.type === 'hands') { next.players[actor.actorId]!.hands = structuredClone(payload.hands); next.players[actor.actorId]!.lastInput = now(); }
      else if (action.type === 'costume') next.players[actor.actorId]!.costume = payload.costume;
      else if (action.type === 'voice') next.voice = payload.voice;
      else if (action.type === 'pluck') next.pluck = { finger: payload.finger, seq: next.pluck.seq + 1 };
      return next;
    },
    async snapshot(state) { return structuredClone(state); },
    async restore(saved) {
      const state = saved as HandState;
      if (!state || !state.players || typeof state.players !== 'object' || Array.isArray(state.players)
        || Object.keys(state.players).length > capacity || !['glass', 'reed', 'wire'].includes(state.voice)
        || !state.pluck || !Number.isSafeInteger(state.pluck.seq) || state.pluck.seq < 0
        || !Number.isInteger(state.pluck.finger) || state.pluck.finger < 0 || state.pluck.finger > 4) invalid('Invalid hand checkpoint.');
      for (const player of Object.values(state.players)) {
        if (!player || !Array.isArray(player.hands) || player.hands.length !== 2
          || !player.hands.every(hand => hand === null || valid(hand)) || !Number.isFinite(player.lastInput)
          || !Number.isInteger(player.costume) || player.costume < 0 || player.costume > 13) invalid('Invalid player checkpoint.');
      }
      return structuredClone(state);
    },
    async shutdown() {},
  };
}