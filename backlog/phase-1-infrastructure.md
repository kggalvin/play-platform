# phase-1-infrastructure

Each task is a GitHub Issue candidate. Dependencies: architecture gate precedes all; session/media precede plugin switch; runtime precedes MCP action; integration follows all.

## INFRA-001: Deploy local LiveKit/Postgres/Redis/TURN
- Owner: A1
- Deliverable: implementation, documentation and tests.
- Acceptance: Health checks and env templates; no secrets committed.
- Evidence: PR, commands, test output and limitations.

## INFRA-002: Test ICE and forced TURN
- Owner: A1
- Deliverable: implementation, documentation and tests.
- Acceptance: Two-network connectivity and relay diagnostics captured.
- Evidence: PR, commands, test output and limitations.
