# Little Games Projects

All 19 Game Deck entries have their own folder. Sources are pinned to
[kggalvin/gamebrain](https://github.com/kggalvin/gamebrain) revision
`6438de51aed81cfac9285aba28784d94690f5f09` and preserved once in
`../vendor/gamebrain`. Each project's `index.html` uses that shared runtime
and assets through a local base URL. `upstream.json` records provenance;
`UPSTREAM.md` records the source location and migration status.

These are actual standalone game entries, not renamed movement starters.
They are NOT native platform session ports: legacy rooms, media, AI pairing,
and browser storage retain upstream behavior. They are intentionally not
registered in the authoritative session catalog. The existing native
Graphogram state-only trial remains separate and unchanged.

| Folder | Game | Status |
| --- | --- | --- |
| [graphogram](graphogram/UPSTREAM.md) | Graphogram | Standalone original plus native state-only trial |
| [sherlock-hmmms](sherlock-hmmms/UPSTREAM.md) | Sherlock Hmmms | Standalone |
| [witches-brew](witches-brew/UPSTREAM.md) | Witches Brew | External Morphazoid redirect only |
| [green-screen](green-screen/UPSTREAM.md) | Green Screen | Standalone |
| [semantic](semantic/UPSTREAM.md) | Semantic Systems | Standalone |
| [charades](charades/UPSTREAM.md) | Charades | Standalone |
| [dunno](dunno/UPSTREAM.md) | Dunno | Standalone |
| [improv](improv/UPSTREAM.md) | Improv Studio | Standalone |
| [mafia](mafia/UPSTREAM.md) | Mafia | Standalone |
| [shape-tag](shape-tag/UPSTREAM.md) | Shape Tag | Standalone |
| [cold-read](cold-read/UPSTREAM.md) | Cold Read | Standalone |
| [sticky-fingers](sticky-fingers/UPSTREAM.md) | Sticky Fingers | Standalone |
| [outta-body](outta-body/UPSTREAM.md) | outta body | Standalone with all 12 experiment modes |
| [marionettes](marionettes/UPSTREAM.md) | Marionettes | Standalone |
| [ant-farm](ant-farm/UPSTREAM.md) | Ant Farm | Standalone |
| [over-your-shoulder](over-your-shoulder/UPSTREAM.md) | Over Your Shoulder | Standalone |
| [borrowed-voices](borrowed-voices/UPSTREAM.md) | Borrowed Voices | Standalone |
| [pirate-choir](pirate-choir/UPSTREAM.md) | Pirate Choir | Standalone |
| [chatbots](chatbots/UPSTREAM.md) | Just Between Us Chatbots | Standalone |

## Preview

From the play-platform root:

```sh
docker compose -f compose.little-games.yaml up -d
docker compose -f compose.little-games.yaml logs preview
docker compose -f compose.little-games.yaml down
```

Open `http://127.0.0.1:18943/games/dunno/` or substitute any folder name.
Forward port 18943 through VS Code/SSH when using a remote host. Camera and
microphone need localhost or HTTPS. The preview is read-only, bound to loopback,
and does not restart automatically. No public routes or existing services are
changed. It serves only games and the preserved upstream tree, not platform
configuration or secrets. The upstream lobby is available at
`http://127.0.0.1:18943/vendor/gamebrain/playtest/`.

## Tests

```sh
docker run --rm -v "$PWD":/app:ro -w /app test-utilities npm run test:little-games
docker run --rm -v "$PWD":/app -w /app test-utilities npm test
docker run --rm -v "$PWD":/app:ro -w /app \
  -e PLAYWRIGHT_MODULE=/usr/local/lib/python3.12/site-packages/playwright/driver/package \
  test-utilities node scripts/little-games.browser.mjs
```

Verified on import:
- 20 per-game inventory/provenance/entry checks passed.
- 214 upstream tests passed.
- 83 platform regression tests passed (includes the 20 setup checks).
- All 18 standalone pages loaded in Chromium with controls, nonempty content,
  no missing local dependency responses, and no uncaught startup exceptions.
- Witches Brew's external destination was intercepted and verified; the
  external instrument itself was not tested or imported.
- Desktop/mobile screenshots were captured; visual inspection was unavailable.
- Production shell build passed with the existing large-bundle warning.

Browser startup is not a full gameplay certification. Real camera/microphone,
tracking, multiplayer across networks, AI pairing, privacy, timing, and all
individual experiment interactions still require game-specific acceptance.

## Ownership and Publication

No little-games or trial source was modified, and the original published URLs
and ratings remain intact. All upstream third-party notices are retained.
No root license was found at the pinned revision: confirm permission before
redistributing/publishing these imported sources. Public visibility alone is
not a license. Witches Brew's instrument source must be obtained separately.

Do not rerun the importer over these projects: it deliberately refuses existing
destinations. Future upstream updates need a reviewed revision change and tests.
See [migration requirements](../docs/little-games-integration.md) for native
session adapters, media privacy and agent integration.