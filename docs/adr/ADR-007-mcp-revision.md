# ADR-007: MCP protocol revision

Status: Accepted
Date: 2026-12-20

## Decision
The agent gateway (`services/mcp-gateway`) exposes tools over MCP Streamable HTTP at
`/mcp`, pinned to MCP protocol revision `2025-06-18` (the revision carried by
`@modelcontextprotocol/sdk` ^1.x as of adoption). The platform contract version
(`play.session` `0.1.0`, tool catalog `play.tools/0.1.0`) is independent: bumping the MCP
revision never changes platform schemas and vice versa.

Tool catalog is exactly the nine tools in `docs/contracts.md`. Every tool publishes a JSON
Schema `inputSchema`. Authorization uses scoped tokens minted by the session service; the
gateway forwards actions through the same runtime validator as human clients (MCP-002).
Observers are denied mutations; orchestrator game switching requires host approval by
default (it emits `game.switch.request`, and only a host participant's `game.switch.request`
handling can drive prepare/commit).

## Consequences
- Arbitrary execution, secret access, and privilege escalation are structurally excluded:
  the gateway has no filesystem/shell tools.
- Upgrading the MCP SDK is a dependency bump plus conformance test run, not a contract
  change.