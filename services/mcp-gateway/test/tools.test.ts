import test from 'node:test';
import assert from 'node:assert/strict';
import { MCP_TOOLS, SCOPE_BY_ROLE, type McpToolName } from '@play-platform/contracts';
import { TOOL_DEFINITIONS, callTool, ToolError, type BridgeParticipant, type PlatformBridge } from '../src/tools.js';

function participant(role: 'host' | 'player' | 'observer', kind: 'human' | 'agent' = 'agent'): BridgeParticipant {
  return {
    participantId: 'par_agent_1',
    sessionId: 'ses_1',
    role,
    kind,
    scopes: SCOPE_BY_ROLE[role],
  };
}

function fakeBridge(overrides: Partial<PlatformBridge> = {}): PlatformBridge {
  return {
    async getSession(sid) {
      return sid === 'ses_1' ? { sessionId: 'ses_1', mediaRoomId: 'room_1', currentGameId: 'org.play.movement', gameInstanceId: 'gin_1' } : undefined;
    },
    async joinAsAgent(sid, invite) {
      if (invite !== 'valid-invite') throw new ToolError('unauthorized', 'Invalid invite.');
      return { participantId: 'par_agent_new', sessionId: sid, role: 'observer', kind: 'agent', scopes: SCOPE_BY_ROLE['observer'] };
    },
    async leave() {},
    async listGames() {
      return [{ id: 'org.play.movement', version: '0.1.0', agentRoles: ['player', 'observer'] }];
    },
    async getCapabilities() {
      return { actions: [{ type: 'move', schema: { dx: 'number', dy: 'number' } }] };
    },
    async getState(_sid, since) {
      return { gameInstanceId: 'gin_1', revision: 5, state: { players: {} }, ...(since !== undefined ? { sinceRevision: since } : {}) };
    },
    async submitAction(input) {
      if (input.actionType === 'move') return { status: 'accepted', revision: 6 };
      return { status: 'rejected', error: { code: 'unknown_action_type', message: 'nope', retryable: false } };
    },
    async sendMessage(_sid, _p, message) {
      return { delivered: true, echo: message };
    },
    async proposeEvent() {
      return { proposed: true };
    },
    async requestSwitch(_sid, p, target) {
      // Mirrors SessionManager: only host-role participants may switch;
      // non-host agents need host approval, which scope check already
      // excluded (only host role carries session.game.switch).
      if (p.role !== 'host') return { requested: false, error: 'host_approval_required' };
      return { requested: true, target };
    },
    ...overrides,
  };
}

// -- catalog shape (MCP-001) --------------------------------------------------

test('tool catalog matches the frozen play.tools/0.1.0 names', () => {
  const frozen = MCP_TOOLS.map((t) => t.name).sort();
  const defined = TOOL_DEFINITIONS.map((t) => t.name).sort();
  assert.deepEqual(defined, frozen);
});

test('every tool publishes a JSON Schema inputSchema', () => {
  for (const def of TOOL_DEFINITIONS) {
    assert.equal(def.inputSchema['type'], 'object', def.name);
    assert.ok(typeof def.inputSchema['properties'] === 'object', def.name);
    assert.ok(Array.isArray(def.inputSchema['required']), def.name);
  }
  const action = TOOL_DEFINITIONS.find((t) => t.name === 'play_game_submit_action')!;
  assert.deepEqual((action.inputSchema['required'] as string[]).sort(), ['actionId', 'actionType', 'gameInstanceId', 'payload', 'sessionId']);
});

// -- scope enforcement (MCP-002) ----------------------------------------------

test('player agent can submit an action through the bridge', async () => {
  const bridge = fakeBridge();
  const res = (await callTool(bridge, 'play_game_submit_action', {
    sessionId: 'ses_1',
    gameInstanceId: 'gin_1',
    actionId: 'act_1',
    actionType: 'move',
    payload: { dx: 1, dy: 0 },
  }, participant('player'))) as { status: string };
  assert.equal(res.status, 'accepted');
});

