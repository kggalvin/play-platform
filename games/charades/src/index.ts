import { randomInt } from 'node:crypto';
import { type ActionContext, type GameRuntime, RuntimeActionError, RUNTIME_ERROR_CODES as E } from '@play-platform/contracts';
import { prompts } from './deck.js';

export const CHARADES_MODULE_ID = 'org.little-games.charades-runtime';
export interface CharadesState {
  phase: 'idle' | 'playing' | 'reveal';
  turn: number;
  deadline: number;
  actor: string | null;
  prompt: string;
  deck: string[];
  players: Array<{ id: string; points: number }>;
  guesses: Record<string, string>;
  winner: string | null;
  reason: string;
}
export interface CharadesView {
  phase: CharadesState['phase']; turn: number; deadline: number; actor: string | null;
  players: CharadesState['players']; guesses: Record<string, string>; winner: string | null;
  reason: string; prompt?: string;
}
const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
function invalid(message: string): never { throw new RuntimeActionError(E.invalidPayload, message, false); }
function finish(state: CharadesState, reason: string, winner: string | null = null): CharadesState {
  const next = structuredClone(state);
  next.phase = 'reveal'; next.reason = reason; next.winner = winner;
  if (winner !== null) for (const player of next.players) if (player.id === winner || player.id === next.actor) player.points++;
  return next;
}
function view(state: Readonly<CharadesState>, actor?: ActionContext): CharadesView {
  return {
    phase: state.phase, turn: state.turn, deadline: state.deadline, actor: state.actor,
    players: structuredClone(state.players), guesses: structuredClone(state.guesses), winner: state.winner, reason: state.reason,
    ...(state.phase === 'reveal' || (actor?.actorId === state.actor && actor.grantedScopes.has('game.action.submit')) ? { prompt: state.prompt } : {}),
  };
}
export function createCharadesRuntime(now: () => number = Date.now, choose: (max: number) => number = randomInt): GameRuntime<CharadesState> {
  return {
    async create() { return { phase: 'idle', turn: 0, deadline: 0, actor: null, prompt: '', deck: [...prompts], players: [], guesses: {}, winner: null, reason: '' }; },
    async validateAction(action, actor, state) {
      if (!actor.grantedScopes.has('game.action.submit')) throw new RuntimeActionError(E.missingScope, 'Player access required.', false);
      if (!['ready', 'next', 'guess', 'pass', 'award', 'deck', 'leave'].includes(action.type)) throw new RuntimeActionError(E.unknownActionType, 'Unknown charades action.', false);
      const seated = state.players.some(player => player.id === actor.actorId);
      if (action.type === 'ready') {
        if (seated) return;
        if (state.phase === 'playing' || state.players.length >= 5) invalid('Take a seat between rounds; maximum five players.');
        return;
      }
      if (action.type === 'leave') { if (!seated) invalid('You do not have a seat.'); return; }
      if (!action.payload || typeof action.payload !== 'object' || Array.isArray(action.payload)) invalid('Invalid action payload.');
      const payload = action.payload as { turn?: number; text?: string; playerId?: string; prompts?: unknown };
      if (payload.turn !== state.turn) invalid('This round has changed.');
      if (action.type === 'next' || action.type === 'deck') {
        if (!actor.grantedScopes.has('session.game.switch')) throw new RuntimeActionError(E.missingScope, 'Only the session host controls rounds and decks.', false);
        if (state.phase === 'playing') invalid('Wait for the current round to end.');
        if (action.type === 'next' && !state.players.length) invalid('At least one player must take a seat.');
        if (action.type === 'deck' && (!Array.isArray(payload.prompts) || payload.prompts.length < 1 || payload.prompts.length > 80
          || payload.prompts.some(prompt => typeof prompt !== 'string' || !prompt.trim() || prompt.length > 100))) invalid('Use 1-80 prompts, each 1-100 characters.');
        return;
      }
      if (!seated || state.phase !== 'playing' || now() >= state.deadline) invalid('This round is closed to your action.');
      if (action.type === 'guess') {
        if (actor.actorId === state.actor) invalid('The actor cannot guess their own prompt.');
        if (typeof payload.text !== 'string' || !normalize(payload.text) || payload.text.length > 100) invalid('Enter a guess of 1-100 characters.');
      } else {
        if (actor.actorId !== state.actor) invalid('Only the current actor can pass or award a guess.');
        if (action.type === 'award' && (!state.players.some(player => player.id === payload.playerId)
          || (state.players.length > 1 && payload.playerId === actor.actorId))) invalid('Choose another seated player.');
      }
    },
    async applyAction(action, actor, state) {
      const next: CharadesState = structuredClone(state);
      const payload = action.payload as { text?: string; playerId?: string; prompts?: string[] };
      switch (action.type) {
        case 'ready': if (!next.players.some(player => player.id === actor.actorId)) next.players.push({ id: actor.actorId, points: 0 }); break;
        case 'leave':
          next.players = next.players.filter(player => player.id !== actor.actorId);
          delete next.guesses[actor.actorId];
          if (next.phase === 'playing' && next.actor === actor.actorId) return finish(next, 'Actor left');
          break;
        case 'deck': next.deck = [...new Set(payload.prompts!.map(prompt => prompt.trim()))]; break;
        case 'next':
          next.actor = next.players[next.turn % next.players.length]!.id;
          next.turn++; next.phase = 'playing'; next.deadline = now() + 60_000;
          next.prompt = next.deck[choose(next.deck.length)]!;
          next.guesses = {}; next.winner = null; next.reason = '';
          break;
        case 'guess':
          next.guesses = { ...next.guesses, [actor.actorId]: payload.text!.trim() };
          if (normalize(payload.text!) === normalize(next.prompt)) return finish(next, 'Got it', actor.actorId);
          break;
        case 'pass': return finish(next, 'Passed');
        case 'award': return finish(next, 'Got it', payload.playerId!);
      }
      return next;
    },
    async snapshot(state) { return view(state); },
    async snapshotForPlayer(state, actor) { return view(state, actor); },
    async advanceTime(state) { return state.phase === 'playing' && now() >= state.deadline ? finish(state as CharadesState, 'Time is up') : undefined; },
    async restore(saved) {
      const state = saved as CharadesState;
      if (!state || !Array.isArray(state.deck) || !Array.isArray(state.players) || typeof state.prompt !== 'string') invalid('Private server checkpoint required.');
      return structuredClone(state);
    },
    async shutdown() {},
  };
}
export const charadesRuntime = createCharadesRuntime();