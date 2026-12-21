import test from 'node:test';
import assert from 'node:assert/strict';
import { validateGameCard, GAME_CARD_TITLE_MAX, GAME_CARD_DESCRIPTION_MAX } from '../src/index.js';

test('published game cards require bounded human-readable title and description', () => {
  assert.equal(validateGameCard({ title: 'Dunno', description: 'Five timed quiz questions for the room.' }).ok, true);
  assert.equal(validateGameCard({ title: 'a'.repeat(GAME_CARD_TITLE_MAX), description: 'b'.repeat(GAME_CARD_DESCRIPTION_MAX) }).ok, true);
  for (const value of [null, {}, { title: 'Dunno' }, { title: ' ', description: 'Quiz' },
    { title: 'Dunno', description: '' }, { title: 12, description: 'Quiz' },
    { title: 'a'.repeat(GAME_CARD_TITLE_MAX + 1), description: 'Quiz' },
    { title: 'Dunno', description: 'a'.repeat(GAME_CARD_DESCRIPTION_MAX + 1) },
    { title: 'Dunno\nQuiz', description: 'Quiz' }]) {
    assert.equal(validateGameCard(value).ok, false, JSON.stringify(value));
  }
});