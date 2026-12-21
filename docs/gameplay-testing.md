# Selective Gameplay Tests

Run native Playwright gameplay tests using the shared `test-utilities` image.
Each selected test gets its own browser, independent host/guest contexts and
a fresh platform session launched from that game's homepage card. Tests do
not depend on another game having run first. Media-dependent game cases opt
into synthetic devices; the separate `media` test checks cross-game continuity.

Every published game must declare its case. The selector below is the
`tests.gameplay` value in the game's manifest, and registration rejects a game
whose manifest does not name one; see
[required tests](game-registration.md#required-tests) for what the case must
cover. Adding a game means adding its selector to
`scripts/native-gameplay.browser.mjs`, not only staging files.

From the play-platform root, prepare the isolated stack once:

```sh
docker run --rm -v "$PWD":/app -w /app test-utilities npm run build
docker compose -f compose.integration.yaml up -d
```

Run only the affected game, several selected cases, or the full inventory:

```sh
docker run --rm --network host -v "$PWD":/app:ro -w /app test-utilities npm run test:gameplay -- dunno
docker run --rm --network host -v "$PWD":/app:ro -w /app test-utilities npm run test:gameplay -- charades improv
docker run --rm --network host -v "$PWD":/app:ro -w /app test-utilities npm run test:games
docker run --rm -v "$PWD":/app:ro -w /app test-utilities npm run test:gameplay -- --list
```

| Selector | Coverage |
| --- | --- |
| `movement` | Two-player movement, authoritative fanout and canvas pixels |
| `graphogram` | Native trial's shared links and positions, not private audio |
| `dunno` | Five rounds, synchronized questions, locked answers, scoring and snapshot privacy |
| `charades` | Private wire prompts, guesses, awards, rotation, pass, custom prompts and mobile layout |
| `charades-timeout` | Separate real 60-second server timeout with no unearned points |
| `improv` | 48 exercises, shared selection, offers, custom exercises, resets and mobile layout |
| `marionettes` | Shared drag, two-hand puppets, costumes, local tracker, manual fallback and switch disposal |
| `sticky-fingers` | Shared strings, instrument and pluck fanout, opt-in audio, tracker and resource cleanup |
| `media` | Synthetic two-way video, microphone publication, track continuity and plugin disposal through game switches, device shutdown |

`npm run test:games`, `npm run test:gameplay -- --all`, and the existing
argument-free `npm run test:gameplay` run the same complete inventory, including
the slow timer and media cases. Every test reports separately in TAP. A failure
does not prevent remaining selected tests from reporting; any failure yields
a nonzero exit. Unknown selectors fail before browser startup.

The all-tests run covers the native cases above, not all 19 imported standalone
games. Add a named independent case when each native port is implemented.
The movement variant shares the movement runtime; its individual homepage
entry is covered by `test:game-cards`.

Set `PLAY_PLATFORM_URL` to override `http://127.0.0.1:18941`. `ARTIFACTS` controls
screenshots (default `/tmp/native-gameplay` inside the container); bind-mount a
directory to retain them. `PLAYWRIGHT_MODULE` can override the shared image's
bundled Playwright module. Unavailable servers or media fail rather than skip.
Synthetic media does not certify real devices or connectivity across networks.

After server/runtime changes, rebuild and restart the integration `session`
service. Rebuild game bundles after client changes. When finished:

```sh
docker compose -f compose.integration.yaml down
```

Unit tests (`npm test`) and homepage checks (`npm run test:game-cards`) remain
separate from gameplay. Use focused cases during development and the full run
for shared-runtime/media changes or release validation.