# ADR-004: Snapshot retention

Status: Accepted
Date: 2026-12-20

## Decision
The runtime keeps an in-memory ring of the last `SNAPSHOT_RETENTION` (default 64) snapshots
per `gameInstanceId`, plus the current snapshot always. Deltas (`game.state.delta`) are
emitted per accepted action but not persisted. On reconnect:

- Client sends `session.resume` with its last seen revision.
- If the revision is within the retention window, the service replies with
  `game.state.delta` messages from that revision.
- If older than the window (or unknown), the service replies with a full
  `game.state.snapshot` at the current revision.

Postgres durability of snapshots is out of scope for v0.1: sessions are durable, but a
service restart re-creates game instances from the plugin runtime `create()` with the
stored seed, then replays is not attempted. This is documented as a v0.1 limitation.

## Migration path
Persist snapshots to Postgres keyed by `(gameInstanceId, revision)` when restart-resume
becomes a requirement; the retention window query shape already matches a `WHERE revision
> ? ORDER BY revision` scan.