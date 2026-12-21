# phase-2-session-service

Each task is a GitHub Issue candidate. Dependencies: architecture gate precedes all; session/media precede plugin switch; runtime precedes MCP action; integration follows all.

## BACK-001: Session create/join/invite/leave
- Owner: A3
- Deliverable: implementation, documentation and tests.
- Acceptance: Authorization and durable membership tests pass.
- Evidence: PR, commands, test output and limitations.

## BACK-002: Media tokens and game switching
- Owner: A3
- Deliverable: implementation, documentation and tests.
- Acceptance: Scoped token; prepare/commit/abort; stable media room.
- Evidence: PR, commands, test output and limitations.

## BACK-003: Reconnection and snapshots
- Owner: A3
- Deliverable: implementation, documentation and tests.
- Acceptance: Missed revision restored; duplicate action not applied.
- Evidence: PR, commands, test output and limitations.
