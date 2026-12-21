# Sticky Fingers Native Port

Catalog ID: `org.little-games.sticky-fingers`. One to eight platform players,
each contributing up to two five-fingertip hands. Neighboring hands are linked
in a shared cycle of strings. Dragging changes string tension and local pitch;
explicit plucks are server-ordered events. Glass, reed and wire voices are
shared settings. Sound is disabled until each listener opts in.

The shared implementation is `packages/hand-games`. The server validates seats,
ownership, finite normalized coordinates, input rate, voice and finger choices.
Observers cannot change state. Sound synthesis and animation stay in-browser;
the game does not publish synthesized sound as session microphone audio.

Native files were added directly because the no-overwrite initializer rejects
the existing imported folder. Its standalone files and little-games are not
modified. The native manifest supplies the card and receives its real client
hash from `npm run build:games`.

## Input and lifecycle

Join the stage and drag fingertips; enable a second hand or use the session
camera with Track hands. The local tracker borrows the camera without owning
it. Switching games terminates the worker, closes the game's AudioContext and
removes its canvas, leaving session media intact. Returning to manual controls
restores usable hands after tracking loss. Explicit stage leave removes hands;
disconnected players retain their last pose until rejoin/leave. Automatic roster
pruning and restart persistence remain platform follow-up work.

## Verification

```sh
docker run --rm --network host -v "$PWD":/app:ro -w /app test-utilities npm run test:gameplay -- sticky-fingers
```

The focused test checks two-player shared motion, actor ownership, two hands,
voice changes, pluck fanout, opt-in AudioContext startup/closure, nonblank pixels,
mobile overflow, local tracker startup, manual fallback and switch cleanup.
Unit tests check eight-seat capacity and reject a ninth, invalid inputs and
malformed checkpoints. Eight simultaneous real devices, acoustic output and
tracking accuracy need manual testing; synthetic-camera tests do not prove them.

Upstream synthesis/tracker code derives from gamebrain revision
`6438de51aed81cfac9285aba28784d94690f5f09`; imported notices are retained.