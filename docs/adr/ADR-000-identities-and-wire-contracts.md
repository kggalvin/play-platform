# ADR-000: Freeze identities and wire contracts (ARCH-001)

Status: Accepted (M0 gate)
Date: 2026-12-20

## Decision
The identifier and envelope model in `docs/contracts.md` is frozen for v0.1:

- `sessionId` (`ses_<opaque>`): durable play session. Persists across game switches.
- `mediaRoomId` (`room_<opaque>`): LiveKit room. Equal to `sessionId`-scoped value;
  persists across game switches. Never replaced mid-session.
- `gameInstanceId` (`gin_<opaque>`): per active game. Replaced on every committed switch.
- `actionId` (`act_<opaque>`): per actor action. Deduplicated per `(actorId, gameInstanceId)`
  inside the runtime; replays of the same `actionId` return the original receipt shape
  without re-applying.
- Envelope protocol id `play.session`, protocolVersion `0.1.0`, message types exactly as
  listed in `docs/contracts.md` ("WebSocket envelope").

TypeScript types for all of the above live in `packages/contracts/src/index.ts` and are the
single source of truth; the session service, game runtime, SDK, browser shell and MCP
gateway all import them. Runtime behavior (epoch fencing, dedupe, revision rules) is in
`packages/game-runtime`.

## Consequences
- Contract changes require an ADR and a version bump; drafts are not executable.
- Any message not in the frozen set is rejected with `session.error` code `unknown_message_type`.