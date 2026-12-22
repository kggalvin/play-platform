# ADR-010 · One portal with original game clients

Game Deck pilot in the fork of [videohead/play-platform](https://github.com/videohead/play-platform/tree/482ed02dffe9472ac9f304bec1fedae8d19f7fed). The upstream contracts and default application remain unchanged.

## Player experience

[Jackbox’s joining instructions](https://support.jackboxgames.com/hc/en-us/articles/15794759479959-How-do-I-join-a-game) give everyone a familiar address and a short code. [Its hosting guide](https://www.jackboxgames.com/how-to-play) describes the shared display and personal controllers. These roles make the player’s first decision small. Enter the code on the screen and choose a name.

Our players perform on camera. Each needs a full stage, private information and local audio controls. We retain one entry point and move the group together. The four letters identify the group across titles. Keep a small bar visible with the current code and an exit. Only the host gets the game switcher. On mobile, the game keeps the remaining viewport, including its own controls and composition.

## Decision

Use the existing SessionManager for authenticated membership, the media room identity, switch epochs and instance changes. Create and join return an opaque credential for that tab. State, profile, switch, ready and leave require it. Only the host can switch or publish the private game invitation. A switch advances the epoch, so a late host callback cannot send players into an old scene. The room code is the only invitation shown to players.

The three games already have different signaling protocols, role handling and graphics. The fork’s catalog clients are separate implementations. Choosing their matching titles alone cannot preserve the original layout. For this pilot, serve tracked Game Brain assets from an adjacent trusted checkout. Mount one same-origin frame and let the original host open a private game. Once ready, register its short internal code as the sole action of this platform game instance. Guests follow it. Closing the old frame releases its media. No game source or third-party art is copied into this fork.

The platform owns room membership and switching. Native games still own their own play, roles, scores and peer admission. A four-letter code is insufficient public access control. The renderer uses specific native selectors and must be retested when those change.

## Local green room experiment

The fork adds `POST /deck/profile` to edit the authenticated seat’s name and optional friend in the lobby. Room members receive the friend’s name, style and icon. Chat runs in the browser. No upstream contract changes.

The parent can keep one private camera stream. After explicit opt-in it lends a clone of a canvas track to each admitted frame through the existing video input helper. Detaching a game stops its borrowed tracks. Each game still negotiates its own WebRTC peers and handles all microphone capture. A guest checks the portal epoch if the native room closes before the next poll. Exiting the portal releases local media even when the network fails.

## Where to go next

1. Replace DOM selectors one title at a time with an explicit lifecycle for mount, ready, join and dispose. Keep the original HTML, styles, canvases and art. Compare desktop and mobile screenshots at each migration.
2. Mount the existing LiveKit SessionMedia once at the portal level. Route tracks through a per-game interface. Require a deliberate action before widening a private Graphogram route. Test mute, private chat, Everyone and the transition back to the lobby on two different networks.
3. Move durable actions to the platform runtime while retaining per-seat secrets. Start with a cooperative game. Verify Sherlock’s private roles and sealed evidence before migrating its ballots.
4. Add host-managed inference and speech with explicit guest consent, budgets and per-session usage counts. Test the fallback label and reconnection before inviting remote playtesters.

A full client rewrite would duplicate the visual work and gameplay details. Separate links would put navigation back on every player. This adapter keeps both projects independently testable. Rollback is stopping the separate portal process. The original Game Deck and Play Platform launchers continue to work.
