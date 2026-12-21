# ADR-003: Plugin sandbox and trust

Status: Accepted for v0.1 (demo trust model), revisit before public hosting
Date: 2026-12-20

## Decision
v0.1 plugins are same-origin ESM bundles loaded by the browser shell after validation:

1. Registry allowlist: plugin `id` must exist in the server-side game catalog with a
   matching `manifestVersion`, `sdkRange` compatible with the shell SDK version, and a
   declared `server.moduleId`.
2. Bundle integrity: manifest carries `integrity` (`sha256-<hex>` of the entrypoint);
   the shell rejects mismatches before import.
3. Capability declaration: plugins declare rendering and transports; the shell only mounts
   adapters for declared capabilities.

Plugins are trusted code in v0.1 (demo). They run in the page, not an iframe/worker
sandbox. All *authority* lives server-side regardless: action validation, actor identity
and revision fencing happen in the runtime, so a malicious plugin cannot forge actors or
revisions. P2P remains demo-only (see ADR-006).

## Consequences
- Upgrade path to an iframe+postMessage or Realms sandbox is additive; the plugin API is
  the trust boundary.
- Never grant plugins access to session secrets; media tokens are scoped per participant.