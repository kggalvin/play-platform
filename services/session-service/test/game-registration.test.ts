import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GameCatalog } from '../src/catalog.js';
import { createGameRegistrationHandler } from '../src/game-registration.js';
import { SessionManager } from '../src/manager.js';
import { MemoryDurableStore, MemoryEphemeralStore } from '../src/store.js';

test('HTTP registration publishes a launchable Game Card with strict auth and requirements', async context => {
  const gamesDir = await mkdtemp(join(tmpdir(), 'play-registration-'));
  context.after(() => rm(gamesDir, { recursive: true, force: true }));
  await writeFile(join(gamesDir, 'package.json'), '{"type":"module"}');
  const bundle = 'export function create() {}';
  const integrity = `sha256-${createHash('sha256').update(bundle).digest('hex')}`;
  const manifest = {
    manifestVersion: '0.1.0', id: 'org.test.registration', version: '0.1.0', sdkRange: '>=0.1.0 <0.2.0',
    title: 'Registration Test', description: 'A test of native game registration.',
    client: { entrypoint: './client.js', integrity }, server: { moduleId: 'org.test.runtime', version: '0.1.0' },
    players: { min: 1, max: 4 }, capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player'] },
    tests: { gameplay: 'registration', unit: 'games/valid/dist/test/valid.test.js', players: 2 },
  };
  async function stage(name: string, changes: Record<string, unknown> = {}, runtime = true) {
    await mkdir(join(gamesDir, name));
    await writeFile(join(gamesDir, name, 'manifest.json'), JSON.stringify({ ...manifest, id: `org.test.${name}`, ...changes }));
    await writeFile(join(gamesDir, name, 'client.js'), bundle);
    if (runtime) await writeFile(join(gamesDir, name, 'runtime.js'),
      'export const runtime = { async create(){return {ready:true}}, async validateAction(){}, async applyAction(a,c,s){return s}, async snapshot(s){return s}, async restore(s){return s}, async shutdown(){} };');
  }
  await stage('valid'); await stage('missing-card', { title: '' }); await stage('client-only', {}, false);
  await stage('bad-hash', { client: { entrypoint: './client.js', integrity: `sha256-${'0'.repeat(64)}` } });
  await stage('bad-sdk', { sdkRange: '>=9.0.0 <10.0.0' });
  // Publication requires declared suites and implemented capabilities.
  await stage('missing-tests', { tests: undefined });
  await stage('bad-selector', { tests: { gameplay: 'Not A Selector', unit: 'games/x/dist/test/x.test.js' } });
  await stage('phantom-transport', { capabilities: { rendering: ['dom'], transports: ['authoritative-ws', 'p2p-webrtc-demo'], agentRoles: ['player'] } });
  await stage('partial-runtime');
  await writeFile(join(gamesDir, 'partial-runtime/runtime.js'), 'export const runtime={async create(){},async applyAction(){}};');
  await stage('linked');
  await rm(join(gamesDir, 'linked/client.js'));
  await symlink(join(gamesDir, 'valid/client.js'), join(gamesDir, 'linked/client.js'));
  let catalog = GameCatalog.default();
  let reloads = 0;
  const handler = createGameRegistrationHandler({ gamesDir, operatorToken: 'test-only-operator-token',
    getCatalog: () => catalog, replaceCatalog: next => { catalog = next; },
    reload: async () => { reloads++; return { entries: [], problems: [] }; } });
  const server = createServer((req, res) => { void handler(req, res).catch(() => { res.writeHead(500); res.end(); }); });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  context.after(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); });
  const base = `http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}`;
  const post = (body: unknown, authorization = 'Bearer test-only-operator-token', path = '/api/games') => fetch(base + path, {
    method: 'POST', headers: { authorization, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const requirements = await fetch(`${base}/api/games/requirements`);
  assert.equal(requirements.status, 200);
  const published = await requirements.json() as { manifest: { required: string[] }; tests: { required: boolean; playwright: { runOne: string } } };
  assert.ok(published.manifest.required.includes('title'));
  // The API must state the test obligation, not just enforce it.
  assert.ok(published.manifest.required.includes('tests'));
  assert.equal(published.tests.required, true);
  assert.match(published.tests.playwright.runOne, /test:gameplay/);
  assert.equal((await post({ directory: 'valid' }, '')).status, 401);
  assert.equal((await post({ directory: 'valid' }, 'Bearer participant-token')).status, 401);
  assert.equal((await post({}, '', '/api/games/reload')).status, 401);
  assert.equal(reloads, 0);
  for (const body of [{ directory: '../escape' }, { directory: '/tmp/escape' }, { directory: 'valid', code: 'execute' }, null, []]) {
    assert.equal((await post(body)).status, 400);
  }
  assert.equal((await post({ directory: 'x'.repeat(5000) })).status, 413);
  for (const directory of ['missing-card', 'client-only', 'bad-hash', 'bad-sdk', 'partial-runtime', 'linked', 'absent',
    'missing-tests', 'bad-selector', 'phantom-transport']) {
    assert.equal((await post({ directory })).status, 422, directory);
  }
  const registered = await post({ directory: 'valid' });
  assert.equal(registered.status, 201);
  const body = await registered.json() as { game: typeof manifest };
  assert.equal(body.game.title, manifest.title);
  assert.equal(body.game.client.entrypoint, './games/valid/client.js');
  assert.equal((await post({ directory: 'valid' })).status, 409);
  const games = await fetch(`${base}/api/games`).then(response => response.json()) as typeof manifest[];
  assert.equal(games.filter(game => game.id === 'org.test.valid').length, 1);
  const manager = new SessionManager({ catalog, durable: new MemoryDurableStore(), ephemeral: new MemoryEphemeralStore(), config: {
    livekitUrl: 'ws://test.invalid', livekitApiKey: 'test', livekitApiSecret: 'test', turnAuthSecret: 'test',
    turnHost: 'test.invalid', stunUrls: [], publicBaseUrl: base, defaultGameId: 'org.play.movement',
  } });
  context.after(() => manager.shutdown());
  assert.equal((await manager.createSession('org.test.valid')).session.currentGameId, 'org.test.valid');
  assert.equal((await post({}, undefined, '/api/games/reload')).status, 200);
  assert.equal(reloads, 1);
});

test('registration is disabled without operator configuration', async context => {
  const handler = createGameRegistrationHandler({ gamesDir: '/unused', getCatalog: () => new GameCatalog([]), replaceCatalog() {}, reload: async () => ({ entries: [], problems: [] }) });
  const server = createServer((req, res) => { void handler(req, res); });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  context.after(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); });
  const url = `http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}/api/games`;
  assert.equal((await fetch(url, { method: 'POST' })).status, 503);
  assert.equal((await fetch(url)).status, 200);
});