import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGame } from './create-game.mjs';
import { spawnSync } from 'node:child_process';

test('game initialization is local, independent and never overwrites an existing project', async context => {
  const root = await mkdtemp(join(tmpdir(), 'play-create-game-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'games'));
  await cp(fileURLToPath(new URL('../games/movement', import.meta.url)), join(root, 'games/movement'), { recursive: true });
  await writeFile(join(root, 'legacy-sentinel'), 'unchanged');
  const target = await createGame('word-circle', root);
  assert.equal(target, join(root, 'games/word-circle'));
  const metadata = JSON.parse(await readFile(join(target, 'package.json'), 'utf8'));
  assert.equal(metadata.name, '@play-platform/games-word-circle');
  assert.match(await readFile(join(target, 'src/index.ts'), 'utf8'), /org.play.word-circle-runtime/);
  const platform = fileURLToPath(new URL('../', import.meta.url));
  await cp(join(platform, 'tsconfig.base.json'), join(root, 'tsconfig.base.json'));
  await symlink(join(platform, 'packages'), join(root, 'packages'));
  await symlink(join(platform, 'node_modules'), join(root, 'node_modules'));
  const compile = spawnSync(process.execPath, [join(platform, 'node_modules/typescript/bin/tsc'), '-b', target], { encoding: 'utf8' });
  assert.equal(compile.status, 0, compile.stdout + compile.stderr);
  const tests = spawnSync(process.execPath, ['--test', join(target, 'dist/test/game.test.js')], { encoding: 'utf8' });
  assert.equal(tests.status, 0, tests.stdout + tests.stderr);
  await assert.rejects(createGame('word-circle', root), { code: 'EEXIST' });
  for (const name of ['../little-games', '/tmp/escape', '.', 'Uppercase', '', undefined]) {
    await assert.rejects(createGame(name, root));
  }
  assert.equal(await readFile(join(root, 'legacy-sentinel'), 'utf8'), 'unchanged');
  await mkdir(join(root, 'redirect'));
  await symlink(join(root, 'games'), join(root, 'redirect/games'));
  await assert.rejects(createGame('redirected', join(root, 'redirect')), /symlink/);
});