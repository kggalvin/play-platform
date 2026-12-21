# ADR-009: Game publication and homepage cards

Status: implemented additive publication policy for v0.1.0.

The existing manifest already carries optional title/description fields.
PublishedGameManifest strengthens these fields for catalog publication without
changing the legacy plugin or WebSocket shape. GameCatalog rejects missing card
metadata and duplicate IDs. SDK callers opt into publication validation with
requireGameCard. No wire version bump is needed for this additive policy.

Use the existing filesystem loader for operator-only POST /api/games registration
and reload; expose GET /api/games/requirements for onboarding tools. Require a
matching built-client digest and full native runtime. Keep the games tree and
module execution under operator control, not request-supplied code. No separate
homepage registry: HomeScreen derives one card per GET /api/games entry.

Alternatives rejected: unvalidated manifest uploads, publicly callable reload,
client-only placeholders advertised as multiplayer games, and independent card
configuration that can drift from the server catalog.

Compatibility: legacy manifest loading and non-strict loader tests continue to
work. Production scans/reloads now require title, description, real integrity
hashes and an authoritative runtime. Existing manifests failing these checks
must be updated before file-based publication. Compiled-in validated catalog
entries remain available. Read-only catalog access remains public; mutation is
disabled until the operator configures a separate credential.

Evidence: contracts/SDK/catalog tests, HTTP registration tests covering auth,
traversal, invalid manifests, duplicates, missing runtimes and session launch,
plus the Playwright homepage-card-to-session test. See game-registration.md.