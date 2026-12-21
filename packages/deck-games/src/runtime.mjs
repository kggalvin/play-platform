import { RuntimeActionError, RUNTIME_ERROR_CODES as errors } from '@play-platform/contracts';
import social from './rules/social/index.mjs';
import atelier from './rules/atelier/index.mjs';
import signal from './rules/signal/index.mjs';

export const games = [...social, ...atelier, ...signal];
const hz = 20;
const fail = message => { throw new RuntimeActionError(errors.invalidPayload, message, false); };
const neutral = () => ({ x: .5, y: .5, action: -1, down: false, tap: false });

export function createDeckRuntime(slug, now = Date.now) {
  const game = games.find(item => item.id === slug);
  if (!game) throw new Error(`Unknown Game Deck game: ${slug}`);
  function environment(state) {
    return { players: state.players, t: state.tick / hz, dt: 1 / hz, me: 0,
      width: 1000, height: 625, seed: state.seed,
      rand() { state.random = (Math.imul(state.random, 1664525) + 1013904223) >>> 0; return state.random / 4294967296; } };
  }
  function view(state, actor) {
    const seat = actor?.grantedScopes.has('game.action.submit') ? state.players.findIndex(player => player.id === actor.actorId) : -1;
    const copy = structuredClone(state);
    return { phase: state.phase, round: state.round, tick: state.tick, seed: state.round,
      players: game.view ? state.players.map(({ id, bot }) => ({ id, bot })) : structuredClone(state.players), members: [...state.members],
      me: seat, state: !state.board || (game.view && seat < 0) ? null
        : game.view ? game.view(copy.board, environment(copy), seat) : copy.board };
  }
  return {
    async create({ seed }) {
      let value = 2166136261;
      for (const letter of seed) value = Math.imul(value ^ letter.charCodeAt(0), 16777619) >>> 0;
      return { phase: 'ready', round: 0, tick: 0, seed: value, random: value, members: [], players: [], board: null, startedAt: 0 };
    },
    async validateAction(action, actor, state) {
      if (!actor.grantedScopes.has('game.action.submit')) throw new RuntimeActionError(errors.missingScope, 'Player access required.', false);
      const payload = action.payload;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) fail('Expected an action object.');
      if (action.type === 'ready') {
        if (!state.members.includes(actor.actorId) && state.members.length >= 8) fail('The eight seats are occupied.');
        return;
      }
      if (action.type === 'start') {
        if (!actor.grantedScopes.has('session.game.switch')) throw new RuntimeActionError(errors.missingScope, 'Only the host starts rounds.', false);
        if (!state.members.includes(actor.actorId)) fail('Join the table first.');
        if (!Number.isInteger(payload.bots) || payload.bots < 1 || payload.bots > 7) fail('Choose one to seven solo partners.');
        if (payload.round !== state.round) fail('This round has changed.');
        return;
      }
      if (action.type !== 'input') throw new RuntimeActionError(errors.unknownActionType, 'Unknown Game Deck action.', false);
      if (state.phase !== 'playing' || payload.round !== state.round) fail('This round is not active.');
      if (!state.players.some(player => player.id === actor.actorId && !player.bot)) fail('Join the next round to play.');
      if (Object.keys(payload).some(key => !['round', 'x', 'y', 'action', 'down', 'tap'].includes(key))) fail('Unexpected input field.');
      for (const key of ['x', 'y']) if (!Number.isFinite(payload[key]) || payload[key] < 0 || payload[key] > 1) fail('Coordinates must be in range.');
      if (!Number.isInteger(payload.action) || payload.action < -1 || payload.action >= game.buttons.length) fail('Unknown game control.');
      if (typeof payload.down !== 'boolean' || typeof payload.tap !== 'boolean') fail('Invalid button state.');
    },
    async applyAction(action, actor, state) {
      const next = structuredClone(state);
      if (action.type === 'ready') {
        if (!next.members.includes(actor.actorId)) next.members.push(actor.actorId);
      } else if (action.type === 'start') {
        next.round++; next.tick = 0; next.phase = 'playing'; next.startedAt = now();
        const ids = next.members.length === 1 ? [...next.members, ...Array.from({ length: action.payload.bots }, (_, index) => `deck-bot-${index}`)] : next.members;
        next.players = ids.map((id, index) => ({ id, bot: !next.members.includes(id), ...neutral(), x: (index + .5) / ids.length }));
        next.board = game.init(environment(next));
      } else {
        const player = next.players.find(item => item.id === actor.actorId);
        const input = action.payload;
        player.x = Math.round(input.x * 10000) / 10000;
        player.y = Math.round(input.y * 10000) / 10000;
        player.down = input.down;
        if (input.tap) player.tap = true;
        if (input.action >= 0) player.action = input.action;
      }
      return next;
    },
    async advanceTime(state) {
      if (state.phase !== 'playing') return undefined;
      const target = Math.min(game.duration * hz, Math.floor((now() - state.startedAt) * hz / 1000));
      if (target <= state.tick) return undefined;
      const next = structuredClone(state);
      while (next.tick < target) {
        next.tick++;
        const env = environment(next);
        next.players.forEach((player, index) => {
          if (!player.bot) return;
          const input = game.bot?.(next.board, env, index) ?? { x: .5 + .35 * Math.cos(env.t + index), y: .5 + .35 * Math.sin(env.t + index), tap: next.tick % 31 === 1, down: next.tick % 31 < 8, action: next.tick % 31 === 1 ? 0 : -1 };
          Object.assign(player, neutral(), input);
        });
        game.step(next.board, env);
        for (const player of next.players) { player.tap = false; player.action = -1; }
      }
      if (next.tick === game.duration * hz) next.phase = 'finished';
      return next;
    },
    async snapshot(state) { return view(state); },
    async snapshotForPlayer(state, actor) { return view(state, actor); },
    async restore(saved) {
      if (!saved || !Array.isArray(saved.members) || !Array.isArray(saved.players) || !Number.isInteger(saved.random) || !('board' in saved)) fail('Private Game Deck checkpoint required.');
      return structuredClone(saved);
    },
    async shutdown() {},
  };
}