import test from 'node:test';
import assert from 'node:assert/strict';
import { DECK_HELP } from '../packages/deck-games/src/help.mjs';
import { games } from '../packages/deck-games/src/runtime.mjs';

test('every native Game Deck game has complete session-aware help', () => {
  assert.deepEqual(Object.keys(DECK_HELP).sort(), games.map(game => game.id).sort());
  for (const game of games) {
    const help = DECK_HELP[game.id];
    assert.ok(help.goal.length > 20, game.id);
    for (const section of ['steps', 'controls', 'tips']) {
      assert.ok(help[section].length >= 3, `${game.id}: ${section}`);
      assert.ok(help[section].every(line => typeof line === 'string' && line.trim().length > 10));
    }
    const text = JSON.stringify(help);
    for (const label of ['Join table', 'Start round', 'New round', 'LiveKit']) assert.ok(text.includes(label), `${game.id}: ${label}`);
    assert.doesNotMatch(text, /PeerJS|masked cameras|body steering|browser host/i);
  }
});