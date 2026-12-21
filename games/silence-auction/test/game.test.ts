import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime } from '../src/index.js';
test('silence-auction: native runtime starts in a private session lobby', async () => {
  const state = await runtime.create({ sessionId: 'session', gameInstanceId: 'instance', seed: 'test' });
  const view = await runtime.snapshot(state) as { phase: string; state: unknown };
  assert.equal(view.phase, 'ready'); assert.equal(view.state, null);
});
