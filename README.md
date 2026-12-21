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
