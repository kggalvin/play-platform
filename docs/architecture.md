# Architecture v0.1

## Boundaries
- Browser shell: React/TypeScript/Vite; lobby, invitations, game viewport, media controls.
- Session service: Node.js, PostgreSQL durable sessions/membership/invitations; Redis ephemeral presence/fanout/rate limits.
- Media: LiveKit SFU with ICE/STUN/TURN and React components; persistent media room per play session.
- Game runtime: authoritative action validation, ordered revisions, snapshots, game instances.
- Plugin SDK: manifest validation, browser lifecycle, optional rendering adapters.
- Agent gateway: MCP tools and scoped roles; same action path as humans.

## Flow
Create session -> share link/QR -> authenticate join -> issue media token -> join LiveKit -> choose plugin -> game instance starts -> submit action -> host switches game with prepare/commit/abort -> same session/media room, new game instance.

## Decisions
Proposed: LiveKit; React/Vite; Node/Postgres/Redis. Chosen draft invariant: P2P demo mode is non-authoritative.
Open ADRs: Colyseus vs custom runtime; TURN topology; plugin sandbox/trust; snapshot retention; host migration; MCP revision; P2P future authority.
Every ADR must document alternatives, consequences, migration and test impact.
