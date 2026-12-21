/**
 * Session lifecycle: create/join/invite/leave, media token issuance,
 * prepare/commit/abort game switching with epoch fencing, and reconnect
 * snapshot restore (BACK-001..003).
 */
import { createHash, randomBytes, createHmac } from 'node:crypto';
import {
  type Envelope,
  type ParticipantRole,
  type Persona,
  SCOPE_BY_ROLE,
  type GameAction,
  RuntimeActionError,
  SESSION_ERROR_CODES as SE,
  validatePersona,
} from '@play-platform/contracts';
import { AuthoritativeRuntime } from '@play-platform/game-runtime';
import { GameCatalog } from './catalog.js';
import {
  type DurableStore,
  type EphemeralStore,
  type ParticipantRecord,
  type SessionRecord,
  newId,
} from './store.js';

export interface ServiceConfig {
  livekitUrl: string;
  livekitApiKey: string;
  livekitApiSecret: string;
  /** HMAC key for ephemeral TURN credentials (ADR-002). */
  turnAuthSecret: string;
  turnHost: string;
  stunUrls: string[];
  publicBaseUrl: string;
  defaultGameId: string;
}

export interface JoinedSession {
  participantId: string;
  role: ParticipantRole;
  token: string;
}

interface PendingSwitch {
  epoch: number;
  targetGameId: string;
  preparedBy: string;
  newGameInstanceId: string;
  expiresAt: number;
}

const SWITCH_PREPARE_TIMEOUT_MS = 15_000;

export class SessionManager {
  private durable: DurableStore;
  private ephemeral: EphemeralStore;
  private catalog: GameCatalog;
  private cfg: ServiceConfig;
  private runtimes = new Map<string, AuthoritativeRuntime<unknown>>();
  private pendingSwitches = new Map<string, PendingSwitch>();
  private gameClocks = new Map<string, ReturnType<typeof setInterval>>();

  /**
   * Swap the game catalog at runtime (file-registered games, no rebuild).
   * Existing sessions keep their current game instance; the new catalog
   * applies to new sessions and switches.
   */
  replaceCatalog(next: GameCatalog): void {
    this.catalog = next;
  }

  getCatalog(): GameCatalog {
    return this.catalog;
  }
  private clockBusy = new Set<string>();

  constructor(opts: { durable: DurableStore; ephemeral: EphemeralStore; catalog: GameCatalog; config: ServiceConfig }) {
    this.durable = opts.durable;
    this.ephemeral = opts.ephemeral;
    this.catalog = opts.catalog;
    this.cfg = opts.config;
  }

  // -- token helpers --------------------------------------------------------
  static hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /**
   * LiveKit access token (HS256 JWT), minted server-side only; never in
   * bundles. Claim shape follows the official video grant spec: the room and
   * join/publish permissions live under `video`. Short TTL per the
   * self-hosted revocation guidance (no server-side revocation without it).
   */
  private mintParticipantToken(sessionId: string, participantId: string, mediaRoomId: string): { token: string; hash: string } {
    const secret = this.cfg.livekitApiSecret;
    const ttl = 600; // 10 minutes: self-hosted revocation relies on short TTL.
    const now = Math.floor(Date.now() / 1000);
    const video = {
      room: mediaRoomId,
      roomJoin: true,
      canSubscribe: true,
      canPublish: true,
      canPublishData: true,
    };
    const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const header = b64url({ alg: 'HS256', typ: 'JWT' });
    const body = b64url({
      iss: this.cfg.livekitApiKey,
      sub: participantId,
      nbf: now - 30,
      exp: now + ttl,
      video,
    });
    const sig = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
    const token = `${header}.${body}.${sig}`;
    return { token, hash: SessionManager.hashToken(token) };
  }

  private iceServers(): { urls: string[]; username?: string; credential?: string }[] {
    const username = `${Math.floor(Date.now() / 1000) + 24 * 3600}`;
    const credential = createHmac('sha256', this.cfg.turnAuthSecret).update(username).digest('hex');
    return [
      { urls: this.cfg.stunUrls },
      {
        urls: [`turn:${this.cfg.turnHost}:3478`, `turns:${this.cfg.turnHost}:5349`],
        username,
        credential,
      },
    ];
  }

