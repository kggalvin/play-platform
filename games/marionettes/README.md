# Marionettes Native Port

Catalog ID: `org.little-games.marionettes`. Two platform players; one or two
hands per player. Each hand pulls five puppet strings. Costume selection is
per participant (14 choices). The original puppet physics and rendering run
locally; validated normalized fingertip positions travel through the platform's
authenticated authoritative action path. Browser payloads cannot select another
participant's hands. Observers cannot mutate the stage.

The shared implementation lives in `packages/hand-games`. `client/manifest.json`
supplies the homepage card and is stamped with the real bundle hash by
`npm run build:games`. Native files were added directly because the existing
standalone directory is intentionally rejected by the no-overwrite initializer.
The imported standalone entry and original little-games project remain intact.

## Input and lifecycle

Drag fingertips for manual input, enable a second hand, or opt into tracking
after enabling the session camera. Tracking borrows that track without stopping
or publishing it. The local worker and models are packaged under `tracking/`.
Pause/switch disposes game tracking and animation; session media persists.
Returning to manual input restores draggable hands after tracking loses them.
Leaving the stage removes that participant's hands. A transport disconnect
retains the last pose until rejoin/explicit leave; automatic roster pruning is
not implemented. Game state remains subject to platform in-memory persistence.

## Verification

From the project root, with the integration stack running:

```sh
docker run --rm --network host -v "$PWD":/app:ro -w /app test-utilities npm run test:gameplay -- marionettes
```

Coverage: two players, actor-owned drag, two hands each, costumes, nonblank
canvas pixels, desktop/mobile overflow checks, real local tracker loading with
a synthetic camera, manual fallback, worker disposal and persistent session
camera after switch. Real hand detection accuracy and WAN performance still
require manual device testing. Screenshots are captured, not visually certified.

Upstream modules derive from gamebrain revision
`6438de51aed81cfac9285aba28784d94690f5f09`; retain imported notices. The shared
tracking distribution includes its original license/notice files.