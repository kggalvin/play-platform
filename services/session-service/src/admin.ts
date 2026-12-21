/**
 * Operator administration and dungeon-master surface (ADR-010).
 *
 * These routes exist so the MCP gateway can administer and narrate sessions
 * without inventing state of its own: every call lands on the same manager,
 * durable store and fanout that human clients use. Authorization is the
 * operator credential only; a participant token never reaches these routes,
 * and nothing here mutates authoritative game state. A dungeon master that
 * needs a state change submits an action or proposes an event like any
 * other actor.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { SESSION_NOTICE_KINDS, SESSION_NOTICE_MESSAGE_MAX, type Envelope, type SessionNotice, type SessionNoticeKind } from '@play-platform/contracts';
import { createOperatorTokenCheck } from './game-registration.js';
import type { DurableStore, EphemeralStore } from './store.js';
import type { SessionManager } from './manager.js';

const MAX_BODY_BYTES = 4096;
const PHASE_MAX = 64;
const NOTE_MAX = 500;

export interface AdminOptions {
  operatorToken?: string;
  durable: DurableStore;
  ephemeral: EphemeralStore;
  manager: SessionManager;
  newMessageId(): string;
}

async function readJsonBody(req: IncomingMessage): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).byteLength;
    if (size > MAX_BODY_BYTES) return { ok: false, status: 413, error: 'body_too_large' };
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return { ok: true, body: {} };
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { ok: false, status: 400, error: 'malformed_body' };
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: 'malformed_body' };
  }
}

/**
 * Returns an http handler that answers /api/admin/* and reports whether it
 * claimed the request, matching the registration handler's contract.
 */
export function createAdminHandler(options: AdminOptions) {
  const authorized = createOperatorTokenCheck(options.operatorToken);
  const configured = Boolean(options.operatorToken);

  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (!path.startsWith('/api/admin/')) return false;

    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    };

    if (!configured) { send(503, { error: 'administration_disabled' }); return true; }
    if (!authorized(req.headers.authorization ?? '')) { send(401, { error: 'unauthorized' }); return true; }

    if (path === '/api/admin/sessions') {
      if (req.method !== 'GET') { send(405, { error: 'method_not_allowed' }); return true; }
      const sessions = await options.durable.listSessions();
      const rows = await Promise.all(sessions.map(async (s) => ({
        sessionId: s.sessionId,
        currentGameId: s.currentGameId,
        gameInstanceId: s.gameInstanceId,
        switchEpoch: s.switchEpoch,
        participants: (await options.durable.listParticipants(s.sessionId)).length,
        createdAt: s.createdAt,
      })));
      send(200, { sessions: rows });
      return true;
    }

    const sessionMatch = /^\/api\/admin\/session\/([^/]+)(\/kick|\/notice)?$/.exec(path);
    if (!sessionMatch) { send(404, { error: 'not_found' }); return true; }
    const sessionId = sessionMatch[1]!;
    const action = sessionMatch[2];
    const session = await options.durable.getSession(sessionId);
    if (!session) { send(404, { error: 'session_not_found' }); return true; }

    if (!action && req.method === 'GET') {
      const participants = await options.durable.listParticipants(sessionId);
      send(200, {
        sessionId: session.sessionId,
        mediaRoomId: session.mediaRoomId,
        currentGameId: session.currentGameId,
        gameInstanceId: session.gameInstanceId,
        switchEpoch: session.switchEpoch,
        createdAt: session.createdAt,
        hostParticipantId: session.hostParticipantId,
        participants: participants.map((p) => ({
          participantId: p.participantId,
          role: p.role,
          kind: p.kind,
          ...(p.persona ? { persona: p.persona } : {}),
        })),
      });
      return true;
    }

    if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }); return true; }
    const parsedBody = await readJsonBody(req);
    if (!parsedBody.ok) { send(parsedBody.status, { error: parsedBody.error }); return true; }
    const body = parsedBody.body;

    if (action === '/kick') {
      const participantId = body['participantId'];
      if (typeof participantId !== 'string' || participantId.length === 0) { send(400, { error: 'participant_id_required' }); return true; }
      const participant = await options.durable.getParticipant(participantId);
      if (!participant || participant.sessionId !== sessionId) { send(404, { error: 'participant_not_found' }); return true; }
      // Revokes the token and drops the socket; the participant must be
      // re-invited to return. Host removal is refused: it would strand the
      // session with no one able to switch games or admit players.
      if (participant.participantId === session.hostParticipantId) { send(409, { error: 'cannot_kick_host' }); return true; }
      await options.manager.leave(sessionId, participantId);
      // Drop the record so status and participant lists reflect the kick.
      await options.durable.removeParticipant(participantId);
      await options.manager.participantsChanged(sessionId);
      send(200, { kicked: true, participantId });
      return true;
    }

    if (action === '/notice') {
      const kind = body['kind'];
      if (typeof kind !== 'string' || !(SESSION_NOTICE_KINDS as readonly string[]).includes(kind)) {
        send(400, { error: 'invalid_kind', allowed: SESSION_NOTICE_KINDS });
        return true;
      }
      const from = typeof body['from'] === 'string' ? body['from'] : session.hostParticipantId;
      const notice: SessionNotice = { kind: kind as SessionNoticeKind, from, fromRole: 'host', at: new Date().toISOString() };

      if (kind === 'phase') {
        const phase = body['phase'];
        if (typeof phase !== 'string' || phase.trim().length === 0 || phase.length > PHASE_MAX || /[\r\n]/.test(phase)) {
          send(400, { error: 'invalid_phase' });
          return true;
        }
        notice.phase = phase;
        const note = body['note'];
        if (note !== undefined) {
          if (typeof note !== 'string' || note.length > NOTE_MAX) { send(400, { error: 'invalid_note' }); return true; }
          notice.note = note;
        }
      } else {
        const message = body['message'];
        if (typeof message !== 'string' || message.trim().length === 0 || message.length > SESSION_NOTICE_MESSAGE_MAX) {
          send(400, { error: 'invalid_message', maxLength: SESSION_NOTICE_MESSAGE_MAX });
          return true;
        }
        notice.message = message;
      }

      const envelope: Envelope = {
        protocol: 'play.session',
        protocolVersion: '0.1.0',
        type: 'session.notice',
        messageId: options.newMessageId(),
        sessionId,
        payload: notice,
      };
      options.ephemeral.fanout(sessionId, JSON.stringify(envelope));
      send(200, { delivered: true, notice });
      return true;
    }

    send(404, { error: 'not_found' });
    return true;
  };
}
