import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export async function createGame(name, root = fileURLToPath(new URL('../', import.meta.url))) {
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name ?? '')) {
    throw new Error('Use a lowercase game name such as word-circle; paths are not allowed.');
  }
  const canonicalRoot = await realpath(root);
  const games = resolve(canonicalRoot, 'games');
  if (await realpath(games) !== games) throw new Error('The games directory must not be a symlink.');
  const target = resolve(games, name);
  const source = resolve(games, 'movement');
  const files = new Map();
  const packageJson = JSON.parse(await readFile(resolve(source, 'package.json'), 'utf8'));
  packageJson.name = `@play-platform/games-${name}`;
  files.set('package.json', JSON.stringify(packageJson, null, 2) + '\n');
  const tsconfig = JSON.parse(await readFile(resolve(source, 'tsconfig.json'), 'utf8'));
  tsconfig.compilerOptions.lib = ['ES2022', 'DOM'];
  tsconfig.include = ['src', 'client', 'test'];
  files.set('tsconfig.json', JSON.stringify(tsconfig, null, 2) + '\n');
  for (const [input, output] of [['src/index.ts', 'src/index.ts'], ['client/client.ts', 'client/client.ts'], ['test/movement.test.ts', 'test/game.test.ts']]) {
    const text = await readFile(resolve(source, input), 'utf8');
    files.set(output, text.replaceAll('@play-platform/games-movement', '../src/index.js')
      .replaceAll('org.play.movement-runtime', `org.play.${name}-runtime`)
      .replaceAll('MOVEMENT_MODULE_ID', 'GAME_MODULE_ID')
      .replaceAll('movementRuntime', 'gameRuntime')
      .replaceAll('MovementState', 'GameState')
      .replaceAll('MovementSnapshot', 'GameSnapshotState')
      .replaceAll('MovementClient', 'GameClient'));
  }
  files.set('README.md', `# ${name}\n\nIndependent movement starter owned by play-platform.\n\n- Implement rules in src/index.ts and rendering/lifecycle in client/client.ts.\n- Run npm install, npm run build, and npm test from the platform root in Docker.\n- Register org.play.${name} explicitly in services/session-service/src/catalog.ts.\n- Add the package dependency and TypeScript reference to session-service when registering.\n- Use clientManifest('${name}') and server module org.play.${name}-runtime.\n- No little-games sources, published links, storage, or services are modified.\n\nSee ../../docs/little-games-integration.md for authority and rollout gates.\n`);
  files.set('README.md', files.get('README.md') + '\n## Homepage Game Card (Required)\n\n- Set a nonblank title (at most 80 characters) and description (at most 240 characters) in the catalog manifest. Both must be single-line plain text describing implemented gameplay.\n- Run SDK validateManifest(manifest, { requireGameCard: true }) before publication.\n- GET /api/games must return the registered manifest; HomeScreen creates its card automatically. Do not maintain a second card registry.\n- Verify one [data-game-card="' + `org.play.${name}` + '"] card and click it in Playwright; the new session must start this game.\n- Run npm run test:game-cards through test-utilities against the integration stack before release.\n\nSee ../../docs/game-registration.md for the SDK/API contract and acceptance gate.\n');
  await mkdir(target);
  for (const directory of ['src', 'client', 'test']) await mkdir(resolve(target, directory));
  for (const [filename, contents] of files) await writeFile(resolve(target, filename), contents, { flag: 'wx', mode: 0o664 });
  return target;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    console.log(`Created ${await createGame(process.argv[2])}. Catalog registration remains explicit.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}