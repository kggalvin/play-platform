import { type GameRuntime, RuntimeActionError, RUNTIME_ERROR_CODES as E } from '@play-platform/contracts';
import { questions as upstreamQuestions } from './questions.js';

const questions = upstreamQuestions.map(question => {
  if (typeof question.prompt !== 'string' || typeof question.correct !== 'string'
    || !question.options.every(option => typeof option === 'string')) throw new Error('Invalid upstream quiz deck');
  return { prompt: question.prompt, correct: question.correct, options: question.options as string[], source: question.source };
});

export const DUNNO_MODULE_ID = 'org.little-games.dunno-runtime';
export interface DunnoState {
  seed: string;
  phase: 'idle' | 'playing' | 'reveal';
  round: number;
  turn: number;
  deadline: number;
  order: number[];
  options: string[];
  players: Record<string, { points: number; pick: number | null }>;
}
export interface DunnoSnapshot {
  phase: DunnoState['phase'];
  round: number;
  turn: number;
  deadline: number;
  players: Record<string, { points: number; answered: boolean }>;
  prompt: string;
  options: string[];
  correct?: number;
  picks?: Record<string, number | null>;
  source?: string;
}

function fail(message: string): never {
  throw new RuntimeActionError(E.invalidPayload, message, false);
}
function shuffle<Value>(values: Value[], seed: string): Value[] {
  let state = 2166136261;
  for (const character of seed) state = Math.imul(state ^ character.charCodeAt(0), 16777619) >>> 0;
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    const target = Math.floor(state / 4294967296 * (index + 1));
    [result[index], result[target]] = [result[target]!, result[index]!];
  }
  return result;
}
function reveal(state: DunnoState): DunnoState {
  const next = structuredClone(state);
  const question = questions[state.order[state.round - 1]!]!;
  for (const player of Object.values(next.players)) {
    if (player.pick !== null && next.options[player.pick] === question.correct) player.points++;
  }
  next.phase = 'reveal';
  return next;
}

export function createDunnoRuntime(now: () => number = Date.now): GameRuntime<DunnoState> {
  return {
    async create({ seed }) {
      return { seed, phase: 'idle', round: 0, turn: 0, deadline: 0, order: [], options: [], players: {} };
    },
    async validateAction(action, actor, state) {
      if (!actor.grantedScopes.has('game.action.submit')) throw new RuntimeActionError(E.missingScope, 'Player access required.', false);
      if (!['ready', 'next', 'answer'].includes(action.type)) throw new RuntimeActionError(E.unknownActionType, 'Unknown quiz action.', false);
      if (action.type === 'ready') {
        if (Object.hasOwn(state.players, actor.actorId)) return;
        if (state.phase === 'playing') fail('Take a seat between questions.');
        if (Object.keys(state.players).length >= 5) fail('All five quiz seats are occupied.');
        return;
      }
      const payload = action.payload;
      if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) fail('Invalid quiz payload.');
      const { turn, choice } = payload as { turn?: unknown; choice?: unknown };
      if (turn !== state.turn) fail('This question has changed.');
      if (action.type === 'next') {
        if (!actor.grantedScopes.has('session.game.switch')) throw new RuntimeActionError(E.missingScope, 'Only the platform host starts questions.', false);
        if (state.phase === 'playing') fail('The current question is still open.');
        if (Object.keys(state.players).length === 0) fail('At least one player must take a seat.');
      } else {
        if (state.phase !== 'playing' || now() >= state.deadline) fail('This question is closed.');
        if (!Object.hasOwn(state.players, actor.actorId)) fail('Take a seat before answering.');
        if (state.players[actor.actorId]!.pick !== null) fail('Your answer is already locked.');
        if (!Number.isInteger(choice) || (choice as number) < 0 || (choice as number) >= state.options.length) fail('Choose a listed answer.');
      }
    },
    async applyAction(action, actor, state) {
      const next: DunnoState = structuredClone(state);
      if (action.type === 'ready') {
        if (!Object.hasOwn(next.players, actor.actorId)) next.players = { ...next.players, [actor.actorId]: { points: 0, pick: null } };
      } else if (action.type === 'next') {
        if (next.round === 0 || next.round === 5) {
          next.round = 0;
          next.order = shuffle(questions.map((_, index) => index), `${state.seed}:${state.turn}`).slice(0, 5);
          for (const player of Object.values(next.players)) player.points = 0;
        }
        next.round++;
        next.turn++;
        next.options = shuffle(questions[next.order[next.round - 1]!]!.options, `${state.seed}:options:${next.turn}`);
        next.deadline = now() + 30_000;
        next.phase = 'playing';
        for (const player of Object.values(next.players)) player.pick = null;
      } else {
        next.players[actor.actorId]!.pick = (action.payload as { choice: number }).choice;
        if (Object.values(next.players).every(player => player.pick !== null)) return reveal(next);
      }
      return next;
    },
    async advanceTime(state) {
      if (state.phase === 'playing' && now() >= state.deadline) return reveal(state as DunnoState);
      return undefined;
    },
    async snapshot(state): Promise<DunnoSnapshot> {
      const question = questions[state.order[state.round - 1]!];
      return {
        phase: state.phase, round: state.round, turn: state.turn, deadline: state.deadline,
        players: Object.fromEntries(Object.entries(state.players).map(([id, player]) => [id, { points: player.points, answered: player.pick !== null }])),
        prompt: question?.prompt ?? 'Five questions. One point each.', options: [...state.options],
        ...(state.phase === 'reveal' && question ? {
          correct: state.options.indexOf(question.correct), source: question.source,
          picks: Object.fromEntries(Object.entries(state.players).map(([id, player]) => [id, player.pick])),
        } : {}),
      };
    },
    async restore(saved) {
      const state = saved as DunnoState;
      if (!state || typeof state.seed !== 'string' || !Array.isArray(state.order) || !state.players) fail('A private server checkpoint is required, not a public quiz snapshot.');
      return structuredClone(state);
    },
    async shutdown() {},
  };
}
export const dunnoRuntime = createDunnoRuntime();