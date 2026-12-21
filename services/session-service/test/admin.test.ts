/**
 * Operator administration surface tests (ADR-010): session listing, status,
 * kick, and DM notices behind the operator credential.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { AddressInfo } from 'node:net';
import type { Envelope } from '@play-platform/contracts';
import { GameCatalog } from '../src/catalog.js';
import { createAdminHandler } from '../src/admin.js';
import { SessionManager } from '../src/manager.js';
import { MemoryDurableStore, MemoryEphemeralStore, newId } from '../src/store.js';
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

const OPERATOR_TOKEN = 'op-test-token';

interface Harness {
  baseUrl: string;
  manager: SessionManager;
  ephemeral: MemoryEphemeralStore;
  /** Frames fanned out to registered connections during the test. */
  frames: string[];
  close(): Promise<void>;
}

async function boot(operatorToken: string | undefined = OPERATOR_TOKEN): Promise<Harness> {
  const durable = new MemoryDurableStore();
  const ephemeral = new MemoryEphemeralStore();
  const manager = new SessionManager({ durable, ephemeral, catalog: GameCatalog.default(), config });
  const handleAdmin = createAdminHandler({
    operatorToken, durable, ephemeral, manager, newMessageId: () => newId('msg'),
  });
  // A request handler is required: without one, fetch() requests never get a
  // response and the client hangs forever.
  const http: Server = createServer((req, res) => {
    void handleAdmin(req, res).then(claimed => {
      if (!claimed) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'not_found' }));
      }
    }).catch(() => {
      if (!res.headersSent) {
        res.writeHead(500, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'admin_failed' }));
      }
    });
  });
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  const port = (http.address() as AddressInfo).port;
  const frames: string[] = [];
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    manager,
    ephemeral,
    frames,
    close: async () => {
      await manager.shutdown();
      http.closeAllConnections?.();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    },
  };
}

function authed(url: string, token: string | undefined = OPERATOR_TOKEN, init: RequestInit = {}): RequestInit {
  return {
    ...init,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers ?? {}) },
  };
}

test('admin routes reject missing and wrong credentials, and disable cleanly', async context => {
  const h = await boot();
  context.after(() => h.close());

  const noToken = await fetch(`${h.baseUrl}/api/admin/sessions`);
  assert.equal(noToken.status, 401);
  const wrongToken = await fetch(`${h.baseUrl}/api/admin/sessions`, authed(h.baseUrl, 'wrong'));
  assert.equal(wrongToken.status, 401);
});

test('administration reports disabled when no operator credential is configured', async context => {
  // The operator token is read from the environment at module load, so this
  // case only applies to a freshly booted process without one; the handler
  // contract is verified directly here.
  const durable = new MemoryDurableStore();
  const ephemeral = new MemoryEphemeralStore();
  const handleAdmin = createAdminHandler({
    operatorToken: undefined, durable, ephemeral,
    manager: new SessionManager({ durable, ephemeral, catalog: GameCatalog.default(), config }),
    newMessageId: () => newId('msg'),
  });
  let status = 0;
  let body = '';
  const fakeRes = {
    writeHead(code: number) { status = code; return fakeRes; },
    end(chunk?: string) { body = chunk ?? ''; return fakeRes; },
    headersSent: true,
  } as unknown as import('node:http').ServerResponse;
  const req = { url: '/api/admin/sessions', method: 'GET', headers: {} } as unknown as import('node:http').IncomingMessage;
  await handleAdmin(req, fakeRes);
  assert.equal(status, 503);
  assert.equal(JSON.parse(body).error, 'administration_disabled');
});

test('GET /api/admin/sessions lists every session with participant counts', async context => {
  const h = await boot();
  context.after(() => h.close());
  const a = await h.manager.createSession();
  const b = await h.manager.createSession();
  await h.manager.join(a.session.sessionId, { inviteToken: a.inviteToken });

  const res = await fetch(`${h.baseUrl}/api/admin/sessions`, authed(h.baseUrl));
  assert.equal(res.status, 200);
  const body = await res.json() as { sessions: { sessionId: string; currentGameId: string; participants: number }[] };
  assert.equal(body.sessions.length, 2);
  const rowA = body.sessions.find(s => s.sessionId === a.session.sessionId)!;
  const rowB = body.sessions.find(s => s.sessionId === b.session.sessionId)!;
  assert.equal(rowA.participants, 2); // host + one joiner
  assert.equal(rowB.participants, 1);
  assert.ok(rowA.currentGameId.startsWith('org.play.'));
});

test('GET /api/admin/session/:id reports status; unknown sessions 404', async context => {
  const h = await boot();
  context.after(() => h.close());
  const created = await h.manager.createSession();
  const guest = await h.manager.join(created.session.sessionId, {
    inviteToken: created.inviteToken,
    persona: { displayName: 'Tester', icon: '🎭' },
  });

  const res = await fetch(`${h.baseUrl}/api/admin/session/${created.session.sessionId}`, authed(h.baseUrl));
  assert.equal(res.status, 200);
  const body = await res.json() as {
    sessionId: string; mediaRoomId: string; hostParticipantId: string;
    participants: { participantId: string; role: string; kind: string; persona?: unknown }[];
  };
  assert.equal(body.sessionId, created.session.sessionId);
  assert.equal(body.mediaRoomId, created.session.mediaRoomId);
  assert.equal(body.hostParticipantId, created.host.participantId);
  const guestRow = body.participants.find(p => p.participantId === guest.participantId)!;
  assert.deepEqual(guestRow.persona, { displayName: 'Tester', icon: '🎭' });

  const missing = await fetch(`${h.baseUrl}/api/admin/session/ses_nope`, authed(h.baseUrl));
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error, 'session_not_found');
});

