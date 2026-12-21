import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  type Envelope,
  type GamePlugin,
  MANIFEST_VERSION,
  type PluginManifest,
  SDK_RANGE_V01,
} from '@play-platform/contracts';
import {
  AuthoritativeActionBridge,
  LoopbackTransport,
  PluginHost,
  SDK_VERSION,
  SdkError,
  validateManifest,
} from '@play-platform/game-sdk';

function goodManifest(overrides: Partial<PluginManifest> = {}): PluginManifest {
  return {
    manifestVersion: MANIFEST_VERSION,
    id: 'org.example.movement',
    version: '0.1.0',
    sdkRange: SDK_RANGE_V01,
    client: { entrypoint: './client.js', integrity: `sha256-${'a'.repeat(64)}` },
    server: { moduleId: 'org.example.movement-runtime', version: '0.1.0' },
    players: { min: 1, max: 8 },
    capabilities: { rendering: ['canvas2d'], transports: ['authoritative-ws'], agentRoles: ['player'] },
    ...overrides,
  };
}

// -- manifest validation (SDK-001) ------------------------------------------

test('good manifest passes; allowlist enforced', () => {
  const ok = validateManifest(goodManifest(), { sdkVersion: SDK_VERSION });
  assert.equal(ok.ok, true, ok.errors.join('; '));
  const denied = validateManifest(goodManifest(), { sdkVersion: SDK_VERSION, allowlistedIds: new Set(['org.other.game']) });
  assert.equal(denied.ok, false);
  assert.ok(denied.errors.some((e) => e.includes('allowlist')));
});

test('bad manifests are rejected with specific errors', () => {
  const cases: [Partial<PluginManifest>, string][] = [
    [{ manifestVersion: '0.0.9' }, 'manifestVersion'],
    [{ id: 'Not Dotted' }, 'id'],
    [{ sdkRange: '>=9.9.9 <10.0.0' }, 'sdkRange'],
    [{ client: { entrypoint: 'http://evil/x.js', integrity: `sha256-${'b'.repeat(64)}` } }, 'entrypoint'],
    [{ client: { entrypoint: './client.js', integrity: 'md5-nope' } }, 'integrity'],
    [{ server: { moduleId: '', version: '0.1.0' } }, 'moduleId'],
    [{ players: { min: 0, max: 8 } }, 'players'],
    [{ capabilities: { rendering: 'canvas2d', transports: [], agentRoles: [] } as never }, 'capabilities'],
  ];
  for (const [over, expected] of cases) {
    const res = validateManifest(goodManifest(over), { sdkVersion: SDK_VERSION });
    assert.equal(res.ok, false, `expected rejection for ${JSON.stringify(over)}`);
    assert.ok(
      res.errors.some((e) => e.includes(expected)),
      `expected error mentioning ${expected}, got ${JSON.stringify(res.errors)}`,
    );
  }
  assert.equal(validateManifest(null).ok, false);
  assert.equal(validateManifest('nope').ok, false);
});

test('integrity hash of a real bundle validates against sha256 form', () => {
  const bundle = 'console.log("hi")';
  const hash = createHash('sha256').update(bundle).digest('hex');
  const res = validateManifest(goodManifest({ client: { entrypoint: './client.js', integrity: `sha256-${hash}` } }));
  assert.equal(res.ok, true);
});

// -- lifecycle (SDK-001) -----------------------------------------------------
test('publication validation requires homepage Game Card copy; legacy loading remains compatible', () => {
  assert.equal(validateManifest(goodManifest()).ok, true);
  const missing = validateManifest(goodManifest(), { requireGameCard: true });
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some(error => error.includes('title')));
  assert.ok(missing.errors.some(error => error.includes('description')));
  assert.equal(validateManifest(goodManifest({ title: 'Movement', description: 'Move together in a shared arena.' }), { requireGameCard: true }).ok, true);
  assert.equal(validateManifest(goodManifest({ title: ' ', description: 'Move together.' }), { requireGameCard: true }).ok, false);
});

// -- publication gate: what every added game must declare --------------------

