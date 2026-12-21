# Architecture v0.1

## Boundaries
- Browser shell: React/TypeScript/Vite; lobby, invitations, game viewport, media controls.
- Session service: Node.js, PostgreSQL durable sessions/membership/invitations; Redis ephemeral presence/fanout/rate limits.
- Media: LiveKit SFU with ICE/STUN/TURN and React components; persistent media room per play session.
- Game runtime: authoritative action validation, ordered revisions, snapshots, game instances.
- Plugin SDK: manifest validation, browser lifecycle, optional rendering adapters.
- Agent gateway: MCP tools and scoped roles; same action path as humans. Also serves an OpenAI-compatible `/v1` surface over the identical tool implementations.

## Public surface
The platform runs on its own virtual host, `play-platform.videohead.duckdns.org`,
with everything at root: the browser shell, `/api` and `/ws` (session service),
`/mcp` and `/v1` and `/tts` (agent gateway), `/livekit` (SFU signaling) and
`/admin` (operator screen). The former `/play-platform` path mount on the shared
host redirects there, preserving deep links; its `/play-platform/api`, `/ws` and
`/mcp` routers remain for existing clients. Routers live in Traefik's file
provider at `/opt/traefik/dynamic.yml`; the shell's asset base is the
`VITE_BASE` build argument, which defaults to root.

## Flow
Create session -> share link/QR -> authenticate join -> issue media token -> join LiveKit -> choose plugin -> game instance starts -> submit action -> host switches game with prepare/commit/abort -> same session/media room, new game instance.

## Decisions
Proposed: LiveKit; React/Vite; Node/Postgres/Redis. Chosen draft invariant: P2P demo mode is non-authoritative.
Open ADRs: Colyseus vs custom runtime; TURN topology; plugin sandbox/trust; snapshot retention; host migration; MCP revision; P2P future authority.
Every ADR must document alternatives, consequences, migration and test impact.
