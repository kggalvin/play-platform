# Little Games Integration

Date: 2026-12-20. Backlog: SDK-001, SDK-002, INT-001.

## Source import follow-up

The upstream source has now been found at `https://github.com/kggalvin/gamebrain`
and pinned to `6438de51aed81cfac9285aba28784d94690f5f09` under `vendor/gamebrain`.
All 19 menu games have individual folders and original standalone entrypoints
under `games`; Witches Brew remains an external redirect. The existing native
Graphogram trial is preserved. See [game index](../games/README.md) for preview
commands, per-game status, test evidence and publication constraints. This
source setup does not yet replace the legacy multiplayer with platform sessions.

## Delivered test game

`games/graphogram` ports move/link behavior from
`/opt/trial-projects/little-games-integration/games/graphogram-trial` into the
real GameRuntime and GamePlugin contracts. It is a state-only test game, not
the published Graphogram experience. The original trial remains unchanged.
The catalog ID is `org.little-games.graphogram`.

Platform authority owns revisions, deduplication, authenticated actors and
instance fencing; the trial's mock bridge is not used. Players enter via a
move (including zero move). Link sources come from the authenticated actor;
optional legacy `fromId` must match. Positions are bounded integers; links
require two entered players and are undirected/deduplicated. Snapshots restore
correctly. Clients dispose their own DOM/listeners without disposing media.
Voice links are visual shared state ONLY: they do not route or publish audio.

Clients are built into real bundles, served in development and production,
with relative entrypoints and actual SHA-256 values in catalog manifests.

## Non-destructive ownership

`/opt/dev-projects/little-games` is a static menu, not a checkout of all game
sources. Its menu links to GitHub Pages gamebrain releases and its Docker image
contains only the site. No little-games source, Compose file, port, published
URL, invite, rating storage, or service was changed by this integration. No
Traefik or production authentication policy changes were made.

Keep the menu and legacy games independent. Do not move their files, symlink
their source into platform games, replace their URLs, or reinterpret PeerJS
invites as platform invites. Add a separately labeled platform option only
after each port passes its gates. Existing ratings remain in their origin's
localStorage with existing export/import behavior.

## Initialize new games

From the play-platform root:

```sh
docker run --rm -v "$PWD":/app -w /app test-utilities npm run game:init -- word-circle
docker run --rm -v "$PWD":/app -w /app test-utilities npm install --ignore-scripts --no-audit --no-fund
docker run --rm -v "$PWD":/app -w /app test-utilities npm test
```

The initializer creates `games/word-circle` from the local movement starter.
It rejects path-like names, existing directories and a symlinked games root.
It never writes into little-games. Generated runtime, client, package and tests
are independently editable. Workspace discovery and `build:games` automatically
compile and bundle new game directories.

Publication is explicit: add the workspace dependency and TypeScript reference
to session-service, then register its runtime and manifest in the catalog using
`clientManifest(name)`. New code is not automatically server-allowlisted.
Rebuild the service and shell together for release; rebuild bundles before
restarting the service so manifest hashes describe the delivered bytes.

## Requirements for existing games

1. Obtain permission/license and pinned sources for each published game,
   including assets, workers, WASM and relative paths. The menu alone is not
   enough. Preserve notices and leave old origins/invitations operational.
2. Create ports in `play-platform/games/<name>`. Separate shared rules from
   browser rendering, masking, gesture detection, beat scheduling and capture.
   Use server-authenticated actions; do not trust payload actor IDs or scores.
3. Define action schemas, player limits, agent roles, private state, reconnect
   behavior and departed-player handling. This trial lacks roster removal:
   entered voices remain in game state when participants leave.
4. Complete media ownership before voice-game ports: deliver the actual LiveKit
   signaling URL, connect outside React render, await connection before
   publishing, attach remote tracks, and stop failed captures. Enforce private
   subscriptions server-side. Broadcasting private audio and muting locally is
   not an acceptable implementation of Graphogram links.
5. Wire the MCP HTTP server to an authenticated PlatformBridge and expose game
   action schemas. Test real MCP player/observer and cross-session behavior.
   The gateway exports startup functions, but its Docker entrypoint does not
   invoke them. Unit tests do not prove an operational external gateway.
6. Harden deployment: durable stores (currently in-memory), token expiry and
   revocation, reconnect UX, repeatable group invitations, payload/rate limits,
   and browser verification of downloaded bundle integrity. SDK validation
   currently checks hash format, not downloaded bytes.
7. Gate each port on two-browser joins, reconnects, duplicate/stale actions,
   observer denial, instance fencing, disposal, mobile rendering and actual
   media continuity across switches and two networks. This trial does not sign
   off M1/M2 media or M3 external MCP.

Recommended sequence: retain Graphogram's state-only trial; port a small shared
state game such as Sherlock Hmmms after pinning sources and defining private
state/voting; then Graphogram audio after privacy gates; camera-heavy games and
Witches Brew remain external until device, timing and asset-path tests pass.
The actual menu uses `playtest/sherlock-hmmms.html`, not the older integration
plan's `sherlock-hums` spelling.

## Verification

```sh
docker run --rm -v "$PWD":/app -w /app test-utilities npm test
docker run --rm -v "$PWD":/app -w /app test-utilities npm run build -w apps/browser-shell
docker compose -f compose.integration.yaml up -d
docker run --rm --network host -v "$PWD":/app:ro -w /app \
  -e PLAYWRIGHT_MODULE=/usr/local/lib/python3.12/site-packages/playwright/driver/package \
  test-utilities node games/graphogram/test/browser.mjs
docker compose -f compose.integration.yaml down
```

The isolated preview uses loopback ports 18940/18941, an independent Compose
project and test-only credentials; it intentionally has no media server.
The browser test supports `PLAY_URL` and `ARTIFACTS` overrides. Remove the
preview after testing and never repoint public routing to it.

Evidence: 60 automated tests passed, including a generated starter's compile
and tests and overwrite/path guards. Two real browsers passed shared links,
movement, desktop/mobile nonblank canvas checks, no horizontal overflow,
switching away/back, single-canvas disposal and persistent media-room identity.
Production shell build passed with an existing large-bundle warning. Actual
audio continuity and external MCP transport remain unverified as noted above.

## Public page and auth

The public page initially requested `/assets/...` outside `/play-platform/`,
receiving HTML from another app. The existing source prefix correction was
built and deployed to the web service only. Public Graphogram mounting and an
accepted revision-1 action confirmed participant authentication works.
Microphone failures are separate: the current shell calls
`Room.connect(session.mediaRoomId, session.mediaToken)`, passing a room ID where
a signaling URL is required. Do not disable auth to work around this error.

Pre-update web image retained for rollback:
`sha256:89e2cc0ff712412125b9dc368eee578c96a75bbff65ba4c317986b0f8b0f8ce2`.
No session-service or LiveKit restart was requested for that web update.