function publishable(overrides: Partial<PluginManifest> = {}): PluginManifest {
  return goodManifest({
    title: 'Movement Arena',
    description: 'Move together in a shared arena.',
    tests: { gameplay: 'movement', unit: 'games/movement/dist/test/movement.test.js', players: 2 },
    ...overrides,
  });
}

test('publication gate requires a declared gameplay and unit suite', () => {
  assert.equal(validateManifest(publishable(), { requirePublication: true }).ok, true);

  const noTests = validateManifest(publishable({ tests: undefined }), { requirePublication: true });
  assert.equal(noTests.ok, false);
  assert.ok(noTests.errors.some(error => error.includes('tests must be an object')));

  const badSelector = validateManifest(publishable({ tests: { gameplay: 'Movement Arena', unit: 'games/x/dist/test/x.test.js' } }), { requirePublication: true });
  assert.equal(badSelector.ok, false);
  assert.ok(badSelector.errors.some(error => error.includes('tests.gameplay')));

  const escapingUnit = validateManifest(publishable({ tests: { gameplay: 'movement', unit: '../../etc/passwd' } }), { requirePublication: true });
  assert.equal(escapingUnit.ok, false);
  assert.ok(escapingUnit.errors.some(error => error.includes('tests.unit')));

  const soloGameplay = validateManifest(publishable({ tests: { gameplay: 'movement', unit: 'games/x/dist/test/x.test.js', players: 1 } }), { requirePublication: true });
  assert.equal(soloGameplay.ok, false);
});

test('publication gate rejects capabilities the platform does not implement', () => {
  const phantom = validateManifest(
    publishable({ capabilities: { rendering: ['canvas2d'], transports: ['authoritative-ws', 'p2p-webrtc-demo'], agentRoles: ['player'] } }),
    { requirePublication: true },
  );
  assert.equal(phantom.ok, false);
  assert.ok(phantom.errors.some(error => error.includes('p2p-webrtc-demo')));

  const unknownRendering = validateManifest(
    publishable({ capabilities: { rendering: ['holograph'], transports: ['authoritative-ws'], agentRoles: ['player'] } }),
    { requirePublication: true },
  );
  assert.equal(unknownRendering.ok, false);
});

test('a declared transport set must include authoritative-ws at every gate', () => {
  const clientAuthority = validateManifest(
    goodManifest({ capabilities: { rendering: ['dom'], transports: ['p2p-webrtc-demo'], agentRoles: ['player'] } }),
  );
  assert.equal(clientAuthority.ok, false);
  assert.ok(clientAuthority.errors.some(error => error.includes('authoritative-ws')));
});

test('a malformed tests block fails even without the publication gate', () => {
  const bad = validateManifest(goodManifest({ tests: { gameplay: 'OK', unit: '' } as never }));
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some(error => error.startsWith('tests.')));
});

class FakePlugin implements GamePlugin {
  calls: string[] = [];
  async initialize(): Promise<void> {
    this.calls.push('initialize');
  }
  async start(): Promise<void> {
    this.calls.push('start');
  }
  async pause(): Promise<void> {
    this.calls.push('pause');
  }
  async resume(): Promise<void> {
    this.calls.push('resume');
  }
  async stop(): Promise<void> {
    this.calls.push('stop');
  }
  async dispose(): Promise<void> {
    this.calls.push('dispose');
  }
}

function fakeMount(): HTMLElement {
  return { id: 'mount' } as unknown as HTMLElement;
}

function makeHost() {
  const transport = new LoopbackTransport(async (env) => ({
    protocol: 'play.session',
    protocolVersion: '0.1.0',
    type: 'game.action.receipt',
    messageId: 'msg_r',
    sessionId: 'ses_1',
    payload: { actionId: (env.payload as { actionId: string }).actionId, status: 'accepted', revision: 1, gameInstanceId: 'gin_1' },
  }));
  const bridge = new AuthoritativeActionBridge('ses_1', 'gin_1', transport);
  return new PluginHost('ses_1', () => 'gin_1', fakeMount(), bridge);
}

