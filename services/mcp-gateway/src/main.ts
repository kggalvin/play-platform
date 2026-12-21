/**
 * Gateway process entrypoint. The tool catalog is frozen; the bridge in
 * v0.1 standalone mode answers read-only tools from the static catalog and
 * denies session-bound tools until it is wired to the session service
 * (MCP-002 host integration). This keeps the /mcp endpoint live and
 * authenticated without inventing session state.
 */
import { startGateway } from './server.js';
import { TOOL_DEFINITIONS } from './tools.js';
import type { BridgeParticipant, PlatformBridge } from './tools.js';

const STANDALONE_DENIAL = 'Session-bound tools require the session service bridge (standalone gateway mode).';

/** Read-only bridge backed by the static catalog; mutations are denied. */
const standaloneBridge: PlatformBridge = {
  async getSession() {
    return undefined;
  },
  async joinAsAgent() {
    throw new Error(STANDALONE_DENIAL);
  },
  async leave() {},
  async listGames() {
    return TOOL_DEFINITIONS.length
      ? (await import('./catalog-data.js')).catalogGames()
      : [];
  },
  async getCapabilities() {
    return (await import('./catalog-data.js')).catalogCapabilities();
  },
  async getState() {
    throw new Error(STANDALONE_DENIAL);
  },
  async submitAction() {
    throw new Error(STANDALONE_DENIAL);
  },
  async sendMessage() {
    throw new Error(STANDALONE_DENIAL);
  },
  async proposeEvent() {
    throw new Error(STANDALONE_DENIAL);
  },
  async requestSwitch() {
    throw new Error(STANDALONE_DENIAL);
  },
};

/**
 * v0.1 auth: bearer tokens must match GATEWAY_API_TOKEN (agent) or
 * GAME_REGISTRATION_TOKEN (operator: adds game.admin + DM scopes per
 * ADR-010). Replace with session-service token verification when the
 * bridge wiring lands.
 */
async function authenticate(token: string): Promise<BridgeParticipant | null> {
  const expected = process.env['GATEWAY_API_TOKEN'];
  const operatorToken = process.env['GAME_REGISTRATION_TOKEN'];
  const isOperator = Boolean(operatorToken) && token === operatorToken;
  if (!isOperator && (!expected || token !== expected)) return null;
  const scopes = new Set(['session.read', 'game.catalog.read', 'game.rules.read', 'game.state.read', 'game.action.submit', 'session.message.send', 'game.event.propose', 'session.game.switch']);
  if (isOperator) {
    // Operator credential: admin and DM scopes (ADR-010 boundary).
    scopes.add('game.admin');
    scopes.add('game.dm.broadcast');
    scopes.add('game.dm.phase');
  }
  return {
    participantId: isOperator ? 'par_operator_agent' : 'par_gateway_agent',
    sessionId: '',
    role: 'observer',
    kind: 'agent',
    scopes,
  };
}

// TTS providers (ADR-008): configured from the environment. Adding a
// provider is a config entry here, not a code change in games/agents.
const { TtsRegistry, litellmProvider, elevenlabsProvider } = await import('./tts.js');
const tts = new TtsRegistry();
const LITELLM_BASE = process.env['LITELLM_BASE_URL'] ?? 'http://127.0.0.1:4200';
const LITELLM_TTS_KEY = process.env['LITELLM_TTS_API_KEY'] ?? '';
const LITELLM_TTS_MODEL = process.env['LITELLM_TTS_MODEL'] ?? 'openai/gpt-4o-mini-tts';
if (LITELLM_TTS_KEY) {
  tts.register(litellmProvider({ baseUrl: LITELLM_BASE, apiKey: LITELLM_TTS_KEY, model: LITELLM_TTS_MODEL }));
}
const ELEVEN_KEY = process.env['ELEVENLABS_API_KEY'] ?? '';
if (ELEVEN_KEY) {
  tts.register(elevenlabsProvider({ apiKey: ELEVEN_KEY }));
}

const stop = await startGateway({
  bridge: standaloneBridge,
  authenticate,
  port: Number(process.env['PORT'] ?? 8942),
  ...(tts.list().length > 0 ? { tts, ttsDefaultProvider: tts.list()[0]!.id } : {}),
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    void stop().then(() => process.exit(0));
  });
}