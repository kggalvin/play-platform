import test from 'node:test';
import assert from 'node:assert/strict';
import { validateGameCard } from '@play-platform/contracts';
import { GameCatalog } from '../src/catalog.js';

test('every API catalog entry carries a valid homepage Game Card', () => {
  const catalog = GameCatalog.default();
  const response = JSON.parse(JSON.stringify(catalog.list()));
  assert.ok(response.length > 0);
  assert.equal(new Set(response.map((game: { id: string }) => game.id)).size, response.length);
  for (const game of response) {
    assert.equal(validateGameCard(game).ok, true, game.id);
    assert.ok(catalog.get(game.id), 'card ID resolves to its playable catalog entry');
  }
});

test('catalog rejects missing/blank card copy and duplicate card IDs', () => {
  const entry = GameCatalog.default().get('org.play.movement')!;
  for (const override of [{ title: undefined }, { description: undefined }, { title: ' ' }, { description: '' }]) {
    assert.throws(() => new GameCatalog([{ ...entry, manifest: { ...entry.manifest, ...override } }]), /Cannot publish/);
  }
  assert.throws(() => new GameCatalog([entry, entry]), /Duplicate game card ID/);
});