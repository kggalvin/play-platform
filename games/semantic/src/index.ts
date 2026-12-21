import { type GameRuntime, RuntimeActionError, RUNTIME_ERROR_CODES as E } from '@play-platform/contracts';
import * as original from './scene.mjs';
export const SEMANTIC_MODULE_ID = 'org.little-games.semantic-runtime';
export interface Cue { tone: string; intent: string; story: string }
export interface Score { seq: number; mode: string; cue: Cue; next: Cue; last: { who: string; turn: string; canRefine: boolean } | null }
export interface SemanticState { score: Score; lines: Array<{ actorId: string; text: string; turn: string }> }
const engine = original as unknown as {
  startScore(): Score;
  apply(score: Score, who: string, action: unknown): boolean;
  conduct(score: Score, mode: string): boolean;
};
function invalid(message: string): never { throw new RuntimeActionError(E.invalidPayload, message, false); }
export const semanticRuntime: GameRuntime<SemanticState> = {
  async create() { return { score: engine.startScore(), lines: [] }; },
  async validateAction(action, actor, state) {
    if (!actor.grantedScopes.has('game.action.submit')) throw new RuntimeActionError(E.missingScope, 'Player access required.', false);
    if (!['line', 'refine', 'conduct', 'clear'].includes(action.type)) throw new RuntimeActionError(E.unknownActionType, 'Unknown semantic action.', false);
    if (action.type === 'conduct' || action.type === 'clear') {
      if (!actor.grantedScopes.has('session.game.switch')) throw new RuntimeActionError(E.missingScope, 'Only the session host conducts or clears the room.', false);
      if (action.type === 'clear') return;
    }
    if (!action.payload || typeof action.payload !== 'object' || Array.isArray(action.payload)) invalid('Invalid cue payload.');
    const payload = action.payload as Record<string, unknown>;
    if (action.type === 'conduct') {
      if (!engine.conduct(structuredClone(state.score), String(payload.mode))) invalid('Choose live, hold or blackout.');
    } else {
      if (action.type === 'line' && state.lines.some(line => line.actorId === actor.actorId && line.turn === payload.turn)) invalid('This line turn has already been submitted.');
      if (!engine.apply(structuredClone(state.score), actor.actorId, { ...payload, kind: action.type })) invalid('Invalid line or stale/unauthorized refinement.');
    }
  },
  async applyAction(action, actor, state) {
    const next: SemanticState = structuredClone(state);
    const payload = action.payload as { mode: string; text: string; turn: string };
    if (action.type === 'clear') { next.lines = []; next.score.last = null; }
    else if (action.type === 'conduct') engine.conduct(next.score, payload.mode);
    else {
      engine.apply(next.score, actor.actorId, { ...payload, kind: action.type });
      if (action.type === 'line') next.lines = [...next.lines, { actorId: actor.actorId, text: payload.text.trim(), turn: payload.turn }].slice(-30);
    }
    return next;
  },
  async snapshot(state) { return structuredClone(state); },
  async restore(saved) {
    const state = saved as SemanticState;
    if (!state || !original.validFrame(state.score) || !Array.isArray(state.lines)) invalid('Invalid scene checkpoint.');
    return structuredClone(state);
  },
  async shutdown() {},
};