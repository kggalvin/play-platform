# Game Deck · Game Brain + Play Platform

One code keeps a cast together through the green room, Graphogram, Sherlock Hmmms, Sticky Fingers and Charades. The first three games use their original Game Brain screens. Charades uses Play Platform’s rules and a live director panel. This fork builds on [videohead/play-platform](https://github.com/videohead/play-platform/tree/482ed02dffe9472ac9f304bec1fedae8d19f7fed).

For a local rehearsal on Linux with Node 22+, Git and a systemd user session, run `npm ci` and `npm run studio`. Open [Game Deck on this computer](http://127.0.0.1:4319/) in two browser profiles. The launcher reuses a sibling [Game Brain](https://github.com/kggalvin/gamebrain) checkout or fetches the tested revision under the ignored vendor directory. It sets up a separate loopback LiveKit server. No cloud model keys are required.

See [controls and tests](apps/game-deck/README.md), [relay setup and shutdown](apps/game-deck/SFU.md) and [the integration decision](docs/adr/ADR-010-game-deck.md). The upstream application retains its own start command.

---

# Play Platform Agent Development Kit v0.1.0
Status: executable prototype with movement and Graphogram test games. Session
state is in-memory; production media and external MCP wiring have remaining
gates. See [Little Games Integration](docs/little-games-integration.md) for
verified behavior, limitations and non-destructive game initialization.

## Start
1. Read `AGENTS.md`, `docs/architecture.md`, `docs/contracts.md`.
2. Architect resolves open decisions, approves v0.1 contracts.
3. Assign tasks from `backlog/` as GitHub Issues; require PRs and tests.
4. Build vertical slice: two browsers join one URL, retain LiveKit media, switch two games, agent submits action.

Stack proposed: React/TypeScript/Vite; Node.js/PostgreSQL/Redis; LiveKit; server-authoritative game runtime; MCP; optional Three.js/WebGPU.

Use `.github/copilot-instructions.md` as repository-wide guidance, `.github/instructions/*.instructions.md` for paths, `.github/agents/*.agent.md` for roles. Application source accompanies the original specifications and backlog.
