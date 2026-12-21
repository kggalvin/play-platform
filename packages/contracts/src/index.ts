/**
 * Frozen v0.1 contracts. Source of truth per ADR-000. Do not change shapes
 * without an ADR and a protocol version bump.
 */

export const PROTOCOL_ID = 'play.session' as const;
export const PROTOCOL_VERSION = '0.1.0' as const;
export const TOOL_CATALOG = 'play.tools/0.1.0' as const;

// ---------------------------------------------------------------------------
// Identities (ADR-000)
// ---------------------------------------------------------------------------
export type SessionId = string; // ses_*
export type MediaRoomId = string; // room_*
export type GameInstanceId = string; // gin_*
export type ActionId = string; // act_*
export type ParticipantId = string; // par_*
export type MessageId = string; // msg_*

export type ActorKind = 'human' | 'agent';
export type ParticipantRole = 'host' | 'player' | 'observer';

// ---------------------------------------------------------------------------
// Plugin manifest
// ---------------------------------------------------------------------------
export const MANIFEST_VERSION = '0.1.0' as const;
export const SDK_RANGE_V01 = '>=0.1.0 <0.2.0';

export const GAME_CARD_TITLE_MAX = 80;
export const GAME_CARD_DESCRIPTION_MAX = 240;

export interface GameCardMetadata {
  title: string;
  description: string;
}

