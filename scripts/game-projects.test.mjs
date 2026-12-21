import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gameProjects } from './game-projects.mjs';

test('discover native, standalone and combined projects without hiding malformed projects', async context => {
  const root = await mkdtemp(join(tmpdir(), 'game-projects-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  for (const name of ['native', 'standalone', 'combined']) await mkdir(join(root, name));
  for (const name of ['native', 'combined']) await writeFile(join(root, name, 'tsconfig.json'), '{}');
  for (const name of ['standalone', 'combined']) await writeFile(join(root, name, 'upstream.json'), '{"status":"standalone"}');
  const location = pathToFileURL(`${root}/`);
  const games = await gameProjects(location);
  assert.deepEqual(games.filter(game => game.native).map(game => game.name), ['combined', 'native']);
  assert.deepEqual(games.filter(game => game.legacy).map(game => game.name), ['combined', 'standalone']);
  await mkdir(join(root, 'unknown'));
  await assert.rejects(gameProjects(location), /Unrecognized game project/);
});