test('observer is denied mutations', async () => {
  const bridge = fakeBridge();
  await assert.rejects(
    () =>
      callTool(bridge, 'play_game_submit_action', {
        sessionId: 'ses_1',
        gameInstanceId: 'gin_1',
        actionId: 'act_1',
        actionType: 'move',
        payload: {},
      }, participant('observer')),
    (e: unknown) => e instanceof ToolError && e.code === 'scope_denied',
  );
  // Observer may still read state.
  const state = await callTool(bridge, 'play_game_get_state', { sessionId: 'ses_1' }, participant('observer'));
  assert.ok(state);
});

test('player agent cannot even reach the switch tool (scope denied)', async () => {
  const bridge = fakeBridge();
  // Players lack session.game.switch entirely: the denial happens at scope
  // check, before any bridge call. Host approval is the only path forward.
  await assert.rejects(
    () =>
      callTool(bridge, 'play_orchestrator_request_switch', {
        sessionId: 'ses_1',
        targetGameId: 'org.play.movement.alt',
        reason: 'next round',
      }, participant('player')),
    (e: unknown) => e instanceof ToolError && e.code === 'scope_denied',
  );
});

test('host-kind agent without switch scope is denied; host with scope proceeds', async () => {
  const bridge = fakeBridge();
  // An agent joined as observer has no switch scope.
  await assert.rejects(
    () =>
      callTool(bridge, 'play_orchestrator_request_switch', {
        sessionId: 'ses_1',
        targetGameId: 'org.play.movement.alt',
        reason: 'next round',
      }, participant('observer')),
    (e: unknown) => e instanceof ToolError && e.code === 'scope_denied',
  );
  // A host participant (human or agent with host scope) may request.
  const res = (await callTool(bridge, 'play_orchestrator_request_switch', {
    sessionId: 'ses_1',
    targetGameId: 'org.play.movement.alt',
    reason: 'next round',
  }, participant('host', 'agent'))) as { requested: boolean };
  assert.equal(res.requested, true);
});

test('host agent switch request goes through', async () => {
  const bridge = fakeBridge();
  const res = (await callTool(bridge, 'play_orchestrator_request_switch', {
    sessionId: 'ses_1',
    targetGameId: 'org.play.movement.alt',
    reason: 'next round',
  }, participant('host', 'human'))) as { requested: boolean };
  assert.equal(res.requested, true);
});

test('invalid arguments are rejected with issue detail', async () => {
  const bridge = fakeBridge();
  await assert.rejects(
    () => callTool(bridge, 'play_game_submit_action', { sessionId: 'ses_1' }, participant('player')),
    (e: unknown) => e instanceof ToolError && e.code === 'invalid_arguments',
  );
});

test('session join requires an invite token; leave works', async () => {
  const bridge = fakeBridge();
  await assert.rejects(
    () => callTool(bridge, 'play_session_join', { sessionId: 'ses_1' }, participant('player')),
    ToolError,
  );
  const joined = (await callTool(bridge, 'play_session_join', { sessionId: 'ses_1', inviteToken: 'valid-invite' }, participant('player'))) as { role: string };
  assert.equal(joined.role, 'observer');
  const left = (await callTool(bridge, 'play_session_leave', { sessionId: 'ses_1' }, participant('player'))) as { left: boolean };
  assert.equal(left.left, true);
});

test('unknown game action type surfaces rejection, not tool crash', async () => {
  const bridge = fakeBridge();
  const res = (await callTool(bridge, 'play_game_submit_action', {
    sessionId: 'ses_1',
    gameInstanceId: 'gin_1',
    actionId: 'act_2',
    actionType: 'dance',
    payload: {},
  }, participant('player'))) as { status: string; error?: { code: string } };
  assert.equal(res.status, 'rejected');
  assert.equal(res.error?.code, 'unknown_action_type');
});