  private runtimeFor(session: SessionRecord): AuthoritativeRuntime<unknown> {
    let rt = this.runtimes.get(session.sessionId);
    if (!rt) {
      const entry = this.catalog.get(session.currentGameId);
      if (!entry) throw new Error(`catalog entry missing for ${session.currentGameId}`);
      rt = new AuthoritativeRuntime<unknown>(entry.runtime);
      this.runtimes.set(session.sessionId, rt);
    }
    return rt;
  }

  // -- lifecycle --------------------------------------------------------------
  async createSession(startGameId?: string): Promise<{ session: SessionRecord; host: JoinedSession; inviteToken: string }> {
    const hostToken = randomBytes(24).toString('hex');
    const hostParticipantId = newId('par');
    const seed = randomBytes(16).toString('hex');
    // Home-screen choice: start in the requested catalog game, falling back
    // to the configured default when unknown.
    const startGame = startGameId && this.catalog.get(startGameId) ? startGameId : this.cfg.defaultGameId;
    const session = await this.durable.createSession({
      hostParticipantId,
      gameCatalogDefault: startGame,
      seed,
    });
    const { token, hash } = this.mintParticipantToken(session.sessionId, hostParticipantId, session.mediaRoomId);
    await this.durable.addParticipant({
      participantId: hostParticipantId,
      sessionId: session.sessionId,
      role: 'host',
      kind: 'human',
      tokenHash: hash,
      joinedAt: new Date().toISOString(),
    });
    // Invite capacity: one redeemable slot per game player limit (host took
    // one seat), so a single shared link admits all anonymous players.
    const gameEntry = this.catalog.get(startGame);
    const maxPlayers = gameEntry?.manifest.players.max ?? 8;
    const inviteToken = randomBytes(12).toString('hex');
    await this.durable.addInvite(session.sessionId, inviteToken, 'player', Math.max(1, maxPlayers - 1));
    await this.ensureInstance(session);
    return {
      session,
      host: { participantId: hostParticipantId, role: 'host', token },
      inviteToken,
    };
  }

  private async ensureInstance(session: SessionRecord): Promise<void> {
    const rt = this.runtimeFor(session);
    if (!rt.getInstance(session.gameInstanceId)) {
      await rt.createInstance({ sessionId: session.sessionId, gameInstanceId: session.gameInstanceId, seed: session.seed });
    }
    if (this.catalog.get(session.currentGameId)?.runtime.advanceTime && !this.gameClocks.has(session.sessionId)) {
      const sessionId = session.sessionId;
      const instanceId = session.gameInstanceId;
      const timer = setInterval(() => {
        if (this.clockBusy.has(sessionId)) return;
        this.clockBusy.add(sessionId);
        void rt.advanceTime(instanceId).then(async snapshot => {
          if (!snapshot || this.runtimes.get(sessionId) !== rt) return;
          if (this.catalog.get(session.currentGameId)?.runtime.snapshotForPlayer) {
            await this.publishPrivateSnapshots(sessionId);
            return;
          }
          const envelope: Envelope = {
            protocol: 'play.session', protocolVersion: '0.1.0', type: 'game.state.snapshot',
            messageId: newId('msg'), sessionId, payload: snapshot,
          };
          this.ephemeral.fanout(sessionId, JSON.stringify(envelope));
        }).catch(error => console.error('Game clock failed', error instanceof Error ? error.message : 'unknown error'))
          .finally(() => this.clockBusy.delete(sessionId));
      }, 250);
      timer.unref();
      this.gameClocks.set(sessionId, timer);
    }
  }

