import { type GameRuntime, RuntimeActionError, RUNTIME_ERROR_CODES as E } from '@play-platform/contracts';
import * as source from './engine.mjs';

export type Programme = 'murder' | 'show' | 'shoulder' | 'radio' | 'jam';
interface Seat { id: string; name: string; token: string | null; seen: number; gone?: boolean; bot?: boolean }
interface Stage { players: Seat[]; host: string; phase: string; current?: string; closed?: boolean; format: string }
export interface StageState { room: Stage | null; members: Record<string, string>; beat?: number }
export interface StageView { players: Array<{ id: string; internalId: string; name: string }>; frame: Record<string, unknown> | null }
const engine = source as unknown as {
  create(code: string, name: string, demo: boolean, now: number, format: string, ink: boolean): { r: Stage; p: Seat };
  add(room: Stage, name: string, now: number): Seat;
  change(room: Stage, seat: Seat, payload: Record<string, unknown>, now: number): void;
  view(room: Stage, seat: Seat, now: number): Record<string, unknown>;
  tick(room: Stage, now: number): boolean;
};
function invalid(message: string): never { throw new RuntimeActionError(E.invalidPayload, message, false); }
const allowed: Record<Programme, string[]> = {
  murder: ['start', 'bot', 'remove', 'reset', 'submit', 'pass', 'cut', 'pause', 'say'],
  show: ['start', 'bot', 'remove', 'reset', 'submit', 'pass', 'cut', 'pause', 'say'],
  shoulder: ['start', 'bot', 'remove', 'reset', 'submit', 'pass', 'cut', 'pause', 'say', 'perch'],
  radio: ['start', 'bot', 'remove', 'reset', 'submit', 'pass', 'cut', 'pause', 'say'],
  jam: ['start', 'bot', 'remove', 'reset', 'submit', 'cut', 'pause', 'say'],
};

export function createStageRuntime(format: Programme, now: () => number = Date.now): GameRuntime<StageState> {
  function seatFor(state: Readonly<StageState>, id: string) {
    return state.room?.players.find(seat => seat.id === state.members[id] && !seat.gone);
  }
  function command(state: StageState, id: string, payload: Record<string, unknown>) {
    const seat = seatFor(state, id);
    if (!state.room || !seat) invalid('Join the cast first.');
    for (const member of state.room.players) if (!member.gone) member.seen = now();
    engine.change(state.room, seat, payload, now());
  }
  function publicView(state: Readonly<StageState>): StageView {
    return { players: Object.entries(state.members).flatMap(([id, internal]) => {
      const seat = state.room?.players.find(player => player.id === internal && !player.gone);
      return seat ? [{ id, internalId: seat.id, name: seat.name }] : [];
    }), frame: null };
  }
  return {
    async create() { return { room: null, members: {} }; },
    async validateAction(action, actor, state) {
      if (!actor.grantedScopes.has('game.action.submit')) throw new RuntimeActionError(E.missingScope, 'Player access required.', false);
      if (action.type === 'ready') {
        if (seatFor(state, actor.actorId)) return;
        if (!state.room) {
          if (!actor.grantedScopes.has('session.game.switch')) invalid('The platform host must open the cast first.');
        } else if (state.room.phase !== 'lobby' || state.room.closed || state.room.players.length >= 8) invalid('Join an open lobby before the round starts.');
        return;
      }
      if (action.type !== 'command') throw new RuntimeActionError(E.unknownActionType, 'Unknown stage action.', false);
      if (!action.payload || typeof action.payload !== 'object' || Array.isArray(action.payload)) invalid('Invalid stage command.');
      const payload = action.payload as Record<string, unknown>;
      if (!allowed[format].includes(String(payload.op))) invalid('Command unavailable in this platform game.');
      if (JSON.stringify(payload).length > 4096) invalid('Command too large.');
      if (['start', 'bot', 'remove', 'reset', 'cut', 'pause'].includes(String(payload.op)) && !actor.grantedScopes.has('session.game.switch')) {
        throw new RuntimeActionError(E.missingScope, 'Only the platform host directs the cast.', false);
      }
      try { command(structuredClone(state), actor.actorId, payload); }
      catch (error) { invalid(error instanceof Error ? error.message : 'Invalid stage action'); }
    },
    async applyAction(action, actor, state) {
      const next: StageState = structuredClone(state);
      if (action.type === 'ready') {
        if (seatFor(next, actor.actorId)) return next;
        const name = `Player ${Object.keys(next.members).length + 1}`;
        let seat: Seat;
        if (!next.room) {
          const created = engine.create('platform', name, false, now(), format, true);
          next.room = created.r; seat = created.p;
        } else seat = engine.add(next.room, name, now());
        seat.token = null;
        next.members = { ...next.members, [actor.actorId]: seat.id };
      } else command(next, actor.actorId, action.payload as Record<string, unknown>);
      return next;
    },
    async snapshot(state) { return publicView(state); },
    async snapshotForPlayer(state, actor) {
      const result = publicView(state);
      const seat = seatFor(state, actor.actorId);
      if (seat && state.room && actor.grantedScopes.has('game.action.submit')) result.frame = engine.view(state.room, seat, now());
      return result;
    },
    async advanceTime(state) {
      if (!state.room || state.room.closed || state.room.phase === 'lobby') return undefined;
      const next: StageState = structuredClone(state);
      for (const seat of next.room!.players) seat.seen = now();
      const changed = engine.tick(next.room!, now());
      const beat = Math.floor(now() / 625);
      if (format === 'jam' && next.beat !== beat) { next.beat = beat; return next; }
      return changed ? next : undefined;
    },
    async restore(saved) {
      const state = saved as StageState;
      if (!state || !state.members || !('room' in state)) invalid('Private stage checkpoint required.');
      return structuredClone(state);
    },
    async shutdown() {},
  };
}