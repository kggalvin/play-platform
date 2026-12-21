import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { gameProjects } from './game-projects.mjs';

const provenance = JSON.parse(await readFile(new URL('../vendor/gamebrain-source.json', import.meta.url), 'utf8'));
const projects = (await gameProjects()).filter(game => game.legacy);

test('all nineteen menu games have distinct project folders and pinned provenance', () => {
  assert.equal(projects.length, 19);
  assert.equal(new Set(projects.map(game => game.name)).size, 19);
  assert.equal(projects.filter(game => game.legacy.status === 'standalone').length, 18);
  assert.equal(projects.find(game => game.name === 'outta-body').legacy.modes.length, 12);
  assert.ok(projects.find(game => game.name === 'graphogram').native);
});

for (const game of projects) {
  test(`${game.name}: local entry, provenance and original source are present`, async () => {
    assert.equal(game.legacy.revision, provenance.revision);
    assert.equal(game.legacy.slug, game.name);
    assert.equal(game.legacy.repository, provenance.repository);
    assert.ok(game.legacy.maxPlayers >= 1);
    const html = await readFile(new URL('index.html', game.location), 'utf8');
    assert.match(html, /<base href="\.\.\/\.\.\/vendor\/gamebrain\//);
    await access(new URL(`../vendor/gamebrain/${game.legacy.entry}`, import.meta.url));
    await access(new URL('UPSTREAM.md', game.location));
    if (game.name === 'witches-brew') {
      assert.equal(game.legacy.status, 'external');
      assert.match(html, /https:\/\/morphazoid.com\/witch.html/);
    } else {
      assert.equal(game.legacy.status, 'standalone');
      assert.match(html, /<script/);
    }
  });
}