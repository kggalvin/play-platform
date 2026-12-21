/**
 * End-to-end smoke test (INT-001 slice): boot the real HTTP+WS server, create
 * a session over REST, join two "browsers" over WS, submit actions, switch
 * games, and verify media-room persistence and epoch fencing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import {
  type Envelope,
  isEnvelope,
  type PluginManifest,
  SESSION_ERROR_CODES as SE,
} from '@play-platform/contracts';
import { GameCatalog } from '../src/catalog.js';
import { SessionManager } from '../src/manager.js';
import { MemoryDurableStore, MemoryEphemeralStore } from '../src/store.js';
import { attachWsServer, type WsServerHandle } from '../src/ws-server.js';
import type { ServiceConfig } from '../src/manager.js';

const config: ServiceConfig = {
  livekitUrl: 'wss://livekit.test.invalid',
  livekitApiKey: 'apikey',
  livekitApiSecret: 'apisecret',
  turnAuthSecret: 'turnsecret',
  turnHost: 'turn.test.invalid',
  stunUrls: ['stun:stun.test.invalid:3478'],
  publicBaseUrl: 'https://play.test.invalid',
  defaultGameId: 'org.play.movement',
};

interface Harness {
  manager: SessionManager;
  http: Server;
  ws: WsServerHandle;
  baseUrl: string;
  close(): Promise<void>;
}

/** Minimal REST surface shared with src/server.ts (subset used by tests). */
function restHandler(durable: MemoryDurableStore, manager: SessionManager) {
  return async (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse): Promise<void> => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    if (url.pathname === '/api/session' && req.method === 'POST') {
      const created = await manager.createSession();
      res.writeHead(201, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          sessionId: created.session.sessionId,
          mediaRoomId: created.session.mediaRoomId,
          gameInstanceId: created.session.gameInstanceId,
          hostToken: created.host.token,
          inviteToken: created.inviteToken,
        }),
      );
      return;
    }
    const inviteJoin = /^\/api\/session\/([^/]+)\/join$/.exec(url.pathname);
    if (inviteJoin && req.method === 'POST') {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { inviteToken?: string };
      if (!body.inviteToken) {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'invite_token_required' }));
        return;
      }
      try {
        const joined = await manager.join(inviteJoin[1]!, { inviteToken: body.inviteToken, kind: 'human' });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ participantId: joined.participantId, role: joined.role, token: joined.token }));
      } catch {
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'unauthorized' }));
      }
      return;
    }
    const sessionMatch = /^\/api\/session\/([^/]+)$/.exec(url.pathname);
    if (sessionMatch && req.method === 'GET') {
      const info = await durable.getSession(sessionMatch[1]!);
      if (!info) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'session_not_found' }));
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ mediaRoomId: info.mediaRoomId, currentGameId: info.currentGameId, gameInstanceId: info.gameInstanceId }));
      return;
    }
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'not_found' }));
  };
}

async function boot(): Promise<Harness> {
  const durable = new MemoryDurableStore();
  const ephemeral = new MemoryEphemeralStore();
  const catalog = GameCatalog.default();
  const manager = new SessionManager({ durable, ephemeral, catalog, config });
  // A request handler is required: without one, fetch() requests never get a
  // response and the client hangs forever.
  const http = createServer((req, res) => {
    void restHandler(durable, manager)(req, res).catch(() => {
      res.writeHead(500);
      res.end();
    });
  });
  const handle = attachWsServer(http, {
    manager,
    ephemeral,
    getSessionInfo: async (sid) => {
      const s = await durable.getSession(sid);
      return s ? { mediaRoomId: s.mediaRoomId, gameInstanceId: s.gameInstanceId } : undefined;
    },
    getManifestForSession: async (sid) => {
      const s = await durable.getSession(sid);
      return s ? catalog.get(s.currentGameId)?.manifest : undefined;
    },
    getParticipant: async (_sid, pid) => durable.getParticipant(pid),
  });
  // Keep sockets alive until explicitly closed: http.close() alone waits for
  // idle connections and would hang the test run.
  http.keepAliveTimeout = 0;
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  const port = (http.address() as AddressInfo).port;
  return {
    manager,
    http,
    ws: handle,
    baseUrl: `http://127.0.0.1:${port}`,
    close: async () => {
      // terminate() destroys open WS connections; close() alone can hang.
      await handle.close();
      await manager.shutdown();
      http.closeAllConnections?.();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    },
  };
}

