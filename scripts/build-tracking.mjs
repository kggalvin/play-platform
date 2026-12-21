import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const source = new URL('../vendor/gamebrain/sherlock-hums/', import.meta.url);
const output = new URL('../apps/browser-shell/public/tracking/', import.meta.url);
await mkdir(output, { recursive: true });
for (const path of ['hands.js', 'hand-worker.js', 'hand-vision', 'fonts']) {
  await cp(new URL(path, source), new URL(path, output), { recursive: true });
}

/**
 * Platform patches applied to the copied tracking assets.
 *
 * `vendor/gamebrain` is pinned to an upstream revision and must stay
 * byte-identical, so these corrections live here rather than in the sources.
 * Editing the copies under public/tracking directly does not work: this script
 * overwrites them on every build.
 *
 * Each patch asserts that it matched. A vendor bump that renames one of these
 * lines fails the build instead of silently shipping without the fix, which is
 * how the square-crop regression survived as long as it did.
 */
const CACHE_KEY = 'full-frame-1';
const patches = [
  {
    file: 'hands.js',
    reason: 'Use the whole camera frame. The centered square crop discarded 25% of the width on a 640x480 camera, so a second hand held out to the side never reached the detector.',
    find: 'const w=video.videoWidth,h=video.videoHeight,d=Math.min(w,h)\n     const bitmap=await createImageBitmap(video,(w-d)>>1,(h-d)>>1,d,d)',
    replace: 'const bitmap=await createImageBitmap(video)',
  },
  {
    file: 'hands.js',
    reason: 'Cache key for the worker, bumped with each tracking fix so existing browsers pick it up.',
    find: './hand-worker.js?v=c3077590300d',
    replace: `./hand-worker.js?v=${CACHE_KEY}`,
  },
  {
    file: 'hand-worker.js',
    reason: 'Cache key for the MediaPipe bundle. nginx first served it as application/octet-stream, which browsers refuse to execute as an ES module, and a poisoned cache entry never revalidates on its own.',
    find: "await import('./hand-vision/vision_bundle.mjs')",
    replace: `await import('./hand-vision/vision_bundle.mjs?v=${CACHE_KEY}')`,
  },
];

const touched = new Map();
for (const patch of patches) {
  const target = new URL(patch.file, output);
  const before = touched.get(patch.file) ?? (await readFile(target, 'utf8'));
  if (!before.includes(patch.find)) {
    throw new Error(`build-tracking: ${patch.file} no longer contains the text this patch targets.\n  Reason: ${patch.reason}\n  Expected: ${patch.find}\nRe-apply the fix against the current vendor revision.`);
  }
  touched.set(patch.file, before.replaceAll(patch.find, patch.replace));
}
for (const [file, contents] of touched) await writeFile(new URL(file, output), contents);

console.log(`Tracking assets prepared in ${fileURLToPath(output)} (${patches.length} platform patches applied)`);