  async join(sessionId: string, presented: { token?: string; inviteToken?: string; requestedRole?: ParticipantRole; kind?: 'human' | 'agent'; persona?: unknown }): Promise<JoinedSession> {
    const session = await this.durable.getSession(sessionId);
    if (!session) throw new ManagerError(SE.sessionNotFound, 'Session not found.', false);

    let role: ParticipantRole;
    let kind: 'human' | 'agent' = presented.kind ?? 'human';
    let tokenHash: string;

    if (presented.token) {
      const hash = SessionManager.hashToken(presented.token);
      if (await this.ephemeral.isTokenRevoked(hash)) throw new ManagerError(SE.unauthorized, 'Token revoked.', false);
      const existing = await this.findByTokenHash(sessionId, hash);
      if (!existing) throw new ManagerError(SE.unauthorized, 'Unknown participant token.', false);
      // Re-login: update the persona if the client sent a valid one.
      if (presented.persona !== undefined) {
        const checked = validatePersona(presented.persona);
        if (!checked.ok) throw new ManagerError(SE.unauthorized, checked.error, false);
        existing.persona = checked.persona;
        await this.durable.addParticipant(existing);
      }
      return { participantId: existing.participantId, role: existing.role, token: presented.token };
    }

    if (presented.inviteToken) {
      // Persona from the login screen: validated, never gameplay-authoritative.
      let persona: Persona | undefined;
      if (presented.persona !== undefined) {
        const checked = validatePersona(presented.persona);
        if (!checked.ok) throw new ManagerError(SE.unauthorized, checked.error, false);
        persona = checked.persona;
      }
      // Room cap: never exceed the active game's players.max.
      const active = this.catalog.get(session.currentGameId);
      const existingCount = (await this.durable.listParticipants(sessionId)).length;
      if (active && existingCount >= active.manifest.players.max) {
        throw new ManagerError(SE.switchNotAllowed, 'Session is at player capacity.', false);
      }
      // Redeem: failed redemption must not mint or persist anything.
      const consumed = await this.durable.consumeInvite(sessionId, presented.inviteToken);
      if (consumed === undefined) throw new ManagerError(SE.unauthorized, 'Invalid or exhausted invite token.', false);
      const candidateId = newId('par');
      role = kind === 'agent' ? 'observer' : (presented.requestedRole ?? 'player');
      if (role === 'host') role = 'player'; // hosts are never invite-granted
      const sessionForToken = await this.durable.getSession(sessionId);
      const { token, hash } = this.mintParticipantToken(sessionId, candidateId, sessionForToken?.mediaRoomId ?? sessionId);
      tokenHash = hash;
      await this.durable.addParticipant({
        participantId: candidateId,
        sessionId,
        role,
        kind,
        tokenHash,
        joinedAt: new Date().toISOString(),
        ...(persona ? { persona } : {}),
      });
      return { participantId: candidateId, role, token };
    }

    throw new ManagerError(SE.unauthorized, 'Join requires a participant token or invite token.', false);
  }

  private async findByTokenHash(sessionId: string, hash: string): Promise<ParticipantRecord | undefined> {
    const parts = await this.durable.listParticipants(sessionId);
    return parts.find((p) => p.tokenHash === hash);
  }

  async authenticate(sessionId: string, token: string): Promise<ParticipantRecord | undefined> {
    const hash = SessionManager.hashToken(token);
    if (await this.ephemeral.isTokenRevoked(hash)) return undefined;
    return this.findByTokenHash(sessionId, hash);
  }

  async leave(sessionId: string, participantId: string): Promise<void> {
    const p = await this.durable.getParticipant(participantId);
    if (!p || p.sessionId !== sessionId) return;
    this.ephemeral.unregisterConnection(sessionId, participantId);
    await this.ephemeral.revokeToken(p.tokenHash);
  }

  async participantsChanged(sessionId: string): Promise<void> {
    const parts = await this.durable.listParticipants(sessionId);
    const env: Envelope = {
      protocol: 'play.session',
      protocolVersion: '0.1.0',
      type: 'session.participants.changed',
      messageId: newId('msg'),
      sessionId,
      payload: {
        participants: parts.map((p) => ({
          participantId: p.participantId,
          role: p.role,
          kind: p.kind,
          ...(p.persona ? { persona: p.persona } : {}),
        })),
      },
    };
    this.ephemeral.fanout(sessionId, JSON.stringify(env));
  }

  // -- action path (shared by humans and agents) ------------------------------
  async submitAction(sessionId: string, participant: ParticipantRecord, gameInstanceId: string, action: GameAction): Promise<{ receipt: import('@play-platform/contracts').ActionReceipt; applied: boolean }> {
    if (participant.sessionId !== sessionId) throw new ManagerError(SE.unauthorized, 'Participant belongs to another session.', false);
    const session = await this.durable.getSession(sessionId);
    if (!session) throw new ManagerError(SE.sessionNotFound, 'Session not found.', false);

    // Epoch fencing: actions for a previous gameInstanceId are fenced while a
    // switch is pending, and always after commit replaced the instance.
    const pending = this.pendingSwitches.get(sessionId);
    if (pending && gameInstanceId !== session.gameInstanceId) {
      throw new ManagerError(SE.epochFenced, 'Action fenced by pending game switch.', true);
    }
    if (gameInstanceId !== session.gameInstanceId) {
      throw new ManagerError(SE.epochFenced, 'Game instance no longer active.', false);
    }

    const rt = this.runtimeFor(session);
    const res = await rt.submit(gameInstanceId, {
      sessionId,
      gameInstanceId,
      actorId: participant.participantId, // derived from authenticated connection, never from the action
      actorKind: participant.kind,
      grantedScopes: SCOPE_BY_ROLE[participant.role],
    }, action);

    if (res.applied && this.catalog.get(session.currentGameId)?.runtime.snapshotForPlayer) {
      await this.publishPrivateSnapshots(sessionId);
    } else if (res.applied) {
      const deltaEnv: Envelope = {
        protocol: 'play.session',
        protocolVersion: '0.1.0',
        type: 'game.state.delta',
        messageId: newId('msg'),
        sessionId,
        payload: { gameInstanceId, fromRevision: (res.receipt.revision ?? 1) - 1, toRevision: res.receipt.revision ?? 0, delta: res.snapshotState },
      };
      this.ephemeral.fanout(sessionId, JSON.stringify(deltaEnv));
    }
    return { receipt: res.receipt, applied: res.applied };
  }

