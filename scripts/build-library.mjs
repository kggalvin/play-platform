import { access, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { gameProjects } from './game-projects.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const icons = {
  graphogram: 'graphogram/games/graph.svg', 'sherlock-hmmms': 'graphogram/games/hmm.svg',
  'witches-brew': 'graphogram/games/brew.svg', 'green-screen': 'playtest/green.svg',
  semantic: 'playtest/semantic.svg', charades: 'playtest/charades.svg', dunno: 'playtest/trivia.svg',
  improv: 'graphogram/games/improv.svg', mafia: 'graphogram/games/mafia.svg',
  'outta-body': 'graphogram/games/assemblage.svg', marionettes: 'graphogram/games/doll.svg',
  'ant-farm': 'graphogram/games/trail.svg', 'cold-read': 'graphogram/games/cold-read.svg',
};

export async function buildLibrary(output = resolve(root, 'apps/browser-shell/public/library')) {
  const games = (await gameProjects()).filter(game => game.legacy);
  const catalog = [];
  for (const game of games) {
    if (!/^[a-z0-9-]+$/.test(game.name)) throw new Error('Invalid library slug');
    if (!['standalone', 'external'].includes(game.legacy.status)) throw new Error('Invalid library status');
    const image = icons[game.name] ?? 'graphogram/games/gamebrain.svg';
    await access(resolve(root, 'vendor/gamebrain', image));
    await access(new URL('index.html', game.location));
    catalog.push({ id: game.name, title: game.legacy.title, maxPlayers: game.legacy.maxPlayers,
      mode: game.legacy.status, href: `./library/games/${game.name}/index.html`,
      image: `./library/vendor/gamebrain/${image}`, modes: game.legacy.modes,
      revision: game.legacy.revision });
  }
  await rm(output, { recursive: true, force: true });
  await mkdir(resolve(output, 'vendor/gamebrain'), { recursive: true });
  for (const directory of ['graphogram', 'sherlock-hums', 'playtest']) {
    await cp(resolve(root, 'vendor/gamebrain', directory), resolve(output, 'vendor/gamebrain', directory), {
      recursive: true,
      filter: filename => !filename.split('/').includes('tests') && !/\.(?:test\.mjs|py)$/.test(filename),
    });
  }
  for (const filename of ['README.md', 'index.html', '.nojekyll']) {
    await cp(resolve(root, 'vendor/gamebrain', filename), resolve(output, 'vendor/gamebrain', filename));
  }
  for (const game of games) {
    const destination = resolve(output, 'games', game.name);
    await mkdir(destination, { recursive: true });
    await writeFile(resolve(destination, 'index.html'), await readFile(new URL('index.html', game.location)));
  }
  await writeFile(resolve(output, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
  return catalog;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(`Packaged ${(await buildLibrary()).length} Little Games entries.`);
}