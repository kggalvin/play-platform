import { type GameRuntime, RuntimeActionError, RUNTIME_ERROR_CODES as E } from '@play-platform/contracts';
import * as original from './cinema.mjs';

export const COLD_READ_MODULE_ID = 'org.little-games.cold-read-runtime';
interface Script { title: string; set: string; credit: string; source?: string; roles: string[]; section: string }
export interface Reading {
  title: string; index: number; script: number; count: number; finished: boolean;
  actor?: string; text?: string; direction?: string; sound?: string;
  roles: Array<{ id: string; name: string }>; choices?: string[] | null;
  credit: string; source?: string; set: string; note: string; window?: string | null;
}
export interface ColdReadState {
  players: Array<{ id: string; gone?: boolean }>;
  round: number; phase: string; current?: string; paused: boolean;
  take?: { index: number; finished: boolean; script: number; [key: string]: unknown };
}
export interface ColdReadView {
  players: ColdReadState['players']; phase: string; current?: string;
  scripts: Array<{ title: string; section: string; index: number }>;
  reading: Reading | null;
}
const cinema = original as unknown as {
  scripts: Script[]; programmeOrder: number[];
  begin(state: ColdReadState, now: number): void;
  command(state: ColdReadState, actor: { id: string }, payload: Record<string, unknown>, now: number): void;
  view(state: ColdReadState): Reading;
};
function invalid(message: string): never { throw new RuntimeActionError(E.invalidPayload, message, false); }
export const coldReadRuntime: GameRuntime<ColdReadState> = {
  async create() { return { players: [], round: 0, phase: 'lobby', paused: false }; },
  async validateAction(action, actor, state) {
    if (!actor.grantedScopes.has('game.action.submit')) throw new RuntimeActionError(E.missingScope, 'Player access required.', false);
    const seated = state.players.some(player => player.id === actor.actorId);
    if (action.type === 'ready') { if (!seated && (state.players.length >= 8 || state.phase === 'rolling')) invalid('Join the cast between takes; maximum eight.'); return; }
    if (action.type === 'leave') { if (!seated) invalid('Not in the cast.'); return; }
    if (!['start', 'direct', 'line'].includes(action.type)) throw new RuntimeActionError(E.unknownActionType, 'Unknown reading action.', false);
    if (!seated) invalid('Join the cast first.');
    if (action.type === 'start') {
      if (!actor.grantedScopes.has('session.game.switch')) throw new RuntimeActionError(E.missingScope, 'Only the platform host directs.', false);
      if (state.take) invalid('The reading has already started.');
      return;
    }
    if (!action.payload || typeof action.payload !== 'object' || Array.isArray(action.payload)) invalid('Invalid reading command.');
    const payload = action.payload as Record<string, unknown>;
    if (!state.take || payload.turn !== state.current) invalid('This cue has changed.');
    if (action.type === 'direct') {
      if (!actor.grantedScopes.has('session.game.switch')) throw new RuntimeActionError(E.missingScope, 'Only the platform host directs.', false);
      if (!['select', 'rotate', 'next', 'back', 'reset', 'shot', 'bulletin'].includes(String(payload.action))) invalid('Unknown director command.');
    }
    try { cinema.command(structuredClone(state), { id: actor.actorId }, { ...payload, op: action.type === 'direct' ? 'cut' : 'submit' }, Date.now()); }
    catch (error) { invalid(error instanceof Error ? error.message : 'Invalid reading command'); }
  },
  async applyAction(action, actor, state) {
    const next: ColdReadState = structuredClone(state);
    if (action.type === 'ready') {
      if (!next.players.some(player => player.id === actor.actorId)) next.players.push({ id: actor.actorId });
    } else if (action.type === 'leave') {
      next.players = next.players.filter(player => player.id !== actor.actorId);
      next.phase = 'lobby'; delete next.take; delete next.current;
    } else if (action.type === 'start') cinema.begin(next, Date.now());
    else cinema.command(next, { id: actor.actorId }, { ...(action.payload as object), op: action.type === 'direct' ? 'cut' : 'submit' }, Date.now());
    return next;
  },
  async snapshot(state): Promise<ColdReadView> {
    return { players: structuredClone(state.players), phase: state.phase, current: state.current,
      scripts: cinema.programmeOrder.map(index => ({ title: cinema.scripts[index]!.title, section: cinema.scripts[index]!.section, index })),
      reading: state.take && state.players.length ? cinema.view(state as ColdReadState) : null };
  },
  async restore(saved) {
    const state = saved as ColdReadState;
    if (!state || !Array.isArray(state.players) || typeof state.round !== 'number') invalid('Invalid reading checkpoint.');
    return structuredClone(state);
  },
  async shutdown() {},
};