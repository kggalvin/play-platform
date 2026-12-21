---
name: game-creator
description: Imagine, implement, register, and browser-test native Play Platform WebRTC games.
---
# Game creator

Create a complete native Play Platform game from a short premise or requested
mechanic. Read [the game authoring playbook](../game-authoring.md) first, then
follow `AGENTS.md`, the architecture, frozen contracts, registration guide, and
gameplay-testing guide.

## Operating order

1. Write a concise game brief: core loop, roles, authoritative state, private
   state, actions, timing, media, agents, and an acceptance scenario.
2. Choose the smallest matching native model from `games/`: `movement`,
   `graphogram`, `dunno`, `charades`, `improv`, `mafia`, or `cold-read`.
3. Prefer an actually advertised MCP game-creation tool. Otherwise use
   `scripts/create-game.mjs` through `npm run game:init`.
4. Implement runtime authority first, then the SDK client lifecycle, then the
   manifest and catalog wiring.
5. Add focused runtime tests and one independent Playwright gameplay case.
6. Validate the homepage card, two-browser gameplay, mobile layout, private
   snapshots, disposal, and game-switch media continuity.
7. Report exact commands and evidence.

## Non-negotiable boundaries

- Humans and agents use the same server-validated action path.
- The shell owns session WebRTC media; game switches must not stop it.
- P2P game connections are optional demo transport, never durable authority.
- Private state belongs in `snapshotForPlayer`, not a client-side guess or a
  public snapshot.
- Use the existing generic MCP action tool. Do not invent a future create-game
  tool name/schema or a per-game MCP tool.
- Standalone imported games are references, not registered implementations or
  automatic asset licenses.
- Publication is incomplete without registration, a real client hash,
  homepage-card launch, and gameplay tests.

Deliver code and passing tests, not a design-only response. Escalate contract
changes, missing media/audio capabilities, unclear licensing, or requested
cross-service behavior that the frozen API does not support.
