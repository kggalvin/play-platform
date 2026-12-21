# tiny-planet

Native Play Platform game. Concept source: `D.16 Tiny Planet` in
[`../../.github/game-concepts/game-concepts-12202026.md`](../../.github/game-concepts/game-concepts-12202026.md).

## Design brief

- **Premise:** a small shared world. Walkers move across the surface of a
  seeded globe and plant props from a private satchel of seed packets.
- **Core loop:** land, walk, plant a packet, watch the world fill and the day
  turn.
- **Players:** 1-8. Any player may land. Only the host reseeds the terrain.
  Observers see the whole world and carry no satchel.
- **Round lifecycle:** `ready` (nobody home, clock stopped) -> `live` (day
  cycle running). A host reseed increments the world number, clears the prop
  ledger and redraws the continents without evicting anyone.
- **Shared state:** phase, world number, tick, sun angle, prop vocabulary,
  capacity, walkers with position/hue/planted count, the prop ledger, the
  continent list and a bounded log.
- **Private state:** `me` and `satchel`, the three seed packets only that
  player holds. The whole `satchels` map, the PRNG and the prop counter stay
  in the server checkpoint.
- **Actions:** `join {}`, `leave {}`, `walk { dlat, dlon }` with each
  component at most one stride, `plant { slot }` for slots 0-2, and
  `reset { round }` (host scope `session.game.switch`).
- **Authority:** terrain, positions, latitude clamping, longitude wrapping,
  what each packet contains, where a prop lands and when the oldest prop is
  composted are decided only by `games/tiny-planet/src/index.ts`.
- **Timing:** `advanceTime` runs at 4 Hz and advances the sun through a 120
  second day. The clock stops when the last walker leaves.
- **Media use:** none. Session camera and microphone are untouched.
- **Agent use:** `player` and `observer`. An agent walks and plants through
  the same actions as a human and sees only its own satchel.
- **Failure behaviour:** departure releases the walker and its satchel.
  Oversized strides, unknown slots, extra payload fields, observer mutation
  and non-host reseeds are refused; duplicate action ids and stale
  `expectedRevision` are handled by the authoritative runtime.
- **Bounds:** eight walkers, 120 props (oldest composted first), ten log
  lines.
- **Acceptance:** a host and a guest land, the guest plants the packet it was
  dealt, the prop appears in everyone's ledger in that player's colour, and a
  host reseed clears the ledger for both pages.

## Visual design

Low-poly dusk rendered with WebGL2: a flat-shaded icosphere displaced by the
authoritative continent list, one sun whose angle comes from the server clock,
faceted props standing along the surface normal, a gradient sky with a sun
halo, and rim lighting. There is no third-party 3D dependency; the renderer is
about three hundred lines of plain WebGL. If a browser refuses a WebGL2
context the plugin says so and the world keeps running for everyone else.
Styles are scoped inside the game root's shadow tree.

## Commands

```sh
docker run --rm -v "$PWD":/app -w /app test-utilities npx tsc -b games/tiny-planet
docker run --rm -v "$PWD":/app -w /app test-utilities node --test games/tiny-planet/dist/test/tiny-planet.test.js
docker run --rm --network host -v "$PWD":/app:ro -w /app test-utilities npm run test:gameplay -- tiny-planet
```

Registered as `org.play.tiny-planet` in
[`../../services/session-service/src/catalog.ts`](../../services/session-service/src/catalog.ts)
with server module `org.play.tiny-planet-runtime`.