  private async publishPrivateSnapshots(sessionId: string): Promise<void> {
    for (const participant of await this.durable.listParticipants(sessionId)) {
      const envelope = await this.snapshot(sessionId, undefined, participant);
      this.ephemeral.sendTo(sessionId, participant.participantId, JSON.stringify(envelope));
    }
  }

  async snapshot(sessionId: string, sinceRevision?: number, participant?: ParticipantRecord): Promise<Envelope> {
    if (participant && participant.sessionId !== sessionId) throw new ManagerError(SE.unauthorized, 'Participant belongs to another session.', false);
    const session = await this.durable.getSession(sessionId);
    if (!session) throw new ManagerError(SE.sessionNotFound, 'Session not found.', false);
    const rt = this.runtimeFor(session);
    const snap = await rt.snapshotFor(session.gameInstanceId, participant ? {
      sessionId, gameInstanceId: session.gameInstanceId, actorId: participant.participantId,
      actorKind: participant.kind, grantedScopes: SCOPE_BY_ROLE[participant.role],
    } : undefined);
    if (!snap) throw new ManagerError(SE.gameNotFound, 'No active game instance.', true);
    // v0.1: retention window handled by full-snapshot fallback (ADR-004).
    if (sinceRevision !== undefined && sinceRevision <= snap.revision) {
      return {
        protocol: 'play.session',
        protocolVersion: '0.1.0',
        type: 'game.state.delta',
        messageId: newId('msg'),
        sessionId,
        payload: { gameInstanceId: session.gameInstanceId, fromRevision: sinceRevision, toRevision: snap.revision, delta: snap.state },
      };
    }
    return {
      protocol: 'play.session',
      protocolVersion: '0.1.0',
      type: 'game.state.snapshot',
      messageId: newId('msg'),
      sessionId,
      payload: snap,
    };
  }

  // -- game switching (prepare/commit/abort with epoch fencing) ---------------
  async requestSwitch(sessionId: string, requester: ParticipantRecord, targetGameId: string): Promise<Envelope> {
    if (requester.sessionId !== sessionId) throw new ManagerError(SE.unauthorized, 'Participant belongs to another session.', false);
    const session = await this.durable.getSession(sessionId);
    if (!session) throw new ManagerError(SE.sessionNotFound, 'Session not found.', false);
    if (requester.role !== 'host' && requester.role !== 'player') {
      throw new ManagerError(SE.switchNotAllowed, 'Only host or players may request a switch.', false);
    }
    if (requester.role !== 'host') {
      // Non-host requests must be approved by host; v0.1 auto-approves player
      // requests from the same session but never observer requests.
      // Host approval gate enforced for agent-originated switches (MCP-002).
      if (requester.kind === 'agent') {
        throw new ManagerError(SE.switchNotAllowed, 'Agent switch requests require host approval.', false);
      }
    }
    if (!this.catalog.get(targetGameId)) throw new ManagerError(SE.gameNotFound, `Unknown game: ${targetGameId}`, false);
    if (this.pendingSwitches.has(sessionId)) throw new ManagerError(SE.switchNotAllowed, 'A switch is already pending.', true);

    const epoch = session.switchEpoch + 1;
    const newGameInstanceId = newId('gin');
    const pending: PendingSwitch = {
      epoch,
      targetGameId,
      preparedBy: requester.participantId,
      newGameInstanceId,
      expiresAt: Date.now() + SWITCH_PREPARE_TIMEOUT_MS,
    };
    this.pendingSwitches.set(sessionId, pending);

    const prepare: Envelope = {
      protocol: 'play.session',
      protocolVersion: '0.1.0',
      type: 'game.switch.prepare',
      messageId: newId('msg'),
      sessionId,
      payload: { switchEpoch: epoch, targetGameId, preparedBy: requester.participantId },
    };
    this.ephemeral.fanout(sessionId, JSON.stringify(prepare));

    // Auto-commit after prepare for v0.1 single-host flow.
    await this.commitSwitch(sessionId, epoch);
    return prepare;
  }

