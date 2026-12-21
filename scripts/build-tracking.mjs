import { cp, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const source = new URL('../vendor/gamebrain/sherlock-hums/', import.meta.url);
const output = new URL('../apps/browser-shell/public/tracking/', import.meta.url);
await mkdir(output, { recursive: true });
for (const path of ['hands.js', 'hand-worker.js', 'hand-vision']) {
  await cp(new URL(path, source), new URL(path, output), { recursive: true });
}
console.log(`Tracking assets prepared in ${fileURLToPath(output)}`);