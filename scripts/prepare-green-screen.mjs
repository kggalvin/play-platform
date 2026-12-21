import { readFile, writeFile, mkdir } from 'node:fs/promises';

const source = new URL('../vendor/gamebrain/playtest/', import.meta.url);
const destination = new URL('../games/green-screen/src/', import.meta.url);
await mkdir(destination, { recursive: true });
for (const filename of ['green-stage.mjs', 'green-places.js', 'poly-sets.js', 'art-sets.js', 'green-wear.js', 'green-wear-art.js', 'green-wear-photos.js', 'green-wear-hair.js']) {
  const code = (await readFile(new URL(filename, source), 'utf8')).replace(/(from\s+['"]\.\/[^'"?]+)\?[^'"]+(['"])/g, '$1$2');
  await writeFile(new URL(filename, destination), code, { flag: 'wx' });
}