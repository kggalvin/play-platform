# gravity-pong

Native Play Platform game. Concept source: `A.2 Gravity Pong` in
[`../../.github/game-concepts/game-concepts-12202026.md`](../../.github/game-concepts/game-concepts-12202026.md).

## Design brief

- **Premise:** one to four players each guard a wall of a neon arena while two
  drifting gravity wells bend the ball away from any straight line.
- **Core loop:** take a wall, slide your paddle, deflect the ball, concede or
  score, rematch.
- **Players:** 1-4. Any player may take a free wall; only the host starts a
  rally. Observers render the arena and submit nothing.
- **Round lifecycle:** `ready` (walls filling) -> `rally` (server simulating)
  -> `finished` (a wall reached five points or conceded five).
- **Shared state:** field size, seats with side/position/score/conceded count,
  ball, gravity wells, rally streak, target, winner.
- **Private state:** `me`, the requesting actor's seat index. The public
  snapshot names no seat. The PRNG, the well specifications, the serve timer
  and the roster stay in the server checkpoint only.
- **Actions:** `join {}`, `leave {}`, `start { round }` (host scope
  `session.game.switch`), `paddle { round, pos }` with `pos` in `[0, 1]`.
- **Authority:** ball integration, paddle collisions, wall reflections,
  concessions, scores and the winner are decided only by
  `games/gravity-pong/src/index.ts`. A browser sends a paddle position and
  nothing else.
- **Timing:** `advanceTime` catches up to wall time at 20 Hz with four
  substeps per tick, so a jittery session clock cannot tunnel the ball through
  a paddle. A conceded ball re-serves one second later.
- **Media use:** none. Session camera and microphone are untouched.
- **Agent use:** `player` and `observer`. An agent plays through the same
  `join`/`start`/`paddle` actions as a human.
- **Failure behaviour:** `leave` releases a wall mid-rally and the undefended
  edge becomes a plain reflector; the last departure resets to `ready`. Stale
  `round` tokens, duplicate action ids and stale `expectedRevision` are all
  refused.
- **Acceptance:** a host and a guest take the left and right walls, the host
  starts, the guest steers its own paddle and the server reaches twenty ticks
  with both canvases painting the arena.

## Visual design

Neon vector arcade: additive glowing strokes over a near-black field, a faint
survey grid, pulsing concentric gravity wells, a fading motion trail behind the
ball and a scanline wash. Styles are scoped inside the game root's shadow tree.

## Commands

```sh
docker run --rm -v "$PWD":/app -w /app test-utilities npx tsc -b games/gravity-pong
docker run --rm -v "$PWD":/app -w /app test-utilities node --test games/gravity-pong/dist/test/gravity-pong.test.js
docker run --rm --network host -v "$PWD":/app:ro -w /app test-utilities npm run test:gameplay -- gravity-pong
```

Registered as `org.play.gravity-pong` in
[`../../services/session-service/src/catalog.ts`](../../services/session-service/src/catalog.ts)
with server module `org.play.gravity-pong-runtime`.
