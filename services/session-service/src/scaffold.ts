/**
 * Game scaffolding (ADR-009). An authoring agent cannot upload code, so the
 * platform writes a starter from templates it owns: the request supplies only
 * a directory name. The generated directory satisfies the publication gate as
 * written, including the manifest `tests` declaration and a matching client
 * integrity digest, so `POST /api/games` accepts it without hand-editing.
 *
 * What this does NOT do: it cannot add the Playwright case to the repository's
 * gameplay harness, which lives outside GAMES_DIR. The manifest names the
 * selector the author must register; TESTS.md records the obligation.
 */
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { MANIFEST_VERSION, SDK_RANGE_V01 } from '@play-platform/contracts';

export const GAME_DIRECTORY_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export interface ScaffoldInput {
  gamesDir: string;
  directory: string;
  title: string;
  description: string;
  idPrefix?: string;
  players?: { min: number; max: number };
}

export interface ScaffoldResult {
  directory: string;
  id: string;
  files: string[];
  nextSteps: string[];
}

function runtimeSource(id: string): string {
  return `/**
 * Authoritative runtime for ${id}. The server owns all state: validateAction
 * rejects, applyAction advances, and clients only render snapshots.
 */
const MAX_TALLY = 999;

export default {
  async create({ sessionId, gameInstanceId, seed }) {
    return { sessionId, gameInstanceId, seed, tally: 0, lastActor: null };
  },
  async validateAction(action, ctx, state) {
    if (action.type !== 'increment') throw new Error('unsupported action type');
    if (state.tally >= MAX_TALLY) throw new Error('tally is at its maximum');
    if (!ctx.actorId) throw new Error('actions require an authenticated actor');
  },
  async applyAction(action, ctx, state) {
    return { ...state, tally: state.tally + 1, lastActor: ctx.actorId };
  },
  async snapshot(state) {
    return { tally: state.tally, lastActor: state.lastActor };
  },
  async restore(snapshot) {
    return { tally: snapshot.tally ?? 0, lastActor: snapshot.lastActor ?? null, sessionId: null, gameInstanceId: null, seed: '' };
  },
  async shutdown() {},
};
`;
}

function clientSource(id: string, title: string): string {
  return `/**
 * Browser plugin for ${id}. Implements the SDK lifecycle with an idempotent
 * dispose: every listener and node created here is released once.
 */
export function create() {
  let ctx;
  let root;
  let unsubscribe;
  let disposed = false;

  const render = (snapshot) => {
    if (!root) return;
    const state = snapshot?.state ?? {};
    root.querySelector('[data-role="tally"]').textContent = String(state.tally ?? 0);
  };

  return {
    async initialize(context) {
      ctx = context;
      root = document.createElement('section');
      root.setAttribute('data-game', '${id}');
      root.innerHTML = '<h2>${title}</h2><p>Shared tally: <output data-role="tally">0</output></p>';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Add one';
      button.addEventListener('click', () => {
        void ctx.submitAction({ actionId: 'act_' + Math.random().toString(16).slice(2, 10), type: 'increment', payload: {} });
      });
      root.append(button);
      ctx.mountElement.append(root);
      unsubscribe = ctx.onSnapshot(render);
    },
    async start() {
      render(await ctx.getSnapshot());
    },
    async pause() {},
    async resume() {
      render(await ctx.getSnapshot());
    },
    async stop() {},
    async dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe?.();
      root?.remove();
      root = undefined;
    },
  };
}
`;
}

function testsDoc(id: string, directory: string): string {
  return `# Required tests for ${id}

Registration accepts this game only while \`manifest.json\` declares both
suites. Shipping it requires that the suites exist and pass.

## Playwright gameplay case (required)

Register the selector \`${directory}\` in
\`scripts/native-gameplay.browser.mjs\`. The case must:

- launch from the homepage Game Card, not a hardcoded session URL
- drive at least two independent browser contexts in one session
- assert server-authoritative state, not only local DOM text
- leave no timers, listeners or canvases behind after a game switch
- fail rather than skip when the platform or a device is unavailable

Run it:

\`\`\`sh
docker run --rm --network host -v "$PWD":/app:ro -w /app test-utilities \\
  npm run test:gameplay -- ${directory}
\`\`\`

## Authoritative runtime suite (required)

Cover action rejection, revision advance, snapshot/restore and dedupe in
\`test/\`, compiled to the path named by \`tests.unit\`. Run with \`npm test\`.

See ../../docs/game-registration.md and ../../docs/gameplay-testing.md.
`;
}

/** Writes the starter tree. Fails if the directory already exists. */
export async function scaffoldGame(input: ScaffoldInput): Promise<ScaffoldResult> {
  if (!GAME_DIRECTORY_RE.test(input.directory)) {
    throw new Error('directory must be a lowercase hyphenated name, not a path');
  }
  const gamesRoot = resolve(input.gamesDir);
  const target = resolve(gamesRoot, input.directory);
  if (target !== gamesRoot + sep + input.directory) throw new Error('directory escapes the games tree');

  const id = `${input.idPrefix ?? 'org.play'}.${input.directory}`;
  const client = clientSource(id, input.title);
  const integrity = `sha256-${createHash('sha256').update(client).digest('hex')}`;
  const manifest = {
    manifestVersion: MANIFEST_VERSION,
    id,
    version: '0.1.0',
    sdkRange: SDK_RANGE_V01,
    title: input.title,
    description: input.description,
    client: { entrypoint: './client.js', integrity },
    server: { moduleId: `${id}-runtime`, version: '0.1.0' },
    players: input.players ?? { min: 1, max: 8 },
    capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
    tests: { gameplay: input.directory, unit: `games/${input.directory}/dist/test/${input.directory}.test.js`, players: 2 },
  };

  // `wx` makes an existing game a hard failure instead of a silent overwrite.
  await mkdir(target);
  const files: [string, string][] = [
    ['manifest.json', JSON.stringify(manifest, null, 2) + '\n'],
    ['client.js', client],
    ['runtime.js', runtimeSource(id)],
    ['TESTS.md', testsDoc(id, input.directory)],
  ];
  for (const [name, contents] of files) {
    await writeFile(resolve(target, name), contents, { flag: 'wx', mode: 0o644 });
  }

  return {
    directory: input.directory,
    id,
    files: files.map(([name]) => name),
    nextSteps: [
      `POST /api/games with {"directory":"${input.directory}"} to publish it`,
      'Replace the tally placeholder with real rules in runtime.js and client.js',
      `Register the Playwright selector ${input.directory} in scripts/native-gameplay.browser.mjs`,
      'Serve the client bundle at /games/' + input.directory + '/client.js in the web app',
    ],
  };
}
