# ADR-006: P2P stays non-authoritative; kevglass adapter scope

Status: Accepted
Date: 2026-12-20

## Decision
- P2P (WebRTC DataChannel) is demo-only in v0.1. The authoritative path is always
  `authoritative-ws` through the game runtime. Humans and agents share that path
  (AGENTS.md rule).
- The kevglass `simple-webrtc-p2p-game` reference (BSD-3-Clause) is wrapped as a demo
  plugin (SDK-003): its canvas and RTCDataChannel logic is preserved, upstream pinned to
  its default-branch SHA at adoption time, notices preserved in `games/` adapter
  attribution. Upstream public relay is never depended on: the adapter injects scoped
  signaling (the session service WS) and ICE servers (STUN/TURN from ADR-002).
- Game-scoped P2P connections are closed on plugin `stop`/`dispose`. Session media
  (LiveKit) is never touched by plugin disposal.
- Host loss in P2P demo mode ends only the game connection; the session and media room
  survive; the runtime remains the source of truth for any action submitted through
  `authoritative-ws`.

## Consequences
- A future "P2P authority" mode would require new contracts (attestation of state
  continuity, split-brain fencing). Tracked as a v0.2 conversation, not implemented.