export function validateGameCard(value: unknown): { ok: boolean; errors: string[] } {
  if (typeof value !== 'object' || value === null) return { ok: false, errors: ['Game Card metadata must be an object'] };
  const card = value as Record<string, unknown>;
  const errors: string[] = [];
  for (const [field, limit] of [['title', GAME_CARD_TITLE_MAX], ['description', GAME_CARD_DESCRIPTION_MAX]] as const) {
    const text = card[field];
    if (typeof text !== 'string' || text.trim().length === 0 || text.length > limit || /[\r\n]/.test(text)) {
      errors.push(`Game Card ${field} must be a nonblank single line of at most ${limit} characters`);
    }
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Capability vocabularies. These are closed sets, not free-form strings: a
 * published game declares only values the platform actually implements, so
 * registration rejects aspirational capabilities instead of advertising them
 * to agents and the homepage.
 */
export const GAME_RENDERING_MODES = ['dom', 'canvas2d', 'webgl'] as const;
export const GAME_TRANSPORTS = ['authoritative-ws'] as const;
export const GAME_AGENT_ROLES = ['player', 'observer', 'dungeon-master'] as const;
/** Every published game is authoritative-server; no client-authority transport exists. */
export const REQUIRED_GAME_TRANSPORT = 'authoritative-ws' as const;

export const GAME_TEST_SELECTOR_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Tests a game must ship before it can be published (ADR-009). The manifest
 * names them so the acceptance gate is discoverable from the catalog rather
 * than from tribal knowledge: `gameplay` is the Playwright selector accepted
 * by `npm run test:gameplay -- <selector>`, `unit` is the authoritative
 * runtime suite run by `npm test`.
 */
export interface GameTestsDeclaration {
  /** Playwright selector registered in scripts/native-gameplay.browser.mjs. */
  gameplay: string;
  /** Compiled node --test path for the runtime suite, relative to the repo root. */
  unit: string;
  /** Browser contexts the gameplay case drives. Two-player minimum. */
  players?: number;
}

export function validateGameTests(value: unknown): { ok: boolean; errors: string[] } {
  if (typeof value !== 'object' || value === null) {
    return { ok: false, errors: ['tests must be an object declaring gameplay and unit suites'] };
  }
  const tests = value as Record<string, unknown>;
  const errors: string[] = [];
  const gameplay = tests['gameplay'];
  if (typeof gameplay !== 'string' || !GAME_TEST_SELECTOR_RE.test(gameplay)) {
    errors.push('tests.gameplay must be a lowercase hyphenated Playwright selector');
  }
  const unit = tests['unit'];
  if (typeof unit !== 'string' || unit.trim().length === 0 || unit.startsWith('/') || unit.includes('..')) {
    errors.push('tests.unit must be a repo-relative path to the compiled runtime test');
  }
  const players = tests['players'];
  if (players !== undefined && (typeof players !== 'number' || !Number.isInteger(players) || players < 2)) {
    errors.push('tests.players must be an integer of at least 2 when present');
  }
  return { ok: errors.length === 0, errors };
}

export interface PluginManifest {
  manifestVersion: string;
  id: string;
  version: string;
  sdkRange: string;
  /** Cosmetic home-screen copy: display name and one-line description. */
  title?: string;
  description?: string;
  client: {
    entrypoint: string;
    integrity: string; // sha256-<hex>
  };
  server: {
    moduleId: string;
    version: string;
  };
  players: {
    min: number;
    max: number;
  };
  capabilities: {
    rendering: string[];
    transports: string[];
    agentRoles: string[];
  };
  /** Required for publication: the suites that gate this game's releases. */
  tests?: GameTestsDeclaration;
}

export type PublishedGameManifest = PluginManifest & GameCardMetadata & { tests: GameTestsDeclaration };

// ---------------------------------------------------------------------------
// Game plugin API (browser side)
// ---------------------------------------------------------------------------
export interface GameAction {
  actionId: ActionId;
  type: string;
  payload: unknown;
  expectedRevision?: number;
}

export interface ActionError {
  code: string;
  message: string;
  retryable: boolean;
}

export interface ActionReceipt {
  actionId: ActionId;
  status: 'accepted' | 'rejected';
  revision?: number;
  error?: ActionError;
}

export interface GameSnapshot {
  gameInstanceId: GameInstanceId;
  revision: number;
  state: unknown;
  serverTime: string;
}

export interface GameContext {
  readonly media?: GameMedia;
  readonly sessionId: SessionId;
  readonly gameInstanceId: GameInstanceId;
  readonly participantId?: ParticipantId;
  readonly role?: ParticipantRole;
  readonly mountElement: HTMLElement;
  submitAction(action: GameAction): Promise<ActionReceipt>;
  getSnapshot(): Promise<GameSnapshot>;
  onSnapshot(fn: (s: GameSnapshot) => void): () => void;
}

export interface GameMediaTrack {
  participantId: ParticipantId;
  track: MediaStreamTrack;
  local: boolean;
}

export interface GameMedia {
  tracks(): readonly GameMediaTrack[];
  onChange(listener: () => void): () => void;
  claimAudioPlayback?(): () => void;
}

export interface GamePlugin {
  initialize(ctx: GameContext): Promise<void>;
  start(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(reason: 'switch' | 'session-end' | 'error'): Promise<void>;
  dispose(): Promise<void>;
}

// ---------------------------------------------------------------------------
// Game runtime (server side)
// ---------------------------------------------------------------------------
export interface ActionContext {
  sessionId: SessionId;
  gameInstanceId: GameInstanceId;
  actorId: ParticipantId;
  actorKind: ActorKind;
  grantedScopes: ReadonlySet<string>;
}

export interface GameRuntime<S = unknown> {
  create(init: { sessionId: SessionId; gameInstanceId: GameInstanceId; seed: string }): Promise<S>;
  validateAction(a: GameAction, c: ActionContext, s: Readonly<S>): Promise<void>;
  applyAction(a: GameAction, c: ActionContext, s: Readonly<S>): Promise<S>;
  snapshot(s: Readonly<S>): Promise<unknown>;
  snapshotForPlayer?(s: Readonly<S>, actor: ActionContext): Promise<unknown>;
  restore(s: unknown): Promise<S>;
  advanceTime?(s: Readonly<S>): Promise<S | undefined>;
  shutdown(): Promise<void>;
}

/** Errors thrown by GameRuntime.validateAction carry a contract error code. */
export class RuntimeActionError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'RuntimeActionError';
  }
}

export const RUNTIME_ERROR_CODES = {
  unknownActionType: 'unknown_action_type',
  invalidPayload: 'invalid_payload',
  missingScope: 'missing_scope',
  staleRevision: 'stale_revision',
  crossSession: 'cross_session_action',
  gameNotRunning: 'game_not_running',
  instanceMismatch: 'instance_mismatch',
  internal: 'internal_error',
} as const;

// ---------------------------------------------------------------------------
// WebSocket envelope
// ---------------------------------------------------------------------------
export const MESSAGE_TYPES = [
  'session.join',
  'session.joined',
  'session.participants.changed',
  'session.resume',
  'game.switch.request',
  'game.switch.prepare',
  'game.switch.commit',
  'game.switch.abort',
  'game.action.submit',
  'game.action.receipt',
  'game.state.snapshot',
  'game.state.delta',
  'session.notice',
  'session.error',
] as const;
export type MessageType = (typeof MESSAGE_TYPES)[number];

/**
 * Out-of-band participant text. Agent chat and dungeon-master narration share
 * one envelope so the browser shell has a single rendering path and neither
 * can reach authoritative state.
 */
export const SESSION_NOTICE_KINDS = ['message', 'dm-broadcast', 'phase'] as const;
export type SessionNoticeKind = (typeof SESSION_NOTICE_KINDS)[number];
export const SESSION_NOTICE_MESSAGE_MAX = 4000;

export interface SessionNotice {
  kind: SessionNoticeKind;
  /** Authenticated sender; never taken from tool arguments. */
  from: ParticipantId;
  fromRole: ParticipantRole;
  message?: string;
  /** Narrative phase label set by a dungeon master. */
  phase?: string;
  note?: string;
  at: string;
}

export interface EnvelopeBase {
  protocol: typeof PROTOCOL_ID;
  protocolVersion: typeof PROTOCOL_VERSION;
  messageId: MessageId;
  sessionId: SessionId;
  timestamp?: string;
}

export type Envelope =
  | (EnvelopeBase & { type: 'session.join'; payload: { participantToken: string; requestedRole?: ParticipantRole; persona?: Persona } })
  | (EnvelopeBase & {
      type: 'session.joined';
      payload: {
        participantId: ParticipantId;
        mediaRoomId: MediaRoomId;
        mediaToken: string;
        mediaUrl?: string;
        iceServers: { urls: string[]; username?: string; credential?: string }[];
        gameInstanceId: GameInstanceId;
        gameManifest: PluginManifest;
        role: ParticipantRole;
        revision: number;
      };
    })
  | (EnvelopeBase & {
      type: 'session.participants.changed';
      payload: { participants: { participantId: ParticipantId; role: ParticipantRole; kind: ActorKind; persona?: Persona }[] };
    })
  | (EnvelopeBase & { type: 'session.resume'; payload: { participantToken: string; lastRevision?: number } })
  | (EnvelopeBase & { type: 'game.switch.request'; payload: { targetGameId: string; reason?: string } })
  | (EnvelopeBase & {
      type: 'game.switch.prepare';
      payload: { switchEpoch: number; targetGameId: string; preparedBy: ParticipantId };
    })
  | (EnvelopeBase & { type: 'game.switch.commit'; payload: { switchEpoch: number; gameInstanceId: GameInstanceId; revision: number } })
  | (EnvelopeBase & { type: 'game.switch.abort'; payload: { switchEpoch: number; reason: string } })
  | (EnvelopeBase & { type: 'game.action.submit'; payload: GameAction & { gameInstanceId: GameInstanceId } })
  | (EnvelopeBase & { type: 'game.action.receipt'; payload: ActionReceipt & { gameInstanceId: GameInstanceId } })
  | (EnvelopeBase & { type: 'game.state.snapshot'; payload: GameSnapshot })
  | (EnvelopeBase & { type: 'game.state.delta'; payload: { gameInstanceId: GameInstanceId; fromRevision: number; toRevision: number; delta: unknown } })
  | (EnvelopeBase & {
      /**
       * Out-of-band text and narrative control delivered to participants:
       * agent chat (`play_agent_send_message`) and dungeon-master broadcasts
       * and phase calls (`play_dm_broadcast`, `play_dm_set_phase`). Notices
       * never mutate authoritative game state; a DM that needs state change
       * submits an action or proposes an event like any other actor.
       */
      type: 'session.notice';
      payload: SessionNotice;
    })  | (EnvelopeBase & { type: 'session.error'; payload: { code: string; message: string; retryable: boolean } });
export const SESSION_ERROR_CODES = {
  unknownMessageType: 'unknown_message_type',
  malformedEnvelope: 'malformed_envelope',
  unauthorized: 'unauthorized',
  epochFenced: 'epoch_fenced',
  sessionNotFound: 'session_not_found',
  gameNotFound: 'game_not_found',
  switchNotAllowed: 'switch_not_allowed',
  rateLimited: 'rate_limited',
  internal: 'internal_error',
} as const;

/** Type guard: validates the frozen envelope shape at runtime. */
export function isEnvelope(value: unknown): value is Envelope {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  if (v['protocol'] !== PROTOCOL_ID || v['protocolVersion'] !== PROTOCOL_VERSION) return false;
  if (typeof v['type'] !== 'string' || !(MESSAGE_TYPES as readonly string[]).includes(v['type'])) return false;
  if (typeof v['messageId'] !== 'string' || typeof v['sessionId'] !== 'string') return false;
  if (typeof v['payload'] !== 'object' || v['payload'] === null) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Persona (login screen identity): display name + icon, shared across the
// session. v0.1: name is 1-32 chars; icon is a data: URL (emoji shortcodes
// render client-side, uploaded images are resized to <=128px PNG/JPEG in the
// browser before submit). Never authoritative for gameplay; cosmetic only.
// ---------------------------------------------------------------------------
export const PERSONA_MAX_NAME = 32;
export const PERSONA_MAX_ICON_BYTES = 8 * 1024; // data URL size cap after resize

export interface Persona {
  displayName: string;
  /** data: URL (image/*) or emoji shortcode like ":fox:"; empty = auto-generate. */
  icon: string;
}

export function validatePersona(input: unknown): { ok: true; persona: Persona } | { ok: false; error: string } {
  if (typeof input !== 'object' || input === null) return { ok: false, error: 'persona must be an object' };
  const p = input as Record<string, unknown>;
  const name = typeof p['displayName'] === 'string' ? p['displayName'].trim() : '';
  if (name.length < 1 || name.length > PERSONA_MAX_NAME) {
    return { ok: false, error: `displayName must be 1-${PERSONA_MAX_NAME} characters` };
  }
  const icon = typeof p['icon'] === 'string' ? p['icon'] : '';
  if (icon.length > 0) {
    // Accepted: data:image URL, :emoji_shortcode:, or a single literal
    // emoji/grapheme character (the picker stores the character itself).
    const isShortcode = /^:[a-z0-9_+-]+:$/.test(icon);
    const isLiteralEmoji = [...icon].length === 1;
    if (!icon.startsWith('data:image/') && !isShortcode && !isLiteralEmoji) {
      return { ok: false, error: 'icon must be a data:image URL, :emoji_shortcode:, or a single emoji' };
    }
    if (icon.length > PERSONA_MAX_ICON_BYTES) {
      return { ok: false, error: 'icon exceeds size limit' };
    }
  }
  return { ok: true, persona: { displayName: name, icon } };
}

// ---------------------------------------------------------------------------
// Switch epochs (contracts: "Switch epoch fences old actions")
// ---------------------------------------------------------------------------
export interface SwitchEpochState {
  current: number;
  pending?: { epoch: number; targetGameId: string; preparedBy: ParticipantId };
}

// ---------------------------------------------------------------------------
// MCP tool catalog play.tools/0.1.0 (names + scopes; schemas in gateway)
// ---------------------------------------------------------------------------
export const MCP_TOOLS = [
  { name: 'play_session_get', scope: 'session.read' },
  { name: 'play_session_join', scope: 'session.join' },
  { name: 'play_session_leave', scope: 'session.join' },
  { name: 'play_game_list', scope: 'game.catalog.read' },
  { name: 'play_game_get_capabilities', scope: 'game.rules.read' },
  { name: 'play_game_get_state', scope: 'game.state.read' },
  { name: 'play_game_submit_action', scope: 'game.action.submit' },
  { name: 'play_agent_send_message', scope: 'session.message.send' },
  { name: 'play_orchestrator_propose_event', scope: 'game.event.propose' },
  { name: 'play_orchestrator_request_switch', scope: 'session.game.switch' },
  // Game authoring and administration (operator-gated; see ADR-010).
  { name: 'play_admin_get_requirements', scope: 'game.admin' },
  { name: 'play_admin_create_game', scope: 'game.admin' },
  { name: 'play_admin_register_game', scope: 'game.admin' },
  { name: 'play_admin_reload_catalog', scope: 'game.admin' },
  { name: 'play_admin_list_sessions', scope: 'game.admin' },
  { name: 'play_admin_session_status', scope: 'game.admin' },
  { name: 'play_admin_kick_participant', scope: 'game.admin' },
  { name: 'play_dm_broadcast', scope: 'game.dm.broadcast' },
  { name: 'play_dm_set_phase', scope: 'game.dm.phase' },
] as const;
export type McpToolName = (typeof MCP_TOOLS)[number]['name'];

export const SCOPE_BY_ROLE: Record<ParticipantRole, ReadonlySet<string>> = {
  host: new Set(['session.read', 'session.join', 'game.catalog.read', 'game.rules.read', 'game.state.read', 'game.action.submit', 'session.message.send', 'game.event.propose', 'session.game.switch', 'game.dm.broadcast', 'game.dm.phase']),
  player: new Set(['session.read', 'session.join', 'game.catalog.read', 'game.rules.read', 'game.state.read', 'game.action.submit', 'session.message.send']),
  observer: new Set(['session.read', 'session.join', 'game.catalog.read', 'game.rules.read', 'game.state.read']),
};

/**
 * Operator scopes are granted only to MCP tokens carrying the operator
 * credential (GATEWAY/game-registration token), never to session participants.
 * Agents DM games they host; the platform never grants admin to players.
 */
export const OPERATOR_SCOPES: ReadonlySet<string> = new Set(['game.admin', 'game.dm.broadcast', 'game.dm.phase']);