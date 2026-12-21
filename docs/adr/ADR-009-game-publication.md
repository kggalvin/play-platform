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

## Amendment: declared tests, closed capabilities, platform scaffolding

Status: implemented for v0.1.0 as games began arriving in volume.

Adding games quickly made two gaps costly. Card copy was gated but test
coverage was not, so a game could publish with no gameplay proof; and
capabilities were validated as "any string array", so a manifest could
advertise a transport nobody implemented (`p2p-webrtc-demo` shipped in the
movement manifest and the contracts example while no code served it).

The manifest now carries a required `tests` block naming the Playwright
`gameplay` selector and the compiled authoritative `unit` suite, so the
acceptance gate is discoverable from the catalog instead of from tribal
knowledge. Capability fields became closed vocabularies, and every declared
transport set must include `authoritative-ws`. `validateManifest` gained
`requirePublication`, which applies card, tests and vocabulary checks together;
`requireGameCard` and `requireTests` remain for partial gates, and the bare
schema still loads already-trusted plugins so an SDK upgrade cannot stop
running instances.

Because an authoring agent cannot upload code, `POST /api/games/scaffold`
writes a platform-owned starter whose manifest already satisfies the gate,
accepting only a directory name and card copy. `GET /api/games/conformance`
reports the gate result per catalog entry, which matters because compiled-in
entries bypass file registration: at adoption it read 1 of 14 compliant, making
the backlog visible rather than assumed.

Alternatives rejected: trusting authors to remember tests; free-form capability
strings; accepting uploaded game source; and silently passing compiled-in
entries that would fail file registration.

Compatibility: published catalog entries missing `tests` keep serving and keep
appearing on the homepage; they are reported as non-compliant and cannot be
registered through the file path until updated. The movement manifest dropped
its unimplemented transport.
