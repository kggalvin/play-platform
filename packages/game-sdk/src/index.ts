/**
 * Browser-side plugin SDK (SDK-001/SDK-002). Manifest validation, plugin
 * lifecycle host with idempotent dispose, and the authoritative action
 * bridge that carries actions/receipts over the frozen WS envelope.
 *
 * The bridge transport is injected so the SDK stays testable without a
 * browser and the shell can wire it to its live WebSocket.
 */
import {
  validateGameCard,
  validateGameTests,
  GAME_AGENT_ROLES,
  GAME_RENDERING_MODES,
  GAME_TRANSPORTS,
  MANIFEST_VERSION,
  REQUIRED_GAME_TRANSPORT,
  SDK_RANGE_V01,
  type ActionReceipt,
  type Envelope,
  type GameAction,
  type GameContext,
  type GameInstanceId,
  type GamePlugin,
  type GameSnapshot,
  type PluginManifest,
  type SessionId,
} from '@play-platform/contracts';

export { SDK_VERSION } from './version.js';

export function gameClientUrl(manifest: Pick<PluginManifest, 'client'>, baseUrl: string): string {
  const url = new URL(manifest.client.entrypoint, baseUrl);
  url.searchParams.set('v', manifest.client.integrity);
  return url.href;
}

// ---------------------------------------------------------------------------
// Manifest validation
// ---------------------------------------------------------------------------
export interface ManifestValidationResult {
  ok: boolean;
  errors: string[];
}

/**
 * Gates applied on top of the always-checked manifest schema.
 *
 * `requirePublication` is the gate every added game must pass: homepage card
 * copy, a declared Playwright gameplay selector and runtime unit suite, and
 * capability values drawn from the platform's implemented vocabulary. Loading
 * an already-trusted plugin in the browser uses the bare schema so older
 * instances keep running across an SDK upgrade.
 */
export interface ManifestValidationOptions {
  sdkVersion?: string;
  allowlistedIds?: ReadonlySet<string>;
  requireGameCard?: boolean;
  requireTests?: boolean;
  requirePublication?: boolean;
}

const ID_RE = /^[a-z0-9]+(\.[a-z0-9-]+)+$/;

/** Very small semver compare for the supported ">=a.b.c <x.y.z" range form. */
function satisfiesSdkRange(range: string, version: string): boolean {
  // Supports the frozen form ">=lo <hi" only.
  const m = /^>=(\d+)\.(\d+)\.(\d+)\s+<(\d+)\.(\d+)\.(\d+)$/.exec(range);
  if (!m) return false;
  const parts = m.slice(1).map((p) => Number(p)) as [number, number, number, number, number, number];
  const v = version.split('.').map(Number) as [number, number, number];
  const lo: [number, number, number] = [parts[0], parts[1], parts[2]];
  const hi: [number, number, number] = [parts[3], parts[4], parts[5]];
  const cmp = (a: number[], b: number[]) => (a[0]! !== b[0]! ? a[0]! - b[0]! : a[1]! !== b[1]! ? a[1]! - b[1]! : a[2]! - b[2]!);
  return cmp(v, lo) >= 0 && cmp(v, hi) < 0;
}

