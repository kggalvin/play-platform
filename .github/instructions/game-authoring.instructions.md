---
applyTo: "games/**,scripts/native-gameplay.browser.mjs,services/session-service/src/catalog.ts,services/session-service/package.json,services/session-service/tsconfig.json"
---

Follow [the game authoring playbook](../game-authoring.md) when creating or
porting a native Play Platform game.

- Prefer an advertised MCP game-creation tool. If none is available, use
  `scripts/create-game.mjs`; do not hand-copy the movement starter.
- Model a new native implementation on an existing native `games/*` runtime,
  client, tests, and Playwright case.
- Keep state authority in `GameRuntime`. Validate identity, role, scope, phase,
  payload, limits, stale turns, and observer access on the server.
- Never place private prompts, roles, answers, or hidden metadata in the public
  `snapshot`; use `snapshotForPlayer` and test wire privacy.
- Implement the full idempotent `GamePlugin` lifecycle and render from
  authoritative snapshots.
- Do not own or dispose shell/session LiveKit tracks from a game. A
  game-specific RTC channel must be disposed with the plugin and is never
  authoritative in v0.1.
- Add a real manifest, generated integrity hash, catalog runtime entry,
  package dependency, and TypeScript project reference.
- Do not hardcode a homepage card. `GET /api/games` is the only card catalog.
- Do not invent a new or future MCP tool name/schema. Agents use advertised
  scoped tools and the same runtime validator as humans.
- Add unit tests plus an independent host/guest Playwright gameplay case, and
  run card-launch, gameplay, build, and unit checks.