test('load runs initialize then start; pause/resume tracked', async () => {
  const host = makeHost();
  const plugin = new FakePlugin();
  await host.load(plugin, goodManifest());
  assert.deepEqual(plugin.calls, ['initialize', 'start']);
  assert.equal(host.state, 'running');
  await host.pause();
  assert.equal(host.state, 'paused');
  await host.resume();
  assert.equal(host.state, 'running');
  await host.stop('switch');
  assert.deepEqual(plugin.calls, ['initialize', 'start', 'pause', 'resume', 'stop', 'dispose']);
});

test('dispose is idempotent', async () => {
  const host = makeHost();
  const plugin = new FakePlugin();
  await host.load(plugin, goodManifest());
  await host.dispose();
  await host.dispose();
  await host.dispose();
  assert.equal(plugin.calls.filter((c) => c === 'dispose').length, 1);
  assert.equal(host.state, 'disposed');
});

test('load rejects invalid manifest before touching the plugin', async () => {
  const host = makeHost();
  const plugin = new FakePlugin();
  await assert.rejects(() => host.load(plugin, goodManifest({ id: 'BAD' })), SdkError);
  assert.deepEqual(plugin.calls, []);
});

test('stop then dispose does not double-dispose', async () => {
  const host = makeHost();
  const plugin = new FakePlugin();
  await host.load(plugin, goodManifest());
  await host.stop('session-end');
  await host.dispose();
  assert.equal(plugin.calls.filter((c) => c === 'dispose').length, 1);
});

// -- action bridge (SDK-002) --------------------------------------------------

test('bridge wraps actions in the frozen envelope and returns receipts', async () => {
  let seen: Envelope | undefined;
  const transport = new LoopbackTransport(async (env) => {
    seen = env;
    return {
      protocol: 'play.session',
      protocolVersion: '0.1.0',
      type: 'game.action.receipt',
      messageId: 'msg_r',
      sessionId: 'ses_1',
      payload: { actionId: (env.payload as { actionId: string }).actionId, status: 'accepted', revision: 7, gameInstanceId: 'gin_1' },
    };
  });
  const bridge = new AuthoritativeActionBridge('ses_1', 'gin_1', transport);
  const receipt = await bridge.submit({ type: 'move', payload: { dx: 1, dy: 0 } });
  assert.equal(receipt.status, 'accepted');
  assert.equal(receipt.revision, 7);
  assert.equal(seen?.type, 'game.action.submit');
  assert.equal((seen?.payload as { gameInstanceId: string }).gameInstanceId, 'gin_1');
});

test('bridge rejects mismatched replies', async () => {
  const transport = new LoopbackTransport(async () => ({
    protocol: 'play.session',
    protocolVersion: '0.1.0',
    type: 'session.error',
    messageId: 'msg_e',
    sessionId: 'ses_1',
    payload: { code: 'unauthorized', message: 'nope', retryable: false },
  }));
  const bridge = new AuthoritativeActionBridge('ses_1', 'gin_1', transport);
  const receipt = await bridge.submit({ type: 'move', payload: {} });
  assert.equal(receipt.status, 'rejected');
  assert.equal(receipt.error?.code, 'bridge_mismatch');
});

test('plugin context exposes sessionId, instance, submitAction and snapshots', async () => {
  const host = makeHost();
  let capturedCtx: { sessionId: string; gameInstanceId: string } | undefined;
  const plugin: GamePlugin = {
    async initialize(ctx) {
      capturedCtx = { sessionId: ctx.sessionId, gameInstanceId: ctx.gameInstanceId };
      const receipt = await ctx.submitAction({ actionId: 'act_1', type: 'move', payload: { dx: 1, dy: 0 } });
      assert.equal(receipt.status, 'accepted');
      const snap = await ctx.getSnapshot();
      assert.equal(snap.gameInstanceId, 'gin_1');
      const off = ctx.onSnapshot(() => {});
      off();
    },
    async start() {},
    async pause() {},
    async resume() {},
    async stop() {},
    async dispose() {},
  };
  await host.load(plugin, goodManifest());
  assert.deepEqual(capturedCtx, { sessionId: 'ses_1', gameInstanceId: 'gin_1' });
});