  async commitSwitch(sessionId: string, epoch: number): Promise<Envelope> {
    const session = await this.durable.getSession(sessionId);
    const pending = this.pendingSwitches.get(sessionId);
    if (!session || !pending || pending.epoch !== epoch) {
      throw new ManagerError(SE.switchNotAllowed, 'No matching pending switch.', false);
    }
    const entry = this.catalog.get(pending.targetGameId);
    if (!entry) {
      this.pendingSwitches.delete(sessionId);
      throw new ManagerError(SE.gameNotFound, 'Pending switch target vanished.', false);
    }

    // Retire old runtime instance state but keep the session media room.
    clearInterval(this.gameClocks.get(sessionId));
    this.gameClocks.delete(sessionId);
    const oldRt = this.runtimes.get(sessionId);
    if (oldRt) await oldRt.retireInstance(session.gameInstanceId);

    await this.durable.updateActiveGame(sessionId, {
      gameId: pending.targetGameId,
      gameInstanceId: pending.newGameInstanceId,
      switchEpoch: epoch,
    });

    // New runtime for the new game on the same session.
    this.runtimes.delete(sessionId);
    await this.ensureInstance(session);
    this.pendingSwitches.delete(sessionId);

    const snap = await this.snapshot(sessionId);
    const commit: Envelope = {
      protocol: 'play.session',
      protocolVersion: '0.1.0',
      type: 'game.switch.commit',
      messageId: newId('msg'),
      sessionId,
      payload: { switchEpoch: epoch, gameInstanceId: pending.newGameInstanceId, revision: (snap.payload as { revision?: number }).revision ?? 0 },
    };
    this.ephemeral.fanout(sessionId, JSON.stringify(commit));
    if (entry.runtime.snapshotForPlayer) await this.publishPrivateSnapshots(sessionId);
    else this.ephemeral.fanout(sessionId, JSON.stringify(snap));
    return commit;
  }

  async abortSwitch(sessionId: string, epoch: number, reason: string): Promise<Envelope> {
    const pending = this.pendingSwitches.get(sessionId);
    if (!pending || pending.epoch !== epoch) {
      throw new ManagerError(SE.switchNotAllowed, 'No matching pending switch.', false);
    }
    this.pendingSwitches.delete(sessionId);
    const abort: Envelope = {
      protocol: 'play.session',
      protocolVersion: '0.1.0',
      type: 'game.switch.abort',
      messageId: newId('msg'),
      sessionId,
      payload: { switchEpoch: epoch, reason },
    };
    this.ephemeral.fanout(sessionId, JSON.stringify(abort));
    return abort;
  }

  /** Media join descriptor for session.joined (BACK-002). */
  async mediaDescriptor(sessionId: string, participantId: string): Promise<{ mediaToken: string; mediaUrl: string; iceServers: { urls: string[]; username?: string; credential?: string }[] }> {
    const session = await this.durable.getSession(sessionId);
    const { token } = this.mintParticipantToken(sessionId, participantId, session?.mediaRoomId ?? sessionId);
    return { mediaToken: token, mediaUrl: this.cfg.livekitUrl, iceServers: this.iceServers() };
  }

  joinUrl(sessionId: string, inviteToken: string): string {
    // Tolerate a base URL with or without a trailing path/prefix.
    const base = this.cfg.publicBaseUrl.replace(/\/+$/, '');
    return `${base}/?sessionId=${sessionId}&invite=${inviteToken}`;
  }

  async shutdown(): Promise<void> {
    for (const timer of this.gameClocks.values()) clearInterval(timer);
    this.gameClocks.clear();
    this.runtimes.clear();
  }
}

export class ManagerError extends Error {
  constructor(public code: string, message: string, public retryable: boolean) {
    super(message);
    this.name = 'ManagerError';
  }
}