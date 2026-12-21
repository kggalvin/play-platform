# phase-4-game-sdk

Each task is a GitHub Issue candidate. Dependencies: architecture gate precedes all; session/media precede plugin switch; runtime precedes MCP action; integration follows all.

## SDK-001: Manifest validation and lifecycle
- Owner: A4
- Deliverable: implementation, documentation and tests.
- Acceptance: Invalid manifests rejected; dispose idempotent.
- Evidence: PR, commands, test output and limitations.

## SDK-002: Authoritative action bridge
- Owner: A4
- Deliverable: implementation, documentation and tests.
- Acceptance: Revisions, idempotency and permission checks tested.
- Evidence: PR, commands, test output and limitations.

## SDK-003: kevglass demo adapter
- Owner: A4
- Deliverable: implementation, documentation and tests.
- Acceptance: Pinned source, scoped signaling, cleanup and host-loss behavior.
- Evidence: PR, commands, test output and limitations.

## GFX-001: Three.js renderer adapter
- Owner: A6
- Deliverable: implementation, documentation and tests.
- Acceptance: WebGPU detection, fallback and disposal.
- Evidence: PR, commands, test output and limitations.
