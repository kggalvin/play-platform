// The platform owns seats, prompt secrecy, scoring, round clocks and validation.
// The studio director may change the next round or end this one without scoring.
import { RuntimeActionError, RUNTIME_ERROR_CODES as E } from '@play-platform/contracts'
import { createCharadesRuntime } from '../../games/charades/dist/src/index.js'
import { prompts } from '../../games/charades/dist/src/deck.js'

export function createDeckCharades(now = Date.now) {
  const game = createCharadesRuntime(now)
  const view = (state, scene) => ({
    ...scene, seconds: state.seconds, deckSize: state.deck.length, serverTime: now(),
  })
  return {
    ...game,
    async create(init) {
      return { ...await game.create(init), seconds: 60 }
    },
    async validateAction(action, actor, state) {
      if (action.type !== 'direct' && action.type !== 'end') {
        return game.validateAction(action, actor, state)
      }
      if (!actor.grantedScopes.has('session.game.switch') || !actor.grantedScopes.has('game.action.submit')) {
        throw new RuntimeActionError(E.missingScope, 'Only the host can direct.', false)
      }
      const payload = action.payload
      if (payload?.turn !== state.turn) {
        throw new RuntimeActionError(E.invalidPayload, 'This round has changed.', false)
      }
      if (action.type === 'end') {
        if (state.phase !== 'playing') throw new RuntimeActionError(E.invalidPayload, 'No active round.', false)
        return
      }
      if (!Number.isInteger(payload.seconds) || payload.seconds < 10 || payload.seconds > 300) {
        throw new RuntimeActionError(E.invalidPayload, 'Choose a duration between 10 and 300 seconds.', false)
      }
      // An omitted deck preserves the existing one. [] restores built-in prompts.
      if (payload.prompts !== undefined && !(Array.isArray(payload.prompts) && !payload.prompts.length)) {
        await game.validateAction({ ...action, type: 'deck' }, actor, { ...state, phase: 'idle' })
      }
    },
    async applyAction(action, actor, state) {
      if (action.type === 'end') {
        return { ...state, phase: 'reveal', reason: 'Ended by host', winner: null }
      }
      if (action.type === 'direct') {
        const selected = action.payload.prompts
        const deck = selected === undefined ? state.deck :
          selected.length ? [...new Set(selected.map(s => s.trim()))] : [...prompts]
        return { ...state, seconds: action.payload.seconds, deck }
      }
      const next = await game.applyAction(action, actor, state)
      if (action.type === 'next') next.deadline = now() + state.seconds * 1000
      return next
    },
    async snapshot(state) {
      return view(state, await game.snapshot(state))
    },
    async snapshotForPlayer(state, actor) {
      return view(state, await game.snapshotForPlayer(state, actor))
    },
  }
}

export const charadesRuntime = createDeckCharades()
