# Game Deck rehearsal

A host and up to seven guests can move between four activities with a single four-letter room code. One browser tab holds each person's seat. This build runs on one computer.

## Play

1. Open [Game Deck](http://127.0.0.1:4319/). Choose **Host a room** and enter a name. Open the same address in another browser profile or private window. Use the four letters and a different name.
2. In the **Green room**, use **Mic off** to open your mic to everyone and **Share cutout** to show video. A fallback crop may show some background. **Stop sharing** returns to a private camera preview.
3. In the **Dressing room**, preview a look, choose photographic cutouts, drag them and adjust their size. They stay where you put them. **Keep camera on and share in games** lets the next game use that picture after admission. Without that choice the camera stops on a switch. Turning the camera off cancels carry-over. A return to the lobby always makes the preview private. Each new activity starts with the mic off.
4. Change your name or choose **Make an AI friend** and **Save profile**. The roster includes the friend's name, icon and style. **Try a chat** runs on this device. Chat clears when closed or when a game opens. The friend stays in the lobby and occupies no seat.
5. The host chooses a card. In Graphogram, connect to a player before opening your microphone. In Sticky Fingers the host admits guests individually. In Sherlock Hmmms wait for the cast before starting. The three original games need internet access for peer signaling.
6. In Charades the first five players take active seats. Others watch. The actor sees a private prompt. Other players type or speak their guesses. A correct typed answer scores automatically. The actor can award a spoken answer. Under **Director**, the host chooses the next round length and can replace the prompt deck. Try **AI draft** with a setting, edit the result and select **Apply to next round**. The host can end a round without points. The small on-device model used here and in private chat loads about 94 MB on first use and can wander off topic.
7. Use **Games** to switch titles or **Back to room** to return together. **Leave room** releases a guest seat. **End room** closes the room for everyone. A browser refresh preserves the seat. A host refresh restarts a native game but preserves a Charades round. If Sherlock needs an audio gesture, press **Try again**.

## Run

From the repository root on Linux with Node 22+, Git and a systemd user session, run the following.

```sh
npm ci
npm run studio
```

The launcher uses [Game Brain revision 09d414a](https://github.com/kggalvin/gamebrain/commit/09d414a7c04267cc4fce539ffcfa78053801fd70) if it needs to fetch assets. A sibling checkout named `gamebrain` takes precedence. To choose a different trusted checkout, set `GAMEBRAIN_ROOT` to its absolute path. Set `DECK_PORT` to change the default 4319. See [LiveKit setup and shutdown](SFU.md) for binary verification and local credentials.

A lighter mode is available via `npm run deck` on port 4317 with an existing Game Brain checkout. With no LiveKit configuration the original three games use their own peer media. Green room and Charades video and voice are unavailable in this mode.

## Verify

```sh
npm run test:deck
# Start npm run studio in a second terminal before the browser checks.
python3 -m pip install playwright
python3 -m playwright install chromium
export DECK_URL=http://127.0.0.1:4319/
python3 scripts/deck-sfu-smoke.py
python3 apps/game-deck/smoke.py
python3 apps/game-deck/audio-check.py
```

Use a virtual environment if needed. Set `CHROME` to a local Chrome executable or use Playwright's Chromium. `DECK_SHOTS` can point to an existing directory for screenshots. The tests use synthetic devices. The last check uses three browser contexts and a generated tone to verify Graphogram private audio, Everyone, explicit Charades audio and silence on switches.

## Boundaries

The room server listens on loopback. The invitation cannot be used on a second computer or phone. The pilot uses in-memory rooms, short codes for trusted testers, short-lived media credentials and browser cleanup. Closing a tab without leaving can reserve the seat for up to ten minutes. Before remote use, add access controls and rate limits, enforce immediate media eviction on the server, configure HTTPS, secure signaling and a reachable relay, then verify privacy and connectivity across networks. Static Pages cannot host these services.
