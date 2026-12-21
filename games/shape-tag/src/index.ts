import { type GameRuntime, type ActionContext, RuntimeActionError, RUNTIME_ERROR_CODES as E } from '@play-platform/contracts';
import * as original from './engine.mjs';
import { unpack, overlap, shutter, lead, period } from './snap.mjs';
import { masks } from './targets.mjs';

interface Seat { id: string; token: string | null; name: string; score: number; bot?: boolean }
interface Room {
  players: Seat[]; host: string; current: string; phase: string; since: number; paused: number | false; closed?: boolean;
  take: { cards: number[]; hands?: boolean; mode: string; limit: number; leaders: string[]; outline?: string; outlineBar?: number };
}
export interface ShapeState { room: Room | null; members: Record<string, string> }
const engine = original as unknown as {
  create(code: string, name: string, demo: boolean, now: number): { r: Room; p: Seat };
  add(room: Room, name: string, now: number): Seat;
  change(room: Room, seat: Seat, body: Record<string, unknown>, now: number): void;
  tick(room: Room, now: number): boolean;
  view(room: Room, seat: Seat, now: number): Record<string, unknown>;
};
const decodeTarget = (encoded: string) => {
  const bytes = Buffer.from(encoded, 'base64');
  return Uint8Array.from({ length: 4096 }, (_, index) => (bytes[index >> 3]! >> (index % 8)) & 1);
};
function invalid(message: string): never { throw new RuntimeActionError(E.invalidPayload, message, false); }
export function createShapeRuntime(now: () => number = Date.now): GameRuntime<ShapeState> {
  const seatFor = (state: Readonly<ShapeState>, actor: string) => state.room?.players.find(seat => seat.id === state.members[actor]);
  function command(state: ShapeState, actor: ActionContext, body: Record<string, unknown>) {
    const room = state.room;
    const seat = seatFor(state, actor.actorId);
    if (!room || !seat || room.closed) invalid('Join an open stage first.');
    const request = { ...body };
    if (!['cut', 'reset', 'pause', 'submit', 'say'].includes(String(body.op))) invalid('Unsupported platform command.');
    if (['cut', 'reset', 'pause'].includes(String(body.op)) && !actor.grantedScopes.has('session.game.switch')) throw new RuntimeActionError(E.missingScope, 'Only the host controls the round.', false);
    if ('bot' in body || 'score' in body) invalid('Scores and actor identity are server-owned.');
    if (body.op === 'submit') {
      const bar = body.bar;
      if (!Number.isInteger(bar) || (bar as number) < 0 || (bar as number) >= room.take.limit) invalid('Invalid bar.');
      const index = bar as number;
      const tag = room.take.mode === 'tag';
      const setter = tag && room.take.leaders[index % room.take.leaders.length] === seat.id;
      const sample = unpack(setter ? body.outline : body.silhouette);
      if (!sample) invalid('A bounded 64 by 64 silhouette is required.');
      if (!setter) {
        const target = tag ? room.take.outline && unpack(room.take.outline)
          : decodeTarget((room.take.hands ? masks.hands : room.take.mode === 'rush' ? masks.rush : masks.body)[room.take.cards[index]!]!);
        if (!target || (tag && room.take.outlineBar !== index)) invalid('No pose captured.');
        request.score = overlap(sample, target);
      }
    }
    engine.change(room, seat, request, now());
  }
  return {
    async create() { return { room: null, members: {} }; },
    async validateAction(action, actor, state) {
      if (!actor.grantedScopes.has('game.action.submit')) throw new RuntimeActionError(E.missingScope, 'Player access required.', false);
      if (action.type === 'ready') {
        if (seatFor(state, actor.actorId)) return;
        if (!state.room && !actor.grantedScopes.has('session.game.switch')) invalid('The host opens the stage first.');
        if (state.room && (state.room.phase !== 'lineup' || state.room.players.length >= 8)) invalid('Join during warm-up; maximum eight players.');
        return;
      }
      if (action.type !== 'command' || !action.payload || typeof action.payload !== 'object' || Array.isArray(action.payload)) invalid('Invalid shape action.');
      if (JSON.stringify(action.payload).length > 2200) invalid('Shape input too large.');
      try { command(structuredClone(state), actor, action.payload as Record<string, unknown>); }
      catch (error) { if (error instanceof RuntimeActionError) throw error; invalid(error instanceof Error ? error.message : 'Invalid shape action.'); }
    },
    async applyAction(action, actor, state) {
      const next: ShapeState = structuredClone(state);
      if (action.type === 'ready') {
        if (seatFor(next, actor.actorId)) return next;
        let seat: Seat;
        if (!next.room) { const created = engine.create('platform', 'Player 1', false, now()); next.room = created.r; seat = created.p; }
        else seat = engine.add(next.room, `Player ${next.room.players.length + 1}`, now());
        seat.token = null; next.members = { ...next.members, [actor.actorId]: seat.id };
      } else command(next, actor, action.payload as Record<string, unknown>);
      return next;
    },
    async snapshot(state) { return { players: Object.keys(state.members), frame: null }; },
    async snapshotForPlayer(state, actor) {
      const seat = seatFor(state, actor.actorId);
      return { players: Object.entries(state.members).map(([id, internalId]) => ({ id, internalId })),
        frame: state.room && seat ? engine.view(state.room, seat, now()) : null };
    },
    async advanceTime(state) {
      if (!state.room || state.room.paused || state.room.phase !== 'posing') return undefined;
      const next: ShapeState = structuredClone(state);
      return engine.tick(next.room!, now()) ? next : undefined;
    },
    async restore(saved) {
      const state = saved as ShapeState;
      if (!state || !state.members || !('room' in state)) invalid('Private shape checkpoint required.');
      return structuredClone(state);
    },
    async shutdown() {},
  };
}
export const runtime = createShapeRuntime();
export { shutter, lead, period };