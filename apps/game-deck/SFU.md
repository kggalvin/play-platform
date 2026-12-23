# Local LiveKit for Game Deck

This setup runs one relay on this computer. Use two browser profiles here to rehearse. Phones and remote guests need a separate deployment with reachable media ports, secure signaling and network tests.

## Start

Use a regular Linux account with a systemd user session on arm64 or amd64. The launcher uses Bash, curl, OpenSSL, flock, tar and sha256sum. From the repository root, first complete the [Game Deck setup](README.md). Then run the following commands.

```sh
scripts/deck-sfu.sh start
npm run test:deck
DECK_PORT=4319 node --env-file="$HOME/.local/state/game-deck/sfu.env" apps/game-deck/server.mjs
```

Open [the local portal](http://127.0.0.1:4319/) in two browser profiles. If the portal already runs on that port, use the existing instance or choose another free port. Load the environment file at server startup to enable media.

The launcher verifies the [official LiveKit 1.14.1 archive](https://github.com/livekit/livekit/releases/tag/v1.14.1) against its published release digest and caches it under `~/.local/state/game-deck/`. The same private directory holds a randomly generated key and secret in `sfu.env` and `sfu.yaml`. Keep those files off the web server and out of Git. Room members receive short-lived seat credentials from the portal.

## Check

```sh
scripts/deck-sfu.sh status
ss -lntup | grep -E ':1798[02] '
DECK_URL=http://127.0.0.1:4319/ python3 scripts/deck-sfu-smoke.py
```

Expect signaling at `127.0.0.1:17980` over TCP and WebRTC at `127.0.0.1:17982` over UDP. The launcher disables the WebRTC TCP listener and limits the UDP multiplexer to loopback.

The test uses the same Python Playwright and Chromium installation as the [portal smoke test](README.md). Set `CHROME` to select a browser executable. Two isolated contexts create a room, join, obtain real media grants and verify seat identities. The guest must decode simulated camera video and microphone audio. The test covers the server and media connection independently of game layouts, switching and private audio controls.

## Stop

Stop the portal process you started with Ctrl+C. Run `scripts/deck-sfu.sh stop` to stop only the transient `game-deck-sfu.service` user unit. The next start reuses the cached release and local credentials.
