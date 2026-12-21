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
- Valid manifest/SDK versions, dotted IDs, integer player limits, capability
  arrays and `authoritative-ws` transport. The client SHA-256 must match the
  staged bundle; registration does not accept build placeholders.
- Serve that same bundle at `/games/<directory>/client.js` beneath the platform
  web base, plus all referenced assets. Staging backend files alone does not
  deploy browser assets. Keep the runtime dependencies installed server-side.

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
  "capabilities": { "rendering": ["dom"], "transports": ["authoritative-ws"], "agentRoles": ["player", "observer"] }
}
```

Use `PublishedGameManifest` from contracts for published manifests. Use
`validateManifest(manifest, { requireGameCard: true })` from game-sdk for the
publication gate. Legacy SDK loading still accepts manifests without card
copy, but the API and published catalog do not. `validateGameCard` and the
length constants are exported from contracts for tool authors.

## API

Routes below are service-relative; public URLs start with `/play-platform`.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/games/requirements` | Machine-readable registration rules, fields, limits and acceptance gates |
| GET | `/api/games` | Published manifests including homepage metadata |
| POST | `/api/games` | Register one trusted staged game directory |
| POST | `/api/games/reload` | Rescan staged native games using the same strict checks |
| POST | `/api/session` | Start a listed game using `{ "gameId": "org.example.word-circle" }` |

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