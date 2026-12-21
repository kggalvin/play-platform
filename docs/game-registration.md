# Game Registration SDK and API

Adding a game is not complete until it has a valid homepage Game Card and
launches from that card into a platform session. The authoritative catalog is
the single registry: `GET /api/games` feeds both HomeScreen and Switch Game.
Do not add a separate hardcoded homepage card list.

## Base requirements

- Native game folder under the operator-controlled `GAMES_DIR`.
- Manifest at `manifest.json` (or `client/manifest.json`).
- Built browser module at `client.js` (or `dist/client.js`) exporting `create()`
  and implementing the SDK initialize/start/pause/resume/stop/dispose lifecycle.
- Trusted ESM runtime at `runtime.js` (or `dist/src/index.js`) exporting an
  object with create/validateAction/applyAction/snapshot/restore/shutdown.
- Nonblank, single-line `title` (maximum 80 characters) and `description`
  (maximum 240 characters) describing implemented gameplay, not planned features.
- A `tests` block naming the suites that gate the game's releases: the
  Playwright `gameplay` selector and the compiled authoritative `unit` suite.
  See [required tests](#required-tests).
- Valid manifest/SDK versions, dotted IDs, integer player limits and capability
  values drawn from the closed vocabularies below. The client SHA-256 must match
  the staged bundle; registration does not accept build placeholders.
- Serve that same bundle at `/games/<directory>/client.js` beneath the platform
  web base, plus all referenced assets. Staging backend files alone does not
  deploy browser assets. Keep the runtime dependencies installed server-side.

Capabilities are closed sets, not free-form strings. A game may declare only
what the platform implements, so an aspirational capability fails registration
instead of being advertised to agents and the homepage:

| Field | Accepted values |
| --- | --- |
| `capabilities.rendering` | `dom`, `canvas2d`, `webgl` |
| `capabilities.transports` | `authoritative-ws` (required; the platform has no client-authority transport) |
| `capabilities.agentRoles` | `player`, `observer`, `dungeon-master` |

Example staged manifest:

```json
{
  "manifestVersion": "0.1.0",
  "id": "org.example.word-circle",
  "version": "0.1.0",
  "sdkRange": ">=0.1.0 <0.2.0",
  "title": "Word Circle",
  "description": "Take turns adding a word to the shared story.",
  "client": { "entrypoint": "./client.js", "integrity": "sha256-REPLACE_WITH_ACTUAL_64_HEX_DIGEST" },
  "server": { "moduleId": "org.example.word-circle-runtime", "version": "0.1.0" },
  "players": { "min": 1, "max": 8 },
  "capabilities": { "rendering": ["dom"], "transports": ["authoritative-ws"], "agentRoles": ["player", "observer"] },
  "tests": { "gameplay": "word-circle", "unit": "games/word-circle/dist/test/word-circle.test.js", "players": 2 }
}
```

Use `PublishedGameManifest` from contracts for published manifests. Use
`validateManifest(manifest, { requirePublication: true })` from game-sdk for the
publication gate: it checks card copy, the `tests` block and the capability
vocabularies together. `requireGameCard` and `requireTests` enable those checks
individually; plain `validateManifest(manifest)` is the bare schema used when
loading an already-trusted plugin, so an SDK upgrade does not stop running
instances. `validateGameCard`, `validateGameTests` and the vocabulary constants
are exported from contracts for tool authors.

## Required tests

A game is not publishable until its manifest names both suites and they exist.
The manifest declares them so the acceptance gate is discoverable from the
catalog instead of from tribal knowledge.

| Field | Meaning |
| --- | --- |
| `tests.gameplay` | Lowercase hyphenated Playwright selector registered in `scripts/native-gameplay.browser.mjs` and runnable as `npm run test:gameplay -- <selector>` |
| `tests.unit` | Repo-relative path to the compiled authoritative runtime suite, run by `npm test` |
| `tests.players` | Optional integer of at least 2: the browser contexts the gameplay case drives |

The Playwright gameplay case must:

- launch from the homepage Game Card, not a hardcoded session URL
- drive at least two independent browser contexts in one session
- assert server-authoritative state, not only local DOM text
- leave no timers, listeners or canvases behind after a game switch
- fail rather than skip when the platform or a device is unavailable
- stand alone, without depending on another game having run first

See [Selective Gameplay Tests](gameplay-testing.md) for the harness, selectors
and commands.

## API

Routes below are service-relative. Public URLs are rooted at the platform's own
virtual host, `https://play-platform.videohead.duckdns.org`; the older
`/play-platform` path mount redirects there.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/games/requirements` | Machine-readable registration rules, fields, limits, capability vocabularies, test obligations and acceptance gates |
| GET | `/api/games/conformance` | Publication-gate result per catalog entry |
| GET | `/api/games` | Published manifests including homepage metadata |
| POST | `/api/games/scaffold` | Create a starter game directory that already passes the gate |
| POST | `/api/games` | Register one trusted staged game directory |
| POST | `/api/games/reload` | Rescan staged native games using the same strict checks |
| POST | `/api/session` | Start a listed game using `{ "gameId": "org.example.word-circle" }` |

Operator administration and dungeon-master narration share the registration
credential. These never mutate authoritative game state: a dungeon master that
needs a state change submits an action or proposes an event like any other actor.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/admin/sessions` | Live sessions with current game and participant counts |
| GET | `/api/admin/session/<id>` | One session in detail, including its roster |
| POST | `/api/admin/session/<id>/kick` | Revoke a participant token and drop its connection |
| POST | `/api/admin/session/<id>/notice` | Deliver a `message`, `dm-broadcast` or `phase` notice |

Notices arrive as the `session.notice` envelope. The host cannot be kicked
(`409`): removing them would strand the session with nobody able to switch
games or admit players. Without an operator credential these routes answer
`503`, and an unauthenticated call answers `401`.

Scaffolding writes a platform-owned starter, because an authoring agent cannot
upload code:

```http
POST /api/games/scaffold
Authorization: Bearer <operator credential>
Content-Type: application/json

{"directory":"word-circle","title":"Word Circle","description":"Take turns adding a word to the shared story."}
```

It returns `201` with the created `id`, file list and next steps, writing
`manifest.json`, `client.js`, `runtime.js` and `TESTS.md`. The manifest already
declares its `tests` block and a matching client digest, so `POST /api/games`
accepts it unedited. An existing directory is a `409`. Registering the starter
publishes a working placeholder, not finished gameplay: replace the runtime and
client, then register the declared Playwright selector in the harness.

Registration request:

```http
POST /api/games
Authorization: Bearer <operator credential>
Content-Type: application/json

{"directory":"word-circle"}
```

The body accepts only `directory`, a lowercase hyphenated direct child name,
not a path, URL, manifest override, source code or upload. Limit: 4096 bytes.
Successful registration returns `201 { "game": <published manifest> }`.
The verified client entrypoint is normalized to
`./games/word-circle/client.js`. Refresh the homepage to fetch its new card.

| Status | Meaning |
| --- | --- |
| 400 | Invalid request shape or directory name |
| 401 | Missing/incorrect operator credential |
| 409 | ID already published; no silent replacement |
| 413 | Request body too large |
| 415 | JSON content type required |
| 422 | Missing/invalid files, metadata, runtime, SDK range or integrity |
| 503 | Registration is disabled because no operator credential is configured |

Reload is operator-only as well; it returns 200 or 207 with per-directory
problems. Files are trusted executable code: only operators may write the
games tree. Checking exported runtime methods is not sandboxing or proof of
gameplay correctness. Client-only placeholders are not publishable through
the API, startup scan or reload.

## Operator administration and DM notices

The same operator credential authorizes `/api/admin/*`, so MCP gateway agents
holding it can administer and narrate sessions without inventing state: every
call lands on the same manager, durable store and fanout human clients use.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/admin/sessions` | Every live session with participant counts |
| GET | `/api/admin/session/:id` | Status: game, media room, epoch, participants and personas |
| POST | `/api/admin/session/:id/kick` | `{"participantId"}` — revokes the token and drops the socket; host removal is refused (409) |
| POST | `/api/admin/session/:id/notice` | `{"kind":"message"\|"dm-broadcast"\|"phase", ...}` — fans a `session.notice` envelope to connected clients |

Notices carry `kind`, optional `message` (message/dm-broadcast) or `phase`
plus optional `note` (phase). Nothing on this surface mutates authoritative
game state: a dungeon master that needs a state change submits an action or
proposes an event like any other actor. Status codes match the registration
table above (401 wrong credential, 503 surface disabled). The MCP gateway
exposes the same operations as `play_admin_*` and `play_dm_*` tools.

A minimal operator UI is served by the web container at
`/play-platform/admin/` (`apps/browser-shell/public/admin/index.html`, a
dependency-free static page). It calls the routes above with the operator
token typed into the page; the token is kept in `sessionStorage` only, never
in a URL or log. The page is `noindex`, never cached, and disabled server-side
(503) until a credential is configured.

## How-to-play guides

Every catalog game has a how-to-play guide in the interface. The home screen
shows a "How to play" disclosure under each game card (content in
`apps/browser-shell/src/game-help.ts`, keyed by game id; keep entries in sync
when a game's rules change). Stage games and hand games additionally expose
the guide inside a session: the stage client renders the engine's per-format
instructions via a "How to play" toggle, and the hand-games client renders a
built-in disclosure. Games without a guide entry fall back to manifest copy
only. Guide copy follows the upstream Game Deck one-liners
(https://kggalvin.github.io/gamebrain/playtest/) plus the platform runtime.

## Agent chat panel

The session sidebar carries an agent chat panel
(`apps/browser-shell/src/AgentChatPanel.tsx`). It talks to the gateway's
OpenAI-compatible `/v1` surface (ADR-007), which proxies completions to
LiteLLM and executes the `play.tools` catalog itself — so an agent here can
join the session, read state, submit actions, message players, and (with an
operator token) administer and narrate, exactly what the same bearer token
could do over MCP.

Connection settings (gateway token, model, base URL) live in
`apps/browser-shell/src/agent-settings.ts`, stored in `sessionStorage` only.
The token is the platform bearer (`GATEWAY_API_TOKEN`, or the operator
credential for admin and DM tools); it never lands in a URL or log. The base
URL defaults to the page origin because `/v1` is routed to the gateway on the
same host. Streaming is not supported by `/v1`; each turn is one
request/response, and tool executions the gateway ran come back in
`play_platform.tools_executed` and render as activity lines.

## Agent surfaces

Agents reach the platform through the gateway at `/mcp` (MCP Streamable HTTP)
and `/v1` (OpenAI-compatible). Both use the same bearer token, the same scope
checks and the same tool implementations, so neither can exceed the other.

| Scope source | Capabilities |
| --- | --- |
| `GATEWAY_API_TOKEN` | Play: read the session and catalog, read state, submit actions, message participants, propose events, request a switch |
| `GAME_REGISTRATION_TOKEN` | The above plus authoring (`play_admin_create_game`, `play_admin_register_game`, `play_admin_reload_catalog`), administration (`play_admin_list_sessions`, `play_admin_session_status`, `play_admin_kick_participant`) and dungeon-mastering (`play_dm_broadcast`, `play_dm_set_phase`) |

Creating, playing and dungeon-mastering a game are therefore all tool calls:

- Create: `play_admin_get_requirements`, then `play_admin_create_game` with a
  directory and card copy, then `play_admin_register_game` to publish it.
- Play: `play_session_join` with an invite token opens a real participant
  WebSocket, so `play_game_submit_action` takes the same validated path as a
  browser, and `play_game_get_state` returns what the session broadcast.
- Administer and dungeon-master: list and inspect sessions, remove a
  participant, narrate with `play_dm_broadcast`, and announce beats with
  `play_dm_set_phase`.

The `/v1` surface advertises only the tools the caller's scopes allow, executes
platform tool calls itself, and returns an `play_platform.tools_executed`
summary alongside the completion. Tools it does not own are returned
unexecuted for the client to run. Streaming is refused rather than silently
downgraded, and the tool loop is bounded.

```sh
curl -X POST https://play-platform.videohead.duckdns.org/v1/chat/completions \
  -H "authorization: Bearer $GATEWAY_API_TOKEN" -H 'content-type: application/json' \
  -d '{"messages":[{"role":"user","content":"Which games are on this platform?"}]}'
```

Set `LITELLM_CHAT_API_KEY` to enable `/v1`; without it those routes answer
`503`. `SESSION_SERVICE_URL` enables the live bridge; without it session-bound
and admin tools are denied rather than faked.

## Credentials and deployment

Configure `GAME_REGISTRATION_TOKEN_FILE` to a read-only secret file, preferably
under `/etc/play-platform/secrets`, mounted into the session-service through
a local Compose override. `GAME_REGISTRATION_TOKEN` is also supported for
injected environments. Neither is a browser setting or a participant token.
No production credential is generated or enabled automatically.

Registration changes the running catalog in memory. Staged valid games are
rediscovered at startup, so preserve/deploy their files. The API cannot upload
new runtimes or build/deploy web assets. Existing sessions retain their runtime
instances; newly created sessions use the updated catalog.

## Acceptance gate

Run the project's builds and unit tests in test-utilities, then start its
isolated integration stack and run:

```sh
docker compose -f compose.integration.yaml up -d
docker run --rm --network host -v "$PWD":/app:ro -w /app test-utilities npm run test:game-cards
docker run --rm --network host -v "$PWD":/app:ro -w /app test-utilities npm run test:gameplay
docker compose -f compose.integration.yaml down
```

`test:game-cards` checks every API entry has exactly one homepage card with its
title and description, clicks each card, verifies the selected game ID is
sent to session creation, and waits for its plugin to mount. `test:gameplay`
tests implemented game workflows separately; a card launch is not proof of
complete gameplay. Extend that suite when adding a new native game.

Run an individual case with `npm run test:gameplay -- <game-name>` or the
uniform release gate with `npm run test:games`. Each game has an independent
session; timeout and media checks are separately selectable. See
[Selective Gameplay Tests](gameplay-testing.md) for the Docker commands and inventory.