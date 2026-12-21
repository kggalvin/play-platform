/**
 * Durable + ephemeral store boundary.
 *
 * Durable (Postgres in production, via DATABASE_URL): sessions, membership,
 * invitations. Ephemeral (Redis in production, via REDIS_URL): presence,
 * fanout, rate limits.
 *
 * v0.1 ships with in-process implementations behind these interfaces so the
 * service is testable and runnable without infrastructure. The Postgres/Redis
 * adapters are the deployment step (INFRA-001) and swap in behind the same
 * interfaces; no call-site changes.
 */
import { randomBytes } from 'node:crypto';
import type {
  MediaRoomId,
  ParticipantId,
  ParticipantRole,
  SessionId,
} from '@play-platform/contracts';

export interface SessionRecord {
  sessionId: SessionId;
  mediaRoomId: MediaRoomId;
  hostParticipantId: ParticipantId;
  currentGameId: string;
  gameInstanceId: string;
  seed: string;
  switchEpoch: number;
  createdAt: string;
  inviteTokens: Map<string, InviteRecord>;
}

/**
 * Invite records support multi-use links: `maxUses` bounds how many
 * participants may redeem the token (sized from the game's players.max at
 * session creation); `usedBy` records redeemers for audit and cap checks.
 */
export interface InviteRecord {
  role: ParticipantRole;
  maxUses: number;
  usedBy: ParticipantId[];
}

export interface ParticipantRecord {
  participantId: ParticipantId;
  sessionId: SessionId;
  role: ParticipantRole;
  kind: 'human' | 'agent';
  tokenHash: string;
  joinedAt: string;
  /** Cosmetic identity from the login screen; set at join, updatable later. */
  persona?: import('@play-platform/contracts').Persona;
}

export interface DurableStore {
  createSession(input: { hostParticipantId: ParticipantId; gameCatalogDefault: string; seed: string }): Promise<SessionRecord>;
  getSession(sessionId: SessionId): Promise<SessionRecord | undefined>;
  /** Administration: every live session, newest first. */
  listSessions(): Promise<SessionRecord[]>;
  addParticipant(p: ParticipantRecord): Promise<void>;
  getParticipant(participantId: ParticipantId): Promise<ParticipantRecord | undefined>;
  listParticipants(sessionId: SessionId): Promise<ParticipantRecord[]>;
  /** Administration: drops the participant record (kick path, ADR-010). */
  removeParticipant(participantId: ParticipantId): Promise<void>;
  addInvite(sessionId: SessionId, token: string, role: ParticipantRole, maxUses?: number): Promise<void>;
  /**
   * Redeems an invite: returns its role when under the use cap, undefined
   * when invalid, exhausted, or already redeemed by this participant id.
   */
  consumeInvite(sessionId: SessionId, token: string, participantId?: ParticipantId): Promise<ParticipantRole | undefined>;
  updateActiveGame(sessionId: SessionId, patch: { gameId?: string; gameInstanceId?: string; switchEpoch?: number }): Promise<void>;
  removeSession(sessionId: SessionId): Promise<void>;
}

export interface EphemeralStore {
  /** Presence: connection registration for fanout. */
  registerConnection(sessionId: SessionId, participantId: ParticipantId, send: (data: string) => void): void;
  unregisterConnection(sessionId: SessionId, participantId: ParticipantId): void;
  fanout(sessionId: SessionId, data: string, exceptParticipant?: ParticipantId): void;
  sendTo(sessionId: SessionId, participantId: ParticipantId, data: string): void;
  /** Rate limiting: fixed window counter. */
  hitRateLimit(key: string, limit: number, windowMs: number): Promise<boolean>;
  /** Token blacklist for logout/leave. */
  revokeToken(tokenHash: string): Promise<void>;
  isTokenRevoked(tokenHash: string): Promise<boolean>;
}

function hex(n: number): string {
  return randomBytes(n).toString('hex');
}

export function newId(prefix: string): string {
  return `${prefix}_${hex(8)}`;
}

/** In-process durable store (swap for Postgres adapter at deploy). */
export class MemoryDurableStore implements DurableStore {
  private sessions = new Map<SessionId, SessionRecord>();
  private participants = new Map<ParticipantId, ParticipantRecord>();

