import test from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildLibrary } from './build-library.mjs';

test('library packages all games and browser assets without server code or session parameters', async context => {
  const output = await mkdtemp(join(tmpdir(), 'play-library-'));
  context.after(() => rm(output, { recursive: true, force: true }));
  const catalog = await buildLibrary(output);
  assert.equal(catalog.length, 19);
  assert.equal(catalog.filter(game => game.mode === 'external').length, 1);
  for (const game of catalog) {
    assert.match(game.href, /^\.\/library\/games\/[a-z-]+\/index\.html$/);
    assert.equal(new URL(game.href, 'https://example.test/play-platform/').search, '');
    await access(join(output, game.image.slice('./library/'.length)));
    const html = await readFile(join(output, 'games', game.id, 'index.html'), 'utf8');
    assert.match(html, /<base href="\.\.\/\.\.\/vendor\/gamebrain\//);
  }
  await assert.rejects(access(join(output, 'vendor/gamebrain/server')));
  await assert.rejects(access(join(output, 'vendor/gamebrain/graphogram/tests')));
  await access(join(output, 'vendor/gamebrain/graphogram/vision/LICENSE.txt'));
});