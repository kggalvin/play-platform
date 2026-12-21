/**
 * Browser session client: play.session WS envelope handling with reconnect +
 * resume (lastRevision tracking), and typed event subscription for the shell.
 */
import {
  type Envelope,
  type GameSnapshot,
  isEnvelope,
  type PluginManifest,
  PROTOCOL_ID,
  PROTOCOL_VERSION,
} from '@play-platform/contracts';

export interface SessionJoinedInfo {
  participantId: string;
  mediaRoomId: string;
  mediaToken: string;
  mediaUrl?: string;
  iceServers: { urls: string[]; username?: string; credential?: string }[];
  gameInstanceId: string;
  gameManifest: PluginManifest;
  role: 'host' | 'player' | 'observer';
}

export type SessionEvent =
  | { kind: 'joined'; info: SessionJoinedInfo }
  | { kind: 'participants'; participants: { participantId: string; role: string; kind: string; persona?: import('@play-platform/contracts').Persona }[] }
  | { kind: 'snapshot'; snapshot: GameSnapshot }
  | { kind: 'delta'; gameInstanceId: string; fromRevision: number; toRevision: number; delta: unknown }
  | { kind: 'switchPrepare'; epoch: number; targetGameId: string }
  | { kind: 'switchCommit'; epoch: number; gameInstanceId: string; revision: number }
  | { kind: 'switchAbort'; epoch: number; reason: string }
  | { kind: 'receipt'; actionId: string; status: 'accepted' | 'rejected'; revision?: number; error?: { code: string; message: string; retryable: boolean } }
  | { kind: 'error'; code: string; message: string; retryable: boolean; fatal?: boolean }
  | { kind: 'status'; online: boolean };

export class SessionClient {
  participantId?: string;
  role?: SessionJoinedInfo['role'];
  private ws?: WebSocket;
  private listeners = new Set<(e: SessionEvent) => void>();
  private participantToken?: string;
  private persona?: import('@play-platform/contracts').Persona;
  private lastRevision = 0;
  private gameInstanceId = '';
  private seq = 0;
  private reconnectDelay = 500;
  private closedByUser = false;
  latestSnapshot?: GameSnapshot;

  constructor(private readonly wsUrl: string) {}

  on(fn: (e: SessionEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(e: SessionEvent): void {
    for (const fn of this.listeners) fn(e);
  }

  connect(participantToken: string): void {
    this.participantToken = participantToken;
    this.closedByUser = false;
    this.openSocket();
  }

  private openSocket(): void {
    const ws = new WebSocket(this.wsUrl);
    this.ws = ws;
    ws.onopen = () => {
      this.reconnectDelay = 500;
      this.emit({ kind: 'status', online: true });
      // Rejoin with the existing token to refresh the descriptor and snapshot.
      // The persona rides along so relogins keep (or update) the identity.
      this.send({
        protocol: PROTOCOL_ID,
        protocolVersion: PROTOCOL_VERSION,
        type: 'session.join',
        messageId: `msg_${++this.seq}`,
        sessionId: this.sessionId,
        payload: { participantToken: this.participantToken!, ...(this.persona ? { persona: this.persona } : {}) },
      } as Envelope);
    };
    ws.onmessage = (ev) => this.handleFrame(String(ev.data));
    ws.onclose = () => {
      this.emit({ kind: 'status', online: false });
      if (!this.closedByUser) {
        setTimeout(() => this.openSocket(), this.reconnectDelay);
        this.reconnectDelay = Math.min(this.reconnectDelay * 2, 8000);
      }
    };
  }

  private sessionId = '';

  sessionIdOf(): string {
    return this.sessionId;
  }

  private handleFrame(raw: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (!isEnvelope(parsed)) return;
    const env = parsed as Envelope;
    if (env.sessionId) this.sessionId = env.sessionId;

    switch (env.type) {
      case 'session.joined':
        this.participantId = env.payload.participantId;
        this.role = env.payload.role;
        this.gameInstanceId = env.payload.gameInstanceId;
        this.lastRevision = env.payload.revision;
        this.emit({ kind: 'joined', info: env.payload as SessionJoinedInfo });
        break;
      case 'session.participants.changed':
        this.emit({ kind: 'participants', participants: env.payload.participants });
        break;
      case 'game.state.snapshot':
        this.lastRevision = env.payload.revision;
        this.latestSnapshot = env.payload;
        this.emit({ kind: 'snapshot', snapshot: env.payload });
        break;
      case 'game.state.delta':
        this.lastRevision = env.payload.toRevision;
        this.latestSnapshot = { gameInstanceId: env.payload.gameInstanceId, revision: env.payload.toRevision,
          state: env.payload.delta, serverTime: new Date().toISOString() };
        this.emit({ kind: 'delta', ...env.payload });
        break;
      case 'game.switch.prepare':
        this.emit({ kind: 'switchPrepare', epoch: env.payload.switchEpoch, targetGameId: env.payload.targetGameId });
        break;
      case 'game.switch.commit':
        this.gameInstanceId = env.payload.gameInstanceId;
        this.lastRevision = env.payload.revision;
        this.latestSnapshot = undefined;
        this.emit({ kind: 'switchCommit', epoch: env.payload.switchEpoch, gameInstanceId: env.payload.gameInstanceId, revision: env.payload.revision });
        break;
      case 'game.switch.abort':
        this.emit({ kind: 'switchAbort', epoch: env.payload.switchEpoch, reason: env.payload.reason });
        break;
      case 'game.action.receipt':
        this.emit({ kind: 'receipt', ...env.payload });
        break;
      case 'session.error': {
        // A dead/unknown session is unrecoverable: stop reconnecting so the
        // shell can surface it instead of looping on unauthorized.
        const fatal = env.payload.code === 'session_not_found';
        this.emit({ kind: 'error', ...env.payload, fatal });
        if (fatal) {
          this.closedByUser = true;
          this.ws?.close();
        }
        break;
      }
      default:
        break;
    }
  }

  private send(env: Envelope): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(env));
  }

  currentGameInstanceId(): string {
    return this.gameInstanceId;
  }

  lastSeenRevision(): number {
    return this.lastRevision;
  }

  join(sessionId: string, participantToken: string, persona?: import('@play-platform/contracts').Persona): void {
    this.sessionId = sessionId;
    this.persona = persona;
    this.connect(participantToken);
  }

  submitAction(actionId: string, type: string, payload: unknown, expectedRevision?: number): void {
    this.send({
      protocol: PROTOCOL_ID,
      protocolVersion: PROTOCOL_VERSION,
      type: 'game.action.submit',
      messageId: `msg_${++this.seq}`,
      sessionId: this.sessionId,
      payload: {
        actionId,
        type,
        payload,
        ...(expectedRevision !== undefined ? { expectedRevision } : {}),
        gameInstanceId: this.gameInstanceId,
      },
    } as Envelope);
  }

  requestSwitch(targetGameId: string, reason?: string): void {
    this.send({
      protocol: PROTOCOL_ID,
      protocolVersion: PROTOCOL_VERSION,
      type: 'game.switch.request',
      messageId: `msg_${++this.seq}`,
      sessionId: this.sessionId,
      payload: { targetGameId, ...(reason ? { reason } : {}) },
    } as Envelope);
  }

  close(): void {
    this.closedByUser = true;
    this.ws?.close();
  }
}