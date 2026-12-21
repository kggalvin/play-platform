# quantum-maze

Native Play Platform game. Concept source: `C.12 Quantum Maze` in
[`../../.github/game-concepts/game-concepts-12202026.md`](../../.github/game-concepts/game-concepts-12202026.md).

## Design brief

- **Premise:** two entangled chambers. The switches you latch open barriers in
  your partner's chamber, and you cannot see where your own barrier openings
  are - but your partner can.
- **Core loop:** walk onto a switch to unseal your partner's next barrier,
  read their openings to them, cross your own, repeat, reach both exits.
- **Players:** 1-8, assigned alternately to chambers A and B. Only the host
  opens a maze. Observers see progress counters and no layout at all.
- **Round lifecycle:** `ready` -> `running` (three minutes on the server
  clock) -> `solved` or `failed`.
- **Shared state:** phase, round, remaining seconds, grid size, barrier
  columns, exit cell, wiring mode, per-chamber progress (staffed, seats,
  solved, barriers unsealed, switches latched, pulses left) and a bounded log.
- **Private state:** your runner cell, your switch cells, your latch and seal
  flags, your pulse count, and - the asymmetric part - your *partner's* gate
  rows. Your own gate rows are `null` unless a pulse is active. No layout
  whatsoever appears in the public snapshot.
- **Actions:** `join {}`, `leave {}`, `start { round }` (host scope
  `session.game.switch`), `step { round, dx, dy }` with `|dx| + |dy| === 1`,
  `pulse { round }`.
- **Authority:** the layout, every step, every latch, the entanglement wiring,
  the exits and the deadline are decided only by
  `games/quantum-maze/src/index.ts`. Walking into a sealed barrier is accepted
  and simply does not move the runner.
- **Timing:** `advanceTime` runs at 5 Hz and flips the maze to `failed` when
  the 180 second deadline passes. A pulse expires on the same clock.
- **Media use:** none required. The design assumes players talk over the
  session's existing voice channel, but nothing in the game touches media.
- **Agent use:** `player` and `observer`. An agent player receives the same
  private view a human does, including the partner's openings.
- **Failure behaviour:** the last departure tears the chambers down rather
  than accumulating a stale layout. Stale `round` tokens, duplicate action ids
  and stale `expectedRevision` are refused.
- **Solo rehearsal:** when only one chamber is staffed the wiring becomes
  `self`, so a single player can still learn the loop.
- **Acceptance:** a host and a guest enter both chambers, the host opens the
  maze, the guest walks onto its first switch and the barrier that unseals is
  the one in the *other* chamber.

## Visual design

Architectural blueprint: navy drafting paper, cyan construction lines,
dimension ticks, hatched sealed barriers, dashed opening marks and a pinned
reference sheet for the partner chamber. Styles are scoped inside the game
root's shadow tree.

## Commands

```sh
docker run --rm -v "$PWD":/app -w /app test-utilities npx tsc -b games/quantum-maze
docker run --rm -v "$PWD":/app -w /app test-utilities node --test games/quantum-maze/dist/test/quantum-maze.test.js
docker run --rm --network host -v "$PWD":/app:ro -w /app test-utilities npm run test:gameplay -- quantum-maze
```

Registered as `org.play.quantum-maze` in
[`../../services/session-service/src/catalog.ts`](../../services/session-service/src/catalog.ts)
with server module `org.play.quantum-maze-runtime`.
