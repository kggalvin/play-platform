import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MANIFEST_VERSION, SDK_RANGE_V01, type PluginManifest } from '@play-platform/contracts';
import { clientOnlyRuntime, loadFileCatalog } from '../src/catalog-loader.js';

function manifest(id: string): PluginManifest {
  return {
    manifestVersion: MANIFEST_VERSION,
    id,
    version: '0.1.0',
    sdkRange: SDK_RANGE_V01,
    title: 'Test Game',
    description: 'A test game.',
    client: { entrypoint: './client.js', integrity: '' },
    server: { moduleId: `${id}-runtime`, version: '0.1.0' },
    players: { min: 1, max: 4 },
    capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player'] },
  };
}

async function makeGamesDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'play-games-'));
}

test('loads a valid game directory as client-only', async () => {
  const dir = await makeGamesDir();
  await mkdir(join(dir, 'testgame'), { recursive: true });
  await writeFile(join(dir, 'testgame', 'manifest.json'), JSON.stringify(manifest('org.test.game')));
  await writeFile(join(dir, 'testgame', 'client.js'), 'export function create() {}');

  const result = await loadFileCatalog({ gamesDir: dir });
  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0]!.manifest.id, 'org.test.game');
  assert.equal(result.entries[0]!.clientEntrypoint, '/games/testgame/client.js');
  assert.deepEqual(result.problems, []);
});

test('rejects bad manifests with a reason', async () => {
  const dir = await makeGamesDir();
  await mkdir(join(dir, 'bad'), { recursive: true });
  await writeFile(join(dir, 'bad', 'manifest.json'), JSON.stringify({ manifestVersion: '9.9.9' }));
  const result = await loadFileCatalog({ gamesDir: dir });
  assert.equal(result.entries.length, 0);
  assert.equal(result.problems.length, 1);
  assert.match(result.problems[0]!.reason, /manifestVersion/);
});

test('missing client.js is reported, not fatal', async () => {
  const dir = await makeGamesDir();
  await mkdir(join(dir, 'noclient'), { recursive: true });
  await writeFile(join(dir, 'noclient', 'manifest.json'), JSON.stringify(manifest('org.test.noclient')));
  const result = await loadFileCatalog({ gamesDir: dir });
  assert.equal(result.entries.length, 0);
  assert.match(result.problems[0]!.reason, /client bundle missing/);
});

test('integrity mismatch is rejected', async () => {
  const dir = await makeGamesDir();
  await mkdir(join(dir, 'tampered'), { recursive: true });
  const m = manifest('org.test.tampered');
  m.client.integrity = 'sha256-0000000000000000000000000000000000000000000000000000000000000000';
  await writeFile(join(dir, 'tampered', 'manifest.json'), JSON.stringify(m));
  await writeFile(join(dir, 'tampered', 'client.js'), 'export function create() {}');
  const result = await loadFileCatalog({ gamesDir: dir });
  assert.equal(result.entries.length, 0);
  assert.match(result.problems[0]!.reason, /integrity/);
});

test('runtime.js export is used when present', async () => {
  const dir = await makeGamesDir();
  await mkdir(join(dir, 'withruntime'), { recursive: true });
  await writeFile(join(dir, 'withruntime', 'manifest.json'), JSON.stringify(manifest('org.test.withruntime')));
  await writeFile(join(dir, 'withruntime', 'client.js'), 'export function create() {}');
  await writeFile(
    join(dir, 'withruntime', 'runtime.js'),
    'export const runtime = { async create(){return {}}, async validateAction(){}, async applyAction(_a,_c,s){return s}, async snapshot(s){return s}, async restore(s){return s}, async shutdown(){} };',
  );
  const result = await loadFileCatalog({ gamesDir: dir });
  assert.equal(result.entries.length, 1);
  const snap = await result.entries[0]!.runtime.snapshot({ x: 1 });
  assert.deepEqual(snap, { x: 1 });
});

test('client-only runtime rejects mutations', async () => {
  const rt = clientOnlyRuntime();
  const s = await rt.create({ sessionId: 'ses_1', gameInstanceId: 'gin_1', seed: 'x' });
  await assert.rejects(() =>
    rt.validateAction(
      { actionId: 'a', type: 'move', payload: {} },
      { sessionId: 'ses_1', gameInstanceId: 'gin_1', actorId: 'p', actorKind: 'human', grantedScopes: new Set() },
      s as Readonly<unknown>,
    ),
  );
});

test('missing games directory is a problem, not a crash', async () => {
  const result = await loadFileCatalog({ gamesDir: '/nonexistent/games/dir' });
  assert.equal(result.entries.length, 0);
  assert.match(result.problems[0]!.reason, /not found/);
});