export function validateManifest(manifest: unknown, opts: ManifestValidationOptions = {}): ManifestValidationResult {
  const errors: string[] = [];
  const sdkVersion = opts.sdkVersion ?? '0.1.0';
  const requireGameCard = opts.requireGameCard || opts.requirePublication;
  const requireTests = opts.requireTests || opts.requirePublication;

  if (typeof manifest !== 'object' || manifest === null) {
    return { ok: false, errors: ['manifest is not an object'] };
  }
  const m = manifest as Record<string, unknown>;
  if (requireGameCard) errors.push(...validateGameCard(manifest).errors);
  if (requireTests || m['tests'] !== undefined) errors.push(...validateGameTests(m['tests']).errors);

  if (m['manifestVersion'] !== MANIFEST_VERSION) errors.push(`manifestVersion must be ${MANIFEST_VERSION}`);
  if (typeof m['id'] !== 'string' || !ID_RE.test(m['id'])) errors.push('id must be a dotted lowercase identifier');
  if (opts.allowlistedIds && typeof m['id'] === 'string' && !opts.allowlistedIds.has(m['id'])) {
    errors.push(`id ${m['id']} is not in the registry allowlist`);
  }
  if (typeof m['version'] !== 'string' || !/^\d+\.\d+\.\d+$/.test(m['version'])) errors.push('version must be semver');
  if (typeof m['sdkRange'] !== 'string' || !satisfiesSdkRange(m['sdkRange'] ?? '', sdkVersion)) {
    errors.push(`sdkRange does not admit sdk ${sdkVersion}`);
  }

  const client = m['client'] as Record<string, unknown> | undefined;
  if (!client || typeof client['entrypoint'] !== 'string' || !client['entrypoint'].startsWith('./')) {
    errors.push('client.entrypoint must be a relative ./path');
  }
  if (!client || typeof client['integrity'] !== 'string' || !/^sha256-[0-9a-f]{64}$/.test(client['integrity'])) {
    errors.push('client.integrity must be sha256-<64 hex>');
  }

  const server = m['server'] as Record<string, unknown> | undefined;
  if (!server || typeof server['moduleId'] !== 'string' || !ID_RE.test(server['moduleId'])) {
    errors.push('server.moduleId must be a dotted lowercase identifier');
  }

  const players = m['players'] as Record<string, unknown> | undefined;
  if (!players || typeof players['min'] !== 'number' || typeof players['max'] !== 'number' || players['min'] < 1 || players['max'] < players['min']) {
    errors.push('players must satisfy 1 <= min <= max');
  }

  const caps = m['capabilities'] as Record<string, unknown> | undefined;
  for (const key of ['rendering', 'transports', 'agentRoles']) {
    if (!caps || !Array.isArray(caps[key]) || (caps[key] as unknown[]).some((v) => typeof v !== 'string')) {
      errors.push(`capabilities.${key} must be a string array`);
    }
  }
  // The platform is authoritative-server only; a game that does not say so is
  // misdeclared regardless of which gate is running.
  const transports = Array.isArray(caps?.['transports']) ? (caps!['transports'] as unknown[]) : [];
  if (transports.length > 0 && !transports.includes(REQUIRED_GAME_TRANSPORT)) {
    errors.push(`capabilities.transports must include ${REQUIRED_GAME_TRANSPORT}`);
  }
  if (opts.requirePublication && caps) {
    const vocabularies = [
      ['rendering', GAME_RENDERING_MODES],
      ['transports', GAME_TRANSPORTS],
      ['agentRoles', GAME_AGENT_ROLES],
    ] as const;
    for (const [key, allowed] of vocabularies) {
      const values = Array.isArray(caps[key]) ? (caps[key] as unknown[]) : [];
      if (values.length === 0) errors.push(`capabilities.${key} must declare at least one value`);
      for (const value of values) {
        if (typeof value === 'string' && !(allowed as readonly string[]).includes(value)) {
          errors.push(`capabilities.${key} value ${value} is not implemented by the platform (allowed: ${allowed.join(', ')})`);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// Action bridge (SDK-002)
// ---------------------------------------------------------------------------
export interface ActionBridgeTransport {
  /** Send an action; resolves with the receipt for that actionId. */
  submit(env: Envelope): Promise<Envelope>;
}

export class AuthoritativeActionBridge {
  private seq = 0;
  private pending = new Map<string, (env: Envelope) => void>();

  constructor(
    private readonly sessionId: SessionId,
    private readonly gameInstanceId: GameInstanceId,
    private readonly transport: ActionBridgeTransport,
  ) {}

  async submit(action: Omit<GameAction, 'actionId'> & { actionId?: string }): Promise<ActionReceipt> {
    const actionId = action.actionId ?? `act_${++this.seq}_${Math.random().toString(16).slice(2, 10)}`;
    const full: GameAction = { ...action, actionId };
    const env: Envelope = {
      protocol: 'play.session',
      protocolVersion: '0.1.0',
      type: 'game.action.submit',
      messageId: `msg_${++this.seq}`,
      sessionId: this.sessionId,
      payload: { ...full, gameInstanceId: this.gameInstanceId },
    };
    const reply = (await this.transport.submit(env)) as Extract<Envelope, { type: 'game.action.receipt' }>;
    if (reply.type !== 'game.action.receipt' || reply.payload.actionId !== actionId) {
      return { actionId, status: 'rejected', error: { code: 'bridge_mismatch', message: 'Unexpected bridge reply.', retryable: false } };
    }
    return reply.payload;
  }
}

// ---------------------------------------------------------------------------
// Lifecycle host (SDK-001): idempotent dispose, listener/timer cleanup
// ---------------------------------------------------------------------------
export type LifecycleState = 'idle' | 'initialized' | 'running' | 'paused' | 'stopped' | 'disposed';

export class PluginHost {
  state: LifecycleState = 'idle';
  private plugin?: GamePlugin;
  private unsubscribers: (() => void)[] = [];
  private snapshotListeners = new Set<(s: GameSnapshot) => void>();

  constructor(
    private readonly sessionId: SessionId,
    private readonly getGameInstanceId: () => GameInstanceId,
    private readonly mountElement: HTMLElement,
    private readonly bridge: AuthoritativeActionBridge,
    private readonly identity: { participantId?: string; role?: import('@play-platform/contracts').ParticipantRole; media?: import('@play-platform/contracts').GameMedia } = {},
  ) {}

  onSnapshot(fn: (s: GameSnapshot) => void): () => void {
    this.snapshotListeners.add(fn);
    return () => this.snapshotListeners.delete(fn);
  }

  /** Register external cleanup (e.g. event subscriptions) released on dispose. */
  addCleanup(fn: () => void): void {
    this.unsubscribers.push(fn);
  }

  /** Push a snapshot from the shell's WS fanout into plugins. */
  pushSnapshot(s: GameSnapshot): void {
    for (const fn of this.snapshotListeners) fn(s);
  }

  private ctx(): GameContext {
    const host = this;
    return {
      media: host.identity.media,
      participantId: host.identity.participantId,
      role: host.identity.role,
      get sessionId() {
        return host.sessionId;
      },
      get gameInstanceId() {
        return host.getGameInstanceId();
      },
      get mountElement() {
        return host.mountElement;
      },
      submitAction: (a: GameAction) => host.bridge.submit(a),
      getSnapshot: async () => {
        // Shell provides current snapshot via a listener seeded at mount; for
        // the SDK's own tests a synthetic zero-revision snapshot is used.
        return host.latestSnapshot ?? {
          gameInstanceId: host.getGameInstanceId(),
          revision: 0,
          state: null,
          serverTime: new Date().toISOString(),
        };
      },
      onSnapshot: (fn) => host.onSnapshot(fn),
    };
  }

  latestSnapshot?: GameSnapshot;

  async load(plugin: GamePlugin, manifest: PluginManifest): Promise<void> {
    const validation = validateManifest(manifest);
    if (!validation.ok) {
      throw new SdkError('manifest_invalid', validation.errors.join('; '));
    }
    this.plugin = plugin;
    await plugin.initialize(this.ctx());
    this.state = 'initialized';
    await plugin.start();
    this.state = 'running';
  }

  async pause(): Promise<void> {
    if (this.state !== 'running') return;
    await this.plugin!.pause();
    this.state = 'paused';
  }

  async resume(): Promise<void> {
    if (this.state !== 'paused') return;
    await this.plugin!.resume();
    this.state = 'running';
  }

  async stop(reason: 'switch' | 'session-end' | 'error'): Promise<void> {
    if (this.state === 'stopped' || this.state === 'disposed' || !this.plugin) return;
    await this.plugin.stop(reason);
    this.state = 'stopped';
    await this.dispose();
  }

  /** Idempotent: repeated dispose is a no-op and releases everything once. */
  async dispose(): Promise<void> {
    if (this.state === 'disposed') return;
    this.state = 'disposed';
    try {
      await this.plugin?.dispose();
    } finally {
      for (const un of this.unsubscribers) {
        try {
          un();
        } catch {
          // listener cleanup must not block disposal
        }
      }
      this.unsubscribers = [];
      this.snapshotListeners.clear();
      this.plugin = undefined;
    }
  }
}

export class SdkError extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = 'SdkError';
  }
}

/** In-memory transport for tests: routes envelopes through a handler. */
export class LoopbackTransport implements ActionBridgeTransport {
  constructor(private readonly handler: (env: Envelope) => Promise<Envelope> | Envelope) {}
  async submit(env: Envelope): Promise<Envelope> {
    return this.handler(env);
  }
}

export type { GameAction, GameContext, GamePlugin, GameSnapshot, PluginManifest };