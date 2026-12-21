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

## Amendment: live bridge, operator tools, and an OpenAI-compatible surface

Status: implemented for v0.1.0.

The gateway previously ran a standalone read-only bridge: session-bound tools
threw, and the declared admin and dungeon-master tools answered `not_wired`. The
tools existed and enforced scopes but could not do anything. `SessionServiceBridge`
now backs them against the live session service, so play tools run over a real
participant WebSocket and take the same validated path as a browser, while
administration calls the operator HTTP surface. Without `SESSION_SERVICE_URL`
the old read-only bridge remains, denying rather than faking.

Authoring, administration and dungeon-mastering are additive tools reachable
only with the operator credential. The frozen ten participant tools are
unchanged, and a regression test asserts that no participant role can hold
`game.admin` (hosts hold only the `game.dm.*` scopes for their own session).
Dungeon-master tools deliver `session.notice` envelopes and never mutate
authoritative state; a DM that needs a state change submits an action or
proposes an event like any other actor.

Agent frameworks speak chat/completions far more widely than MCP, so the gateway
also serves `/v1/chat/completions`, `/v1/models` and `/v1/tools`. It advertises
the same catalog as OpenAI function tools filtered to the caller's scopes,
executes platform tool calls through the identical `callTool` path, and loops
until the model answers. Nothing on `/v1` can exceed what the same token could
do over `/mcp`. Completions are proxied to the configured OpenAI-compatible
upstream; the gateway hosts no model, and without a key the routes answer `503`.

Alternatives rejected: a second tool implementation for `/v1` (would drift from
MCP and from scope enforcement); exposing all tools and relying on runtime
denial (leaks the operator surface into model context); and SSE streaming with
interleaved tool execution, which is refused explicitly rather than silently
downgraded.

Consequences: tool-call loops are bounded and report
`play_platform.tools_executed`; tools the gateway does not own are returned
unexecuted instead of being dropped.
