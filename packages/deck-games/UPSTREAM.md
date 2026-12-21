# Game Deck Native Ports

Source: https://github.com/kggalvin/gamebrain
Revision: `65eda333a0bdeca0e77177237356fb5663c2a733`
Original directory: `playtest/experiments/`

The `src/rules/` modules are unmodified upstream sources. The native adapters
are `src/runtime.mjs` and `src/client.mjs`. Original notices are retained.
No repository-wide license was found at this revision; public availability
does not establish redistribution permission.

These 24 games use platform sessions, host permissions, server-owned clocks,
per-player views, shared invites and the existing LiveKit media room. The
client uses `GameContext.media` video tracks inside the original canvas
renderers. Microphone publication and playback remain shell-owned. Plugin
disposal detaches video elements and closes only game-created tone audio;
it never stops a session track. PeerJS, upstream rooms and private storage
are not imported into the client bundle.

## Acceptance

- `node --test scripts/deck-games.test.mjs`: all 24 complete multiplayer and
  solo rounds, deterministic restore, private views, permissions and invalid
  inputs. Existing imported games remain unchanged.
- `npm run test:gameplay -- <slug>`: each game's independent desktop host and
  mobile guest launch from the catalog, join, start, submit input, receive
  authoritative snapshots and switch away. Hotel Portage additionally draws
  actual synthetic LiveKit video tracks and preserves enabled microphones
  across a switch. The existing `media` case checks track continuity.
- `npm run test:game-cards`, `npm test`, `npm run typecheck`.

Original camera segmentation/body steering is not included in these ports;
they render session camera video and retain pointer and keyboard controls.
Synthetic-device tests do not certify real devices or off-LAN connectivity.
On this host, public signaling resolves locally. Production browser tests need
`PLAY_PLATFORM_LOCAL_NETWORK=1` to grant Chromium's Local Network Access
permission explicitly; without it, Chromium blocks signaling before WebRTC
connects. This setting affects the test browser only.

## Design

The premise, controls, scoring and round duration come from each upstream
game definition. Up to eight authenticated players explicitly join the table;
the platform host starts or restarts rounds. A lone player gets one to seven
rule-driven partners. Late joins enter the next round. Disconnected seats
retain their place and last coordinates for reconnect; start a fresh game
instance to clear the table. Session membership remains managed by the
platform. Observers cannot mutate and see
no board for hidden-information games.

Only bounded coordinates, button flags, and an action index cross the client
boundary. Actor identity comes from the authenticated action context. A round
token rejects delayed inputs after restart. The server advances the original
20 Hz simulation to its own elapsed time on each platform clock callback.
Random generator state is checkpointed, not sent on the wire. Private game
views hide other participants' input events and secret decisions.