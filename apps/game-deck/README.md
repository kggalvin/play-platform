# One code for the whole table

The host opens a room, then chooses games for everyone. Each player sees the original Game Deck game on their own screen. The host can play on the same screen they use to run the room.

## Run locally

Use Node 22 or newer and Git. From this repository’s root, with a sibling folder named `gamebrain` containing the [Game Brain checkout](https://github.com/kggalvin/gamebrain), run the following commands.

```sh
npm ci
npm run deck
```

For a different checkout, set `GAMEBRAIN_ROOT` to its absolute path. Set `DECK_PORT` to change the default port of 4317. This pilot binds to 127.0.0.1. The original games use the internet for PeerJS signaling. The local room service needs no LiveKit credentials or AI keys. The adapter uses the published DOM of Game Brain revision [09d414a](https://github.com/kggalvin/gamebrain/commit/09d414a7c04267cc4fce539ffcfa78053801fd70).

1. Open [Game Deck](http://127.0.0.1:4317/) and choose **Host a room**. Enter a name.
2. Open the same address in another browser or a private window on this computer. Enter the four letters and a different name. **Copy local invite** pre-fills the code. Up to eight people can hold seats.
3. The host chooses a card. Keep the tab open. In Sticky Fingers, the host admits each arrival. In Sherlock, wait for the cast before starting the show. A player who arrives after the show starts can join the next game.
4. Use **Games** in the top bar to switch titles or go **Back to room**. The old round ends and the room code stays the same. Each game starts with its microphone off. Camera sharing is opt-in.
5. **Leave room** releases a guest seat. **End room** closes the room for everyone. Closing a tab without leaving can reserve the seat for up to ten minutes.

A page refresh on the host reopens the active game with a new round. A guest refresh reuses the portal seat. If Sherlock needs an audio gesture, press **Try again**. Scores, per-game AI settings and microphone routing belong to each original game.

## Green room workshop

Choose **Preview camera** for a private mirror. Try a look, add photographic cutouts, drag them and adjust their size. They stay where you put them. Choose **Keep camera on and share in games** to send this picture to each game you enter. Without that choice the camera stops on launch. Games still apply their own masks, cropping and color treatment. Guests can briefly lose sight of you while the new game connects. **Stop camera** and the in-game off button both cancel sharing. Returning to the lobby makes the mirror private again.

Change your display name or choose **Make an AI friend**, then **Save profile** to update the roster. The room can see the friend’s name and icon. **Try a chat** is private. First send loads about 94 MB for a small on-device model. Closing chat or opening a game clears the conversation. The friend stays in the lobby and occupies no seat.

## Verify

```sh
npm run test:deck
# Keep npm run deck running in another terminal for this test.
python3 -m pip install playwright
python3 -m playwright install chromium
python3 apps/game-deck/smoke.py
```

Use a virtual environment if needed. `CHROME` may name a local Chrome executable. `DECK_URL` can point to a different local port. Set `DECK_SHOTS` to an existing directory for screenshots. The test uses two separate browser contexts, one at phone width, and simulated media. It checks for local and remote video in each game, one camera capture per participant, camera shutdown, private preview, room return and a failed leave request. No speech generation is requested.

## Boundaries

The invitation only works on this machine. The four letters are an invitation for a trusted group. This pilot has in-memory sessions, a short code space and no public anti-abuse service. Deploying to remote players needs a private HTTPS origin, join rate limits, appropriate access control and a tested network relay path. Static Pages alone cannot run the Node session service.
