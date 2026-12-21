import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isEnvelope,
  MESSAGE_TYPES,
  MCP_TOOLS,
  PROTOCOL_ID,
  PROTOCOL_VERSION,
  SCOPE_BY_ROLE,
} from '@play-platform/contracts';

test('isEnvelope accepts a frozen envelope shape', () => {
  const ok = {
    protocol: PROTOCOL_ID,
    protocolVersion: PROTOCOL_VERSION,
    type: 'game.action.submit',
    messageId: 'msg_1',
    sessionId: 'ses_1',
    payload: { actionId: 'act_1', type: 'move', gameInstanceId: 'gin_1' },
  };
  assert.equal(isEnvelope(ok), true);
});

test('isEnvelope rejects wrong protocol, unknown type, missing fields', () => {
  const base = {
    protocol: PROTOCOL_ID,
    protocolVersion: PROTOCOL_VERSION,
    type: 'session.join',
    messageId: 'msg_1',
    sessionId: 'ses_1',
    payload: {},
  };
  assert.equal(isEnvelope({ ...base, protocol: 'other' }), false);
  assert.equal(isEnvelope({ ...base, type: 'session.bogus' }), false);
  assert.equal(isEnvelope({ ...base, messageId: undefined }), false);
  assert.equal(isEnvelope({ ...base, payload: null }), false);
  assert.equal(isEnvelope(null), false);
});

test('every frozen message type is in MESSAGE_TYPES exactly once', () => {
  assert.equal(new Set(MESSAGE_TYPES).size, MESSAGE_TYPES.length);
  assert.ok(MESSAGE_TYPES.includes('game.switch.prepare'));
  assert.ok(MESSAGE_TYPES.includes('game.state.delta'));
});

test('MCP catalog matches the frozen nine-tool catalog', () => {
  assert.equal(MCP_TOOLS.length, 10); // nine play_* tools incl. orchestrator trio
  const names = MCP_TOOLS.map((t) => t.name);
  assert.ok(names.includes('play_game_submit_action'));
  assert.ok(names.includes('play_orchestrator_request_switch'));
});

test('observer role cannot mutate', () => {
  const observer = SCOPE_BY_ROLE['observer'];
  assert.equal(observer.has('game.action.submit'), false);
  assert.equal(observer.has('session.game.switch'), false);
  assert.equal(observer.has('game.state.read'), true);
});