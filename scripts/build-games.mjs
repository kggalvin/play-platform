import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { gameProjects } from './game-projects.mjs';

const root = new URL('../games/', import.meta.url);
const games = (await gameProjects(root)).filter(game => game.native);
const compiled = spawnSync(process.execPath, [fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url)),
  '-b', ...games.map(game => fileURLToPath(new URL(game.name, root)))], { stdio: 'inherit' });
if (compiled.status !== 0) process.exit(compiled.status ?? 1);
const { createHash } = await import('node:crypto');
const { readFile, writeFile } = await import('node:fs/promises');
for (const game of games) {
  // A native game is typechecked above regardless; only bundle a browser
  // client when one exists. Server-only or client-less games (e.g. a game
  // still being ported) skip the bundle step instead of failing the build.
  const clientEntry = fileURLToPath(new URL(`${game.name}/client/client.ts`, root));
  let hasClient = true;
  try { await readFile(clientEntry); } catch { hasClient = false; }
  if (!hasClient) continue;
  const outfile = fileURLToPath(new URL(`${game.name}/dist/client.js`, root));
  await build({
    entryPoints: [clientEntry],
    outfile,
    bundle: true, format: 'esm', platform: 'browser', target: 'es2022',
  });
  // Stamp the real bundle hash into the source manifest so file-registered
  // games (catalog loader) carry a verifiable integrity value.
  const manifestPath = fileURLToPath(new URL(`${game.name}/client/manifest.json`, root));
  try {
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    const digest = createHash('sha256').update(await readFile(outfile)).digest('hex');
    if (manifest.client && manifest.client.integrity !== `sha256-${digest}`) {
      manifest.client.integrity = `sha256-${digest}`;
      await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    }
  } catch {
    // Games without a client manifest (legacy) skip stamping.
  }
}