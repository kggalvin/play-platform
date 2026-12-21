/**
 * Agent chat surface (ADR-007). The upstream model is faked so these tests
 * assert what the gateway itself guarantees: scope-filtered tool exposure,
 * real tool execution against the bridge, and bounded loops.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ChatService, toolsForParticipant } from '../src/chat.js';
import type { BridgeParticipant, PlatformBridge } from '../src/tools.js';

function participant(scopes: string[], role: 'host' | 'player' | 'observer' = 'player'): BridgeParticipant {
  return { participantId: 'par_agent', sessionId: 'ses_1', role, kind: 'agent', scopes: new Set(scopes) };
}

function bridge(overrides: Partial<PlatformBridge> = {}): PlatformBridge {
  return {
    async getSession() { return { sessionId: 'ses_1', mediaRoomId: 'room_1', currentGameId: 'org.play.movement', gameInstanceId: 'gin_1' }; },
    async joinAsAgent() { throw new Error('not used'); },
    async leave() {},
    async listGames() { return [{ id: 'org.play.movement', version: '0.1.0', agentRoles: ['player'] }]; },
    async getCapabilities() { return {}; },
    async getState() { return { revision: 3 }; },
    async submitAction() { return { status: 'accepted' as const, revision: 4 }; },
    async sendMessage() { return { delivered: true }; },
    async proposeEvent() { return { proposed: true }; },
    async requestSwitch() { return { requested: true }; },
    ...overrides,
  };
}

/** Queues canned upstream completions, recording what the gateway sent. */
function fakeUpstream(responses: unknown[]): { fetchImpl: typeof fetch; requests: Record<string, unknown>[] } {
  const requests: Record<string, unknown>[] = [];
  let index = 0;
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)) as Record<string, unknown>);
    const body = responses[Math.min(index++, responses.length - 1)];
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { fetchImpl, requests };
}

function assistantToolCall(name: string, args: unknown) {
  return { choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: 'call_1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }] };
}

const finalAnswer = { choices: [{ message: { role: 'assistant', content: 'Done.' } }] };

test('tools are filtered to the scopes the token carries', () => {
  const player = toolsForParticipant(participant(['session.read', 'game.action.submit']));
  const names = player.map((t) => t.function.name);
  assert.ok(names.includes('play_game_submit_action'));
  assert.ok(!names.includes('play_admin_register_game'), 'players must not see admin tools');
  assert.ok(!names.includes('play_dm_broadcast'), 'players must not see dungeon-master tools');

  const operator = toolsForParticipant(participant(['game.admin', 'game.dm.broadcast'], 'host'));
  const operatorNames = operator.map((t) => t.function.name);
  assert.ok(operatorNames.includes('play_admin_create_game'));
  assert.ok(operatorNames.includes('play_dm_broadcast'));
});

test('a tool call is executed against the bridge and fed back to the model', async () => {
  let submitted: unknown;
  const { fetchImpl, requests } = fakeUpstream([assistantToolCall('play_game_submit_action', {
    sessionId: 'ses_1', gameInstanceId: 'gin_1', actionId: 'act_1', actionType: 'move', payload: { dx: 1 },
  }), finalAnswer]);
  const chat = new ChatService({ baseUrl: 'http://upstream', apiKey: 'k', defaultModel: 'test-model', fetchImpl });

  const result = await chat.complete({
    bridge: bridge({ async submitAction(input) { submitted = input; return { status: 'accepted', revision: 4 }; } }),
    participant: participant(['game.action.submit']),
    body: { messages: [{ role: 'user', content: 'move right' }] },
  });

  assert.equal(result.status, 200);
  assert.deepEqual((result.body['play_platform'] as { tools_executed: unknown[] }).tools_executed, [{ tool: 'play_game_submit_action', ok: true }]);
  assert.equal((submitted as { actionType: string }).actionType, 'move');
  // The tool result must reach the model on the following round.
  const followUp = requests[1]!['messages'] as { role: string; content?: string }[];
  assert.equal(followUp.at(-1)!.role, 'tool');
  assert.match(String(followUp.at(-1)!.content), /accepted/);
});

test('a denied scope is reported to the model instead of escalating', async () => {
  const { fetchImpl } = fakeUpstream([assistantToolCall('play_admin_register_game', { directory: 'word-circle' }), finalAnswer]);
  const chat = new ChatService({ baseUrl: 'http://upstream', apiKey: 'k', defaultModel: 'test-model', fetchImpl });

  const result = await chat.complete({
    bridge: bridge(),
    participant: participant(['game.action.submit']),
    body: { messages: [{ role: 'user', content: 'publish it' }] },
  });

  assert.equal(result.status, 200);
  assert.deepEqual((result.body['play_platform'] as { tools_executed: { tool: string; ok: boolean }[] }).tools_executed, [{ tool: 'play_admin_register_game', ok: false }]);
});

test('the tool loop is bounded', async () => {
  const { fetchImpl } = fakeUpstream([assistantToolCall('play_game_get_state', { sessionId: 'ses_1' })]);
  const chat = new ChatService({ baseUrl: 'http://upstream', apiKey: 'k', defaultModel: 'test-model', maxToolRounds: 2, fetchImpl });

  const result = await chat.complete({
    bridge: bridge(),
    participant: participant(['game.state.read']),
    body: { messages: [{ role: 'user', content: 'loop forever' }] },
  });

  assert.equal(result.status, 409);
  assert.equal((result.body['error'] as { type: string }).type, 'tool_loop_exhausted');
});

test('streaming and unknown models are refused explicitly', async () => {
  const { fetchImpl } = fakeUpstream([finalAnswer]);
  const chat = new ChatService({ baseUrl: 'http://upstream', apiKey: 'k', defaultModel: 'test-model', models: ['test-model'], fetchImpl });

  const streamed = await chat.complete({ bridge: bridge(), participant: participant(['session.read']), body: { messages: [{ role: 'user', content: 'hi' }], stream: true } });
  assert.equal(streamed.status, 400);

  const unknown = await chat.complete({ bridge: bridge(), participant: participant(['session.read']), body: { model: 'nope', messages: [{ role: 'user', content: 'hi' }] } });
  assert.equal(unknown.status, 404);

  const empty = await chat.complete({ bridge: bridge(), participant: participant(['session.read']), body: { messages: [] } });
  assert.equal(empty.status, 400);
});

test('client-owned tool calls are returned unexecuted', async () => {
  const { fetchImpl } = fakeUpstream([{
    choices: [{ message: { role: 'assistant', content: null, tool_calls: [
      { id: 'call_1', type: 'function', function: { name: 'play_game_get_state', arguments: '{"sessionId":"ses_1"}' } },
      { id: 'call_2', type: 'function', function: { name: 'client_lookup', arguments: '{}' } },
    ] } }],
  }, finalAnswer]);
  const chat = new ChatService({ baseUrl: 'http://upstream', apiKey: 'k', defaultModel: 'test-model', fetchImpl });

  const result = await chat.complete({
    bridge: bridge(),
    participant: participant(['game.state.read']),
    body: { messages: [{ role: 'user', content: 'check' }], tools: [{ type: 'function', function: { name: 'client_lookup', description: 'client side', parameters: {} } }] },
  });

  assert.equal(result.status, 200);
  assert.deepEqual((result.body['play_platform'] as { unhandled_tool_calls: string[] }).unhandled_tool_calls, ['client_lookup']);
});