class BrowserClient {
  readonly received: Envelope[] = [];
  private socket?: WebSocket;

  constructor(private readonly wsBase: string) {}

  async connectAndJoin(sessionId: string, token: string): Promise<Envelope> {
    this.socket = new WebSocket(`${this.wsBase}/ws`);
    await new Promise<void>((resolve, reject) => {
      this.socket!.once('open', () => resolve());
      this.socket!.once('error', reject);
    });
    this.socket.on('message', (raw) => {
      const parsed: unknown = JSON.parse(String(raw));
      if (isEnvelope(parsed)) this.received.push(parsed as Envelope);
    });
    this.send({
      protocol: 'play.session',
      protocolVersion: '0.1.0',
      type: 'session.join',
      messageId: 'msg_join_1',
      sessionId,
      payload: { participantToken: token },
    });
    return this.waitFor('session.joined');
  }

  send(env: Envelope): void {
    this.socket!.send(JSON.stringify(env));
  }

  async waitFor(type: Envelope['type'], timeoutMs = 3000, matches: (env: Envelope) => boolean = () => true): Promise<Envelope> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const found = this.received.find((e) => e.type === type && matches(e));
      if (found) return found;
      if (Date.now() > deadline) throw new Error(`timed out waiting for ${type}; got ${this.received.map((e) => e.type).join(',')}`);
      await new Promise((r) => setTimeout(r, 20));
    }
  }

  close(): void {
    this.socket?.close();
  }
}

