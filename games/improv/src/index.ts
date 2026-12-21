import { type GameRuntime, RuntimeActionError, RUNTIME_ERROR_CODES as E } from '@play-platform/contracts';
import { cards as originalCards } from './cards.mjs';

export const IMPROV_MODULE_ID = 'org.little-games.improv-runtime';
export interface Exercise { name: string; focus: string; min: number; play: string; solo: string; tradition: string }
export const exercises: Exercise[] = originalCards.map(card => {
  if (!card.name || !card.play || !card.solo || !card.focus || !card.tradition || !Number.isInteger(card.min)) throw new Error('Invalid upstream exercise');
  return card as Exercise;
});
export interface ImprovState {
  scene: number;
  beat: number;
  exercise: Exercise;
  players: string[];
  offers: Array<{ actorId: string; text: string; beat: number }>;
}
function invalid(message: string): never { throw new RuntimeActionError(E.invalidPayload, message, false); }
function validExercise(value: unknown): value is Exercise {
  if (!value || typeof value !== 'object') return false;
  const card = value as Exercise;
  return Number.isInteger(card.min) && card.min >= 2 && card.min <= 5
    && (['name', 'focus', 'tradition', 'play', 'solo'] as const).every(key => typeof card[key] === 'string'
      && card[key].trim().length > 0 && card[key].length <= (key === 'play' || key === 'solo' ? 360 : key === 'name' ? 65 : 50));
}
export const improvRuntime: GameRuntime<ImprovState> = {
  async create() { return { scene: 0, beat: 0, exercise: structuredClone(exercises[0]!), players: [], offers: [] }; },
  async validateAction(action, actor, state) {
    if (!actor.grantedScopes.has('game.action.submit')) throw new RuntimeActionError(E.missingScope, 'Player access required.', false);
    if (!['ready', 'leave', 'select', 'custom', 'offer'].includes(action.type)) throw new RuntimeActionError(E.unknownActionType, 'Unknown improv action.', false);
    if (action.type === 'ready') { if (!state.players.includes(actor.actorId) && state.players.length >= 5) invalid('All five seats are occupied.'); return; }
    if (action.type === 'leave') { if (!state.players.includes(actor.actorId)) invalid('You do not have a seat.'); return; }
    if (!state.players.includes(actor.actorId)) invalid('Join the cast first.');
    if (!action.payload || typeof action.payload !== 'object' || Array.isArray(action.payload)) invalid('Invalid scene action.');
    const payload = action.payload as { scene?: number; index?: number; card?: unknown; text?: string; beat?: number };
    if (payload.scene !== state.scene) invalid('This scene has changed.');
    if (action.type === 'select' && (!Number.isInteger(payload.index) || !exercises[payload.index!])) invalid('Choose an exercise from the library.');
    if (action.type === 'custom' && !validExercise(payload.card)) invalid('Invalid custom exercise fields.');
    if (action.type === 'offer') {
      if (payload.beat !== state.beat) invalid('Another player advanced the scene; try your offer again.');
      if (typeof payload.text !== 'string' || payload.text.length > 200) invalid('Offers are limited to 200 characters.');
    }
  },
  async applyAction(action, actor, state) {
    const next: ImprovState = structuredClone(state);
    const payload = action.payload as { index: number; card: Exercise; text: string };
    switch (action.type) {
      case 'ready': if (!next.players.includes(actor.actorId)) next.players.push(actor.actorId); break;
      case 'leave': next.players = next.players.filter(id => id !== actor.actorId); break;
      case 'select': case 'custom':
        next.exercise = structuredClone(action.type === 'select' ? exercises[payload.index]! : payload.card);
        next.scene++; next.beat = 0; next.offers = [];
        break;
      case 'offer':
        next.beat++;
        next.offers.push({ actorId: actor.actorId, text: payload.text.trim(), beat: next.beat });
        next.offers = next.offers.slice(-100);
        break;
    }
    return next;
  },
  async snapshot(state) { return structuredClone(state); },
  async restore(saved) {
    const state = saved as ImprovState;
    if (!state || !validExercise(state.exercise) || !Array.isArray(state.players) || !Array.isArray(state.offers)) invalid('Invalid improv checkpoint.');
    return structuredClone(state);
  },
  async shutdown() {},
};