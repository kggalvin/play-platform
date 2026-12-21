/**
 * play.session WebSocket endpoint. Validates envelope shape (frozen
 * contract), authenticates via participant token, enforces per-connection
 * rate limits, and routes to SessionManager. Unknown message types get
 * session.error.
 */
import { WebSocketServer, type WebSocket } from 'ws';
import type { Server } from 'node:http';
import {
  isEnvelope,
  type Envelope,
  type PluginManifest,
  SESSION_ERROR_CODES as SE,
} from '@play-platform/contracts';
import { SessionManager, ManagerError } from './manager.js';
import { newId, type EphemeralStore, type ParticipantRecord } from './store.js';

const RATE_LIMIT_PER_SEC = 60;

export interface WsServerDeps {
  manager: SessionManager;
  ephemeral: EphemeralStore;
  getSessionInfo(sessionId: string): Promise<{ mediaRoomId: string; gameInstanceId: string } | undefined>;
  getManifestForSession(sessionId: string): Promise<PluginManifest | undefined>;
  getParticipant(sessionId: string, participantId: string): Promise<ParticipantRecord | undefined>;
}

export interface WsServerHandle {
  close(): Promise<void>;
  sockets(): WebSocket[];
}

export function attachWsServer(server: Server, deps: WsServerDeps): WsServerHandle {
  const wss = new WebSocketServer({ server, path: '/ws' });
  const allSockets = new Set<WebSocket>();

  wss.on('connection', (ws) => {
    allSockets.add(ws);
    let sessionId: string | undefined;
    let participant: ParticipantRecord | undefined;

    const send = (env: Envelope) => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(env));
    };
    const error = (code: string, message: string, retryable = false, sid?: string) =>
      send({
        protocol: 'play.session',
        protocolVersion: '0.1.0',
        type: 'session.error',
        messageId: newId('msg'),
        sessionId: sid ?? sessionId ?? '',
        payload: { code, message, retryable },
      });

    ws.on('message', async (raw) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(raw));
      } catch {
        return error(SE.malformedEnvelope, 'Frame is not valid JSON.');
      }
      if (!isEnvelope(parsed)) {
        return error(SE.malformedEnvelope, 'Frame does not match the frozen play.session envelope.');
      }
      const env = parsed as Envelope;
      if (participant && participant.sessionId !== env.sessionId) {
        return error(SE.unauthorized, 'Connection belongs to another session.');
      }
      sessionId = env.sessionId;

      const ok = await deps.ephemeral.hitRateLimit(`ws:${sessionId}`, RATE_LIMIT_PER_SEC, 1000);
      if (!ok) return error(SE.rateLimited, 'Rate limit exceeded.', true);

      try {
        await route(env, send);
      } catch (err) {
        if (err instanceof ManagerError) return error(err.code, err.message, err.retryable);
        return error(SE.internal, 'Internal error.');
      }
    });

    ws.on('close', () => {
      allSockets.delete(ws);
      if (sessionId && participant) deps.ephemeral.unregisterConnection(sessionId, participant!.participantId);
    });

    async function route(env: Envelope, send: (e: Envelope) => void): Promise<void> {
      const { manager } = deps;
      const sid = env.sessionId;

      switch (env.type) {
        case 'session.join': {
          const joined = await manager.join(sid, {
            token: env.payload.participantToken,
            ...(env.payload.requestedRole ? { requestedRole: env.payload.requestedRole } : {}),
            ...(env.payload.persona !== undefined ? { persona: env.payload.persona } : {}),
            kind: 'human',
          });
          participant = await deps.getParticipant(sid, joined.participantId);
          if (!participant) throw new ManagerError(SE.unauthorized, 'Joined participant missing.', false);
          deps.ephemeral.registerConnection(sid, participant.participantId, (d) => ws.send(d));
          const info = await deps.getSessionInfo(sid);
          if (!info) throw new ManagerError(SE.sessionNotFound, 'Session not found.', false);
          const media = await manager.mediaDescriptor(sid, participant.participantId);
          const manifest = await deps.getManifestForSession(sid);
          send({
            protocol: 'play.session',
            protocolVersion: '0.1.0',
            type: 'session.joined',
            messageId: newId('msg'),
            sessionId: sid,
            payload: {
              participantId: participant.participantId,
              mediaRoomId: info.mediaRoomId,
              mediaToken: media.mediaToken,
              mediaUrl: media.mediaUrl,
              iceServers: media.iceServers,
              gameInstanceId: info.gameInstanceId,
              gameManifest: manifest ?? (null as unknown as PluginManifest),
              role: participant.role,
              revision: 0,
            },
          });
          await manager.participantsChanged(sid);
          send(await manager.snapshot(sid, undefined, participant));
          return;
        }
        case 'session.resume': {
          const token = env.payload.participantToken;
          if (!token) throw new ManagerError(SE.unauthorized, 'Resume requires participantToken.', false);
          const p = await manager.authenticate(sid, token);
          if (!p) throw new ManagerError(SE.unauthorized, 'Resume token invalid or revoked.', false);
          participant = p;
          deps.ephemeral.registerConnection(sid, p.participantId, (d) => ws.send(d));
          send(await manager.snapshot(sid, env.payload.lastRevision, participant));
          return;
        }
        case 'game.action.submit': {
          if (!participant) throw new ManagerError(SE.unauthorized, 'Join the session first.', false);
          const { receipt } = await manager.submitAction(sid, participant, env.payload.gameInstanceId, {
            actionId: env.payload.actionId,
            type: env.payload.type,
            payload: env.payload.payload,
            ...(env.payload.expectedRevision !== undefined ? { expectedRevision: env.payload.expectedRevision } : {}),
          });
          send({
            protocol: 'play.session',
            protocolVersion: '0.1.0',
            type: 'game.action.receipt',
            messageId: newId('msg'),
            sessionId: sid,
            payload: { ...receipt, gameInstanceId: env.payload.gameInstanceId },
          });
          return;
        }
        case 'game.switch.request': {
          if (!participant) throw new ManagerError(SE.unauthorized, 'Join the session first.', false);
          send(await manager.requestSwitch(sid, participant, env.payload.targetGameId));
          return;
        }
        case 'game.switch.commit': {
          if (!participant) throw new ManagerError(SE.unauthorized, 'Join the session first.', false);
          send(await manager.commitSwitch(sid, env.payload.switchEpoch));
          return;
        }
        case 'game.switch.abort': {
          if (!participant) throw new ManagerError(SE.unauthorized, 'Join the session first.', false);
          send(await manager.abortSwitch(sid, env.payload.switchEpoch, env.payload.reason));
          return;
        }
        default: {
          error(SE.unknownMessageType, `Unsupported message type for clients: ${env.type}`);
        }
      }
    }
  });

  return {
    close: () =>
      new Promise((resolve) => {
        for (const s of allSockets) s.terminate();
        wss.close(() => resolve());
      }),
    sockets: () => [...allSockets],
  };
}