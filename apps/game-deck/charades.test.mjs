import test from 'node:test'
import assert from 'node:assert/strict'
import { SCOPE_BY_ROLE } from '@play-platform/contracts'
import { AuthoritativeRuntime } from '@play-platform/game-runtime'
import { createDeckCharades } from './charades.mjs'

async function rehearsal() {
  let clock = 0, n = 0
  const game = new AuthoritativeRuntime(createDeckCharades(() => clock))
  const instance = { sessionId: 'session', gameInstanceId: 'stage', seed: 'seed' }
  await game.createInstance(instance)
  const host = { ...instance, actorId: 'a', actorKind: 'human', grantedScopes: SCOPE_BY_ROLE.host }
  const guest = { ...host, actorId: 'b', grantedScopes: SCOPE_BY_ROLE.player }
  const act = async (actor, type, payload = {}, status = 'accepted') => {
    const result = await game.submit('stage', actor, { actionId: String(n++), type, payload })
    assert.equal(result.receipt.status, status)
  }
  const view = async actor => (await game.snapshotFor('stage', actor)).state
  await act(host, 'ready')
  await act(guest, 'ready')
  return { host, guest, act, view, advance(ms) { clock += ms; return game.advanceTime('stage') } }
}

test('direct the next round in progress without exposing either prompt to the guesser', async () => {
  const { host, guest, act, view, advance } = await rehearsal()
  const settings = { turn: 0, seconds: 30, prompts: ['Lift the moon'] }
  await act(guest, 'direct', settings, 'rejected')
  await act(host, 'direct', { ...settings, prompts: [' '] }, 'rejected')
  await act(host, 'direct', { ...settings, seconds: 9 }, 'rejected')
  await act(host, 'direct', settings)
  await act(host, 'next', { turn: 0 })
  await act(host, 'direct', settings, 'rejected')
  await act(host, 'direct', { turn: 1, seconds: 10, prompts: ['Fold a sheet'] })
  assert.equal((await view(host)).prompt, 'Lift the moon')
  for (const who of [guest, undefined]) {
    const snapshot = await view(who)
    assert.equal(snapshot.deadline, 30000)
    assert.equal(snapshot.seconds, 10)
    assert.ok(!('prompt' in snapshot) && !('deck' in snapshot))
  }
  await act(guest, 'guess', { turn: 1, text: 'Lift the moon' })
  assert.deepEqual((await view(guest)).players.map(player => player.points), [1, 1])
  await act(host, 'next', { turn: 1 })
  assert.equal((await view(guest)).prompt, 'Fold a sheet')
  assert.ok(!('prompt' in await view(host)))
  await advance(10000)
  assert.equal((await view(host)).reason, 'Time is up')
})

test('only the host can call an early reveal, and nobody scores', async () => {
  const { host, guest, act, view } = await rehearsal()
  await act(host, 'direct', { turn: 0, seconds: 45, prompts: ['Shovel snow'] })
  await act(host, 'next', { turn: 0 })
  await act(guest, 'end', { turn: 1 }, 'rejected')
  await act(host, 'end', { turn: 1 })
  assert.equal((await view(guest)).prompt, 'Shovel snow')
  assert.deepEqual((await view(host)).players.map(player => player.points), [0, 0])
  await act(host, 'direct', { turn: 1, seconds: 45, prompts: [] })
  assert.ok((await view(host)).deckSize > 1)
})