  async createSession({ hostParticipantId, gameCatalogDefault, seed }: { hostParticipantId: ParticipantId; gameCatalogDefault: string; seed: string }): Promise<SessionRecord> {
    const sessionId = newId('ses');
    const rec: SessionRecord = {
      sessionId,
      mediaRoomId: `room_${sessionId.slice(4)}`,
      hostParticipantId,
      currentGameId: gameCatalogDefault,
      gameInstanceId: newId('gin'),
      seed,
      switchEpoch: 0,
      createdAt: new Date().toISOString(),
      inviteTokens: new Map(),
    };
    this.sessions.set(sessionId, rec);
    return rec;
  }

  async getSession(sessionId: SessionId): Promise<SessionRecord | undefined> {
    return this.sessions.get(sessionId);
  }

  async listSessions(): Promise<SessionRecord[]> {
    return [...this.sessions.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async addParticipant(p: ParticipantRecord): Promise<void> {
    this.participants.set(p.participantId, p);
  }

  async getParticipant(participantId: ParticipantId): Promise<ParticipantRecord | undefined> {
    return this.participants.get(participantId);
  }

  async listParticipants(sessionId: SessionId): Promise<ParticipantRecord[]> {
    return [...this.participants.values()].filter((p) => p.sessionId === sessionId);
  }

  async removeParticipant(participantId: ParticipantId): Promise<void> {
    this.participants.delete(participantId);
  }

  async addInvite(sessionId: SessionId, token: string, role: ParticipantRole, maxUses = 1): Promise<void> {
    this.sessions.get(sessionId)?.inviteTokens.set(token, { role, maxUses: Math.max(1, maxUses), usedBy: [] });
  }

  async consumeInvite(sessionId: SessionId, token: string, participantId?: ParticipantId): Promise<ParticipantRole | undefined> {
    const inv = this.sessions.get(sessionId)?.inviteTokens.get(token);
    if (!inv) return undefined;
    if (participantId && inv.usedBy.includes(participantId)) return undefined; // no double-join per participant
    if (inv.usedBy.length >= inv.maxUses) return undefined;
    inv.usedBy.push(participantId ?? `anon_${inv.usedBy.length}`);
    return inv.role;
  }

  async updateActiveGame(sessionId: SessionId, patch: { gameId?: string; gameInstanceId?: string; switchEpoch?: number }): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (!s) return;
    if (patch.gameId !== undefined) s.currentGameId = patch.gameId;
    if (patch.gameInstanceId !== undefined) s.gameInstanceId = patch.gameInstanceId;
    if (patch.switchEpoch !== undefined) s.switchEpoch = patch.switchEpoch;
  }

  async removeSession(sessionId: SessionId): Promise<void> {
    this.sessions.delete(sessionId);
    for (const [id, p] of this.participants) {
      if (p.sessionId === sessionId) this.participants.delete(id);
    }
  }
}

/** In-process ephemeral store (swap for Redis adapter at deploy). */
export class MemoryEphemeralStore implements EphemeralStore {
  private conns = new Map<SessionId, Map<ParticipantId, (data: string) => void>>();
  private rateWindows = new Map<string, { count: number; resetAt: number }>();
  private revoked = new Set<string>();

  registerConnection(sessionId: SessionId, participantId: ParticipantId, send: (data: string) => void): void {
    let m = this.conns.get(sessionId);
    if (!m) {
      m = new Map();
      this.conns.set(sessionId, m);
    }
    m.set(participantId, send);
  }

  unregisterConnection(sessionId: SessionId, participantId: ParticipantId): void {
    const m = this.conns.get(sessionId);
    if (!m) return;
    m.delete(participantId);
    if (m.size === 0) this.conns.delete(sessionId);
  }

  fanout(sessionId: SessionId, data: string, exceptParticipant?: ParticipantId): void {
    const m = this.conns.get(sessionId);
    if (!m) return;
    for (const [pid, send] of m) {
      if (pid === exceptParticipant) continue;
      send(data);
    }
  }

  sendTo(sessionId: SessionId, participantId: ParticipantId, data: string): void {
    this.conns.get(sessionId)?.get(participantId)?.(data);
  }

  async hitRateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
    const now = Date.now();
    let w = this.rateWindows.get(key);
    if (!w || now >= w.resetAt) {
      w = { count: 0, resetAt: now + windowMs };
      this.rateWindows.set(key, w);
    }
    w.count += 1;
    return w.count <= limit;
  }

  async revokeToken(tokenHash: string): Promise<void> {
    this.revoked.add(tokenHash);
  }

  async isTokenRevoked(tokenHash: string): Promise<boolean> {
    return this.revoked.has(tokenHash);
  }
}