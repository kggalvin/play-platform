/**
 * Authoritative game runtime (ADR-001). Serializes accepted actions,
 * increments revisions, dedupes actionId per actor/instance, rejects stale
 * expectedRevision and cross-session actions. Actor identity is derived by
 * the caller (session service) from the authenticated connection and passed
 * in ActionContext; the runtime never trusts client-asserted identity.
 */
import {
  type ActionContext,
  type ActionId,
  type ActionReceipt,
  type GameAction,
  type GameInstanceId,
  type GameRuntime,
  type GameSnapshot,
  type ParticipantId,
  type SessionId,
  RuntimeActionError,
  RUNTIME_ERROR_CODES as E,
} from '@play-platform/contracts';

export interface InstanceRecord<S> {
  sessionId: SessionId;
  gameInstanceId: GameInstanceId;
  state: S;
  revision: number;
  running: boolean;
}

export interface SubmitResult {
  receipt: ActionReceipt;
  applied: boolean;
  /** Present when applied: the new state snapshot value. */
  snapshotState?: unknown;
}

interface DedupeEntry {
  receipt: ActionReceipt;
}

export class AuthoritativeRuntime<S = unknown> {
  private instances = new Map<GameInstanceId, InstanceRecord<S>>();
  private dedupe = new Map<GameInstanceId, Map<ParticipantId, Map<ActionId, DedupeEntry>>>();
  private runtime: GameRuntime<S>;
  private applyQueue: Promise<unknown> = Promise.resolve();

  constructor(runtime: GameRuntime<S>) {
    this.runtime = runtime;
  }

  async createInstance(init: { sessionId: SessionId; gameInstanceId: GameInstanceId; seed: string }): Promise<InstanceRecord<S>> {
    const state = await this.runtime.create(init);
    const rec: InstanceRecord<S> = {
      sessionId: init.sessionId,
      gameInstanceId: init.gameInstanceId,
      state,
      revision: 0,
      running: true,
    };
    this.instances.set(init.gameInstanceId, rec);
    return rec;
  }

  getInstance(gameInstanceId: GameInstanceId): InstanceRecord<S> | undefined {
    return this.instances.get(gameInstanceId);
  }

  getSessionInstance(sessionId: SessionId): InstanceRecord<S> | undefined {
    for (const rec of this.instances.values()) {
      if (rec.sessionId === sessionId && rec.running) return rec;
    }
    return undefined;
  }

  async retireInstance(gameInstanceId: GameInstanceId): Promise<void> {
    const rec = this.instances.get(gameInstanceId);
    if (rec) {
      rec.running = false;
      await this.runtime.shutdown();
    }
  }

  async snapshotFor(gameInstanceId: GameInstanceId, actor?: ActionContext): Promise<GameSnapshot | undefined> {
    const rec = this.instances.get(gameInstanceId);
    if (!rec) return undefined;
    if (actor && (actor.sessionId !== rec.sessionId || actor.gameInstanceId !== gameInstanceId)) {
      throw new RuntimeActionError(E.crossSession, 'Snapshot targets a different session or instance.', false);
    }
    return {
      gameInstanceId,
      revision: rec.revision,
      state: actor && this.runtime.snapshotForPlayer
        ? await this.runtime.snapshotForPlayer(rec.state, actor) : await this.runtime.snapshot(rec.state),
      serverTime: new Date().toISOString(),
    };
  }

  /**
   * Serialize per-instance: chained through applyQueue so validate+apply
   * happens one action at a time per game instance while different
   * instances remain concurrent.
   */
  submit(gameInstanceId: GameInstanceId, actor: ActionContext, action: GameAction): Promise<SubmitResult> {
    const run = this.applyQueue.then(() => this.submitSerialized(gameInstanceId, actor, action));
    // Keep the chain alive even on rejection.
    this.applyQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  advanceTime(gameInstanceId: GameInstanceId): Promise<GameSnapshot | undefined> {
    const run = this.applyQueue.then(async () => {
      const record = this.instances.get(gameInstanceId);
      if (!record?.running || !this.runtime.advanceTime) return undefined;
      const next = await this.runtime.advanceTime(record.state);
      if (next === undefined) return undefined;
      record.state = next;
      record.revision++;
      return this.snapshotFor(gameInstanceId);
    });
    this.applyQueue = run.then(() => undefined, () => undefined);
    return run;
  }

  private async submitSerialized(gameInstanceId: GameInstanceId, actor: ActionContext, action: GameAction): Promise<SubmitResult> {
    const rec = this.instances.get(gameInstanceId);
    if (!rec || !rec.running) {
      return {
        applied: false,
        receipt: rejectReceipt(action.actionId, E.gameNotRunning, 'Game instance is not running.', false),
      };
    }
    // Cross-session fencing: the actor context must name the instance's session.
    if (actor.sessionId !== rec.sessionId || actor.gameInstanceId !== gameInstanceId) {
      return {
        applied: false,
        receipt: rejectReceipt(action.actionId, E.crossSession, 'Action targets a different session or instance.', false),
      };
    }

    // Dedupe: same actionId from same actor on same instance replays receipt.
    let actorMap = this.dedupe.get(gameInstanceId);
    if (!actorMap) {
      actorMap = new Map();
      this.dedupe.set(gameInstanceId, actorMap);
    }
    let idMap = actorMap.get(actor.actorId);
    if (!idMap) {
      idMap = new Map();
      actorMap.set(actor.actorId, idMap);
    }
    const seen = idMap.get(action.actionId);
    if (seen) {
      return { applied: false, receipt: seen.receipt };
    }

    let receipt: ActionReceipt;
    let applied = false;
    let snapshotState: unknown;
    try {
      if (typeof action.expectedRevision === 'number' && action.expectedRevision !== rec.revision) {
        throw new RuntimeActionError(E.staleRevision, `expectedRevision ${action.expectedRevision} but current is ${rec.revision}.`, true);
      }
      await this.runtime.validateAction(action, actor, rec.state);
      const next = await this.runtime.applyAction(action, actor, rec.state);
      rec.state = next;
      rec.revision += 1;
      applied = true;
      snapshotState = await this.runtime.snapshot(rec.state);
      receipt = { actionId: action.actionId, status: 'accepted', revision: rec.revision };
    } catch (err) {
      const rae = err instanceof RuntimeActionError ? err : new RuntimeActionError(E.internal, String(err), false);
      receipt = rejectReceipt(action.actionId, rae.code, rae.message, rae.retryable);
    }

    idMap.set(action.actionId, { receipt });
    return { receipt, applied, ...(snapshotState !== undefined ? { snapshotState } : {}) };
  }
}

function rejectReceipt(actionId: ActionId, code: string, message: string, retryable: boolean): ActionReceipt {
  return { actionId, status: 'rejected', error: { code, message, retryable } };
}