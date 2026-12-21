import { cp, mkdir } from 'node:fs/promises';

const source = new URL('../vendor/gamebrain/', import.meta.url);
const output = new URL('../apps/browser-shell/public/original-games/', import.meta.url);
await mkdir(new URL('playtest/', output), { recursive: true });
await mkdir(new URL('sherlock-hums/', output), { recursive: true });
for (const filename of ['dunno.html', 'trivia.css', 'trivia.svg', 'party.css', 'charades.html', 'charades.css', 'charades.svg']) {
  await cp(new URL(`playtest/${filename}`, source), new URL(`playtest/${filename}`, output));
}
await cp(new URL('sherlock-hums/fonts/', source), new URL('sherlock-hums/fonts/', output), { recursive: true });
console.log('Prepared pinned Dunno and Charades interface assets.');