test('vertical slice: create, two browsers join, act, switch, media persists', async (t) => {
  const h = await boot();
  t.after(() => h.close());

  // 1. Create session over REST.
  const res = await fetch(`${h.baseUrl}/api/session`, { method: 'POST' });
  assert.equal(res.status, 201);
  const created = (await res.json()) as { sessionId: string; hostToken: string; inviteToken: string; mediaRoomId: string; gameInstanceId: string };
  assert.match(created.sessionId, /^ses_/);

  // 2. Browser A joins with the host token.
  const wsBase = h.baseUrl.replace('http', 'ws');
  const a = new BrowserClient(wsBase);
  const joinedA = await a.connectAndJoin(created.sessionId, created.hostToken);
  assert.equal(joinedA.type, 'session.joined');
  const infoA = joinedA.payload as Extract<Envelope, { type: 'session.joined' }>['payload'];
  assert.equal(infoA.mediaRoomId, created.mediaRoomId);
  assert.equal(infoA.role, 'host');
  assert.ok(infoA.mediaToken.split('.').length === 3, 'scoped media JWT');
  assert.ok(infoA.iceServers.some((s) => s.urls.some((u) => u.startsWith('turn:'))), 'TURN in ICE');

  // 3. Browser B joins with the invite token via REST then WS.
  const joinRes = await fetch(`${h.baseUrl}/api/session/${created.sessionId}/join`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ inviteToken: created.inviteToken }),
  });
  assert.equal(joinRes.status, 200);
  const inviteJoin = (await joinRes.json()) as { token: string; role: string };
  assert.equal(inviteJoin.role, 'player');
  const b = new BrowserClient(wsBase);
  const joinedB = await b.connectAndJoin(created.sessionId, inviteJoin.token);
  assert.equal((joinedB.payload as { role: string }).role, 'player');

  // 4. Both see the initial snapshot.
  const snapA = await a.waitFor('game.state.snapshot');
  assert.equal(snapA.type, 'game.state.snapshot');

  // 5. A submits a move; both receive the delta + receipt.
  const gameInstanceId = infoA.gameInstanceId;
  a.send({
    protocol: 'play.session',
    protocolVersion: '0.1.0',
    type: 'game.action.submit',
    messageId: 'msg_act_1',
    sessionId: created.sessionId,
    payload: { actionId: 'act_e2e_1', type: 'move', payload: { dx: 2, dy: 1 }, gameInstanceId },
  });
  const receipt = await a.waitFor('game.action.receipt');
  assert.equal((receipt.payload as { status: string }).status, 'accepted');
  await b.waitFor('game.state.delta');

  // 6. Host switches game; media room stays, instance changes, epoch fences.
  a.send({
    protocol: 'play.session',
    protocolVersion: '0.1.0',
    type: 'game.switch.request',
    messageId: 'msg_switch_1',
    sessionId: created.sessionId,
    payload: { targetGameId: 'org.little-games.graphogram' },
  });
  await a.waitFor('game.switch.prepare');
  const commit = await a.waitFor('game.switch.commit');
  const commitPayload = commit.payload as { gameInstanceId: string; switchEpoch: number };
  assert.notEqual(commitPayload.gameInstanceId, gameInstanceId);

  // Old-instance action is fenced with session.error.
  a.send({
    protocol: 'play.session',
    protocolVersion: '0.1.0',
    type: 'game.action.submit',
    messageId: 'msg_act_fenced',
    sessionId: created.sessionId,
    payload: { actionId: 'act_fenced', type: 'move', payload: { dx: 1, dy: 0 }, gameInstanceId },
  });
  const err = await a.waitFor('session.error');
  assert.equal((err.payload as { code: string }).code, SE.epochFenced);

  // New instance accepts actions.
  a.send({
    protocol: 'play.session',
    protocolVersion: '0.1.0',
    type: 'game.action.submit',
    messageId: 'msg_act_new',
    sessionId: created.sessionId,
    payload: { actionId: 'act_new_1', type: 'move', payload: { dx: 1, dy: 1 }, gameInstanceId: commitPayload.gameInstanceId },
  });
  const receipt2 = await a.waitFor('game.action.receipt', 3000,
    env => env.type === 'game.action.receipt' && env.payload.actionId === 'act_new_1');
  assert.equal((receipt2.payload as { status: string }).status, 'accepted');
  const graphDelta = await b.waitFor('game.state.delta', 3000,
    env => env.type === 'game.state.delta' && env.payload.gameInstanceId === commitPayload.gameInstanceId);
  assert.equal(graphDelta.type, 'game.state.delta');
  if (graphDelta.type === 'game.state.delta') {
    const state = graphDelta.payload.delta as { players: Record<string, { dx: number; dy: number }>; links: unknown[] };
    assert.deepEqual(state.players[infoA.participantId], { dx: 1, dy: 1 });
    assert.deepEqual(state.links, []);
  }

  // 7. Media room id never changed across the switch.
  const info2 = await fetch(`${h.baseUrl}/api/session/${created.sessionId}`).then((r) => r.json()) as { mediaRoomId: string };
  assert.equal(info2.mediaRoomId, created.mediaRoomId);

  a.close();
  b.close();
});

test('malformed and unknown envelopes get session.error, not a crash', async (t) => {
  const h = await boot();
  t.after(() => h.close());
  const res = await fetch(`${h.baseUrl}/api/session`, { method: 'POST' });
  const created = (await res.json()) as { sessionId: string; hostToken: string };
  const wsBase = h.baseUrl.replace('http', 'ws');
  const ws = new WebSocket(`${wsBase}/ws`);
  await new Promise<void>((resolve) => ws.once('open', () => resolve()));

  const errors: Envelope[] = [];
  ws.on('message', (raw) => {
    const parsed: unknown = JSON.parse(String(raw));
    if (isEnvelope(parsed) && parsed.type === 'session.error') errors.push(parsed as Envelope);
  });

  ws.send('not json');
  ws.send(JSON.stringify({ hello: 'world' }));
  await new Promise((r) => setTimeout(r, 150));
  assert.ok(errors.length >= 2, `expected malformed-envelope errors, got ${errors.length}`);
  assert.ok(errors.every((e) => (e.payload as { code: string }).code === SE.malformedEnvelope));
  ws.close();
});