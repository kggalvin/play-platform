# ADR-010 · One portal with original game clients

Game Deck pilot in the fork of [videohead/play-platform](https://github.com/videohead/play-platform/tree/482ed02dffe9472ac9f304bec1fedae8d19f7fed). The upstream contracts and default application remain unchanged.

## Player experience

[Jackbox’s joining instructions](https://support.jackboxgames.com/hc/en-us/articles/15794759479959-How-do-I-join-a-game) give everyone a familiar address and a short code. [Its hosting guide](https://www.jackboxgames.com/how-to-play) describes the shared display and personal controllers. These roles make the player’s first decision small. Enter the code on the screen and choose a name.

Our players perform on camera. Each needs a full stage, private information and local audio controls. We retain one entry point and move the group together. The four letters identify the group across titles. Keep a small bar visible with the current code and an exit. Only the host gets the game switcher. On mobile, the game keeps the remaining viewport, including its own controls and composition.

## Decision

Use the existing SessionManager for authenticated membership, the media room identity, switch epochs and instance changes. Create and join return an opaque credential for that tab. State, profile, switch, ready and leave require it. Only the host can switch or publish the private game invitation. A switch advances the epoch, so a late host callback cannot send players into an old scene. The room code is the only invitation shown to players.

The three games already have different signaling protocols, role handling and graphics. The fork’s catalog clients are separate implementations. Choosing their matching titles alone cannot preserve the original layout. For this pilot, serve tracked Game Brain assets from an adjacent trusted checkout. Mount one same-origin frame and let the original host open a private game. Once ready, register its short internal code as the sole action of this platform game instance. Guests follow it. Closing the old frame releases its media. No game source or third-party art is copied into this fork.

The platform owns room membership and switching. Native games still own their own play, roles, scores and peer admission. A four-letter code is insufficient public access control. The renderer uses specific native selectors and must be retested when those change.

## Green room and shared media

The portal adds authenticated operations for profile edits, game actions and LiveKit credentials. Only a player's own name and optional AI friend can be updated, and only while in the lobby. The friend’s name, style and icon accompany the room roster. The private conversation stays in the browser.

The browser holds one LiveKit connection for the session and publishes prepared video with a name specific to the game and switch epoch. A switch stops all outgoing clones and old subscriptions. Opted-in camera hardware can stay active. Video may briefly disappear while a new scene loads. Turning off the camera cancels future sharing. Immediate local cleanup also runs if a leave request fails.

The native clients keep their original masks, game controls, audio and data channels. The adapter in `game-video.js` replaces their video senders with a single LiveKit publication. It exchanges participant IDs in native media announcements and limits subscriptions to peers in both rosters. The portal accepts only the current epoch's tracks. An untrusted deployment needs stronger binding of native IDs to authenticated participants and server-side media eviction. The green room and Charades use the relay for both cutouts and room-wide audio. The three native games never publish a room-wide microphone through this adapter. Their existing private routing and sound effects remain intact.

## Runtime and notifications

Charades uses the upstream server runtime with a small director extension. Its per-seat snapshots hide prompts from guessers. The host can set the next duration and deck or end a round. AI drafts run locally. Only a host-approved change goes to the server. A stale action cannot cross an epoch. Departures release the acting seat. Reloading the host retains the running round.

The portal's WebSocket only sends change notices, never credentials in the URL, room contents or private prompts. Each participant retrieves their own snapshot using the existing authenticated API. A slower polling path covers missed notices and disconnections. This portal does not change the upstream WebSocket protocol.

## Alternatives and next tests

A client rewrite would duplicate the visual work. A blanket transfer of mic handling would put Graphogram’s private audio at risk. The current hybrid keeps its tested private channels at the cost of maintaining peer connections and external signaling. For a broader release, replace selector-based mounting with explicit lifecycle hooks and verify selective relay audio on real devices before retiring the native audio paths. Keep shared inference and speech separately opt-in and budgeted.

Run `npm run test:deck` and the [browser rehearsals](../../apps/game-deck/README.md) after changing either repo. Stop the separate portal and [its local relay](../../apps/game-deck/SFU.md) to roll back. With no relay configured, the original clients retain peer video. Neither the original Pages project nor the upstream deployment is changed.