test('POST kick revokes the participant and refuses the host', async context => {
  const h = await boot();
  context.after(() => h.close());
  const created = await h.manager.createSession();
  const sid = created.session.sessionId;
  const guest = await h.manager.join(sid, { inviteToken: created.inviteToken });

  const kickHost = await fetch(`${h.baseUrl}/api/admin/session/${sid}/kick`, authed(h.baseUrl, undefined, {
    method: 'POST',
    body: JSON.stringify({ participantId: created.host.participantId }),
  }));
  assert.equal(kickHost.status, 409);
  assert.equal((await kickHost.json()).error, 'cannot_kick_host');

  const kickGuest = await fetch(`${h.baseUrl}/api/admin/session/${sid}/kick`, authed(h.baseUrl, undefined, {
    method: 'POST',
    body: JSON.stringify({ participantId: guest.participantId }),
  }));
  assert.equal(kickGuest.status, 200);
  assert.equal((await kickGuest.json()).kicked, true);
  // The kicked participant can no longer rejoin: leave() removed the record.
  const status = await fetch(`${h.baseUrl}/api/admin/session/${sid}`, authed(h.baseUrl));
  const statusBody = await status.json() as { participants: { participantId: string }[] };
  assert.equal(statusBody.participants.some(p => p.participantId === guest.participantId), false);

  const kickMissing = await fetch(`${h.baseUrl}/api/admin/session/${sid}/kick`, authed(h.baseUrl, undefined, {
    method: 'POST',
    body: JSON.stringify({ participantId: 'par_ghost' }),
  }));
  assert.equal(kickMissing.status, 404);

  const badBody = await fetch(`${h.baseUrl}/api/admin/session/${sid}/kick`, authed(h.baseUrl, undefined, {
    method: 'POST',
    body: JSON.stringify({}),
  }));
  assert.equal(badBody.status, 400);
});

test('POST notice fans a DM notice envelope out to connected clients', async context => {
  const h = await boot();
  context.after(() => h.close());
  const created = await h.manager.createSession();
  const sid = created.session.sessionId;
  h.ephemeral.registerConnection(sid, created.host.participantId, data => h.frames.push(data));

  const res = await fetch(`${h.baseUrl}/api/admin/session/${sid}/notice`, authed(h.baseUrl, undefined, {
    method: 'POST',
    body: JSON.stringify({ kind: 'dm-broadcast', message: 'All aboard.', from: created.host.participantId }),
  }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).delivered, true);

  assert.equal(h.frames.length, 1);
  const envelope = JSON.parse(h.frames[0]!) as Envelope;
  assert.equal(envelope.type, 'session.notice');
  assert.equal(envelope.sessionId, sid);
  const notice = envelope.payload as { kind: string; from: string; message?: string };
  assert.equal(notice.kind, 'dm-broadcast');
  assert.equal(notice.from, created.host.participantId);
  assert.equal(notice.message, 'All aboard.');

  // Phase notices carry phase + optional note.
  const phase = await fetch(`${h.baseUrl}/api/admin/session/${sid}/notice`, authed(h.baseUrl, undefined, {
    method: 'POST',
    body: JSON.stringify({ kind: 'phase', phase: 'round-2', note: 'hold' }),
  }));
  assert.equal(phase.status, 200);
  const phaseEnvelope = JSON.parse(h.frames[1]!) as Envelope;
  const phasePayload = phaseEnvelope.payload as { kind: string; phase?: string; note?: string };
  assert.equal(phasePayload.phase, 'round-2');
  assert.equal(phasePayload.note, 'hold');

  // Validation: unknown kind, empty message, over-long phase.
  const badKind = await fetch(`${h.baseUrl}/api/admin/session/${sid}/notice`, authed(h.baseUrl, undefined, {
    method: 'POST',
    body: JSON.stringify({ kind: 'telepathy', message: 'hi' }),
  }));
  assert.equal(badKind.status, 400);
  const emptyMessage = await fetch(`${h.baseUrl}/api/admin/session/${sid}/notice`, authed(h.baseUrl, undefined, {
    method: 'POST',
    body: JSON.stringify({ kind: 'message', message: '   ' }),
  }));
  assert.equal(emptyMessage.status, 400);
  const longPhase = await fetch(`${h.baseUrl}/api/admin/session/${sid}/notice`, authed(h.baseUrl, undefined, {
    method: 'POST',
    body: JSON.stringify({ kind: 'phase', phase: 'x'.repeat(65) }),
  }));
  assert.equal(longPhase.status, 400);
});

test('admin routes enforce method discipline', async context => {
  const h = await boot();
  context.after(() => h.close());
  const created = await h.manager.createSession();

  const postToSessions = await fetch(`${h.baseUrl}/api/admin/sessions`, authed(h.baseUrl, undefined, { method: 'POST', body: '{}' }));
  assert.equal(postToSessions.status, 405);

  const getToKick = await fetch(`${h.baseUrl}/api/admin/session/${created.session.sessionId}/kick`, authed(h.baseUrl));
  assert.equal(getToKick.status, 405);

  const nonsense = await fetch(`${h.baseUrl}/api/admin/session/${created.session.sessionId}/warp`, authed(h.baseUrl));
  assert.equal(nonsense.status, 404);
});