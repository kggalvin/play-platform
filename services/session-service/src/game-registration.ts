import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { GAME_CARD_TITLE_MAX, GAME_CARD_DESCRIPTION_MAX, GAME_AGENT_ROLES, GAME_RENDERING_MODES, GAME_TRANSPORTS, MANIFEST_VERSION, SDK_RANGE_V01, validateGameCard } from '@play-platform/contracts';
import { validateManifest } from '@play-platform/game-sdk';
import { GameCatalog } from './catalog.js';
import { loadFileCatalog, type LoadResult } from './catalog-loader.js';
import { GAME_DIRECTORY_RE, scaffoldGame } from './scaffold.js';

export const GAME_REGISTRATION_REQUIREMENTS = {
  apiVersion: '0.1.0',
  registration: { method: 'POST', path: '/api/games', authorization: 'Bearer operator token (not a participant token)',
    body: { directory: 'lowercase-hyphenated-game-folder' }, maxBodyBytes: 4096 },
  scaffold: { method: 'POST', path: '/api/games/scaffold', authorization: 'Bearer operator token',
    body: { directory: 'lowercase-hyphenated-game-folder', title: 'Game Card title', description: 'Game Card description' },
    produces: ['manifest.json', 'client.js', 'runtime.js', 'TESTS.md'],
    note: 'Writes a platform-owned starter that already passes this gate. Request bodies never supply source, assets or paths, and an existing directory is a 409.' },
  conformance: { method: 'GET', path: '/api/games/conformance',
    note: 'Publication-gate result per catalog entry. Compiled-in entries bypass file registration; this is where their compliance shows up.' },
  files: { manifest: 'manifest.json or client/manifest.json', client: 'client.js or dist/client.js',
    runtime: 'runtime.js or dist/src/index.js' },
  manifest: { manifestVersion: MANIFEST_VERSION, sdkRange: SDK_RANGE_V01,
    required: ['id', 'version', 'title', 'description', 'client', 'server', 'players', 'capabilities', 'tests'],
    titleMaxLength: GAME_CARD_TITLE_MAX, descriptionMaxLength: GAME_CARD_DESCRIPTION_MAX,
    integrity: 'sha256-<64 hex digits>, matching the built client bytes', transport: 'authoritative-ws' },
  capabilities: {
    rendering: GAME_RENDERING_MODES, transports: GAME_TRANSPORTS, agentRoles: GAME_AGENT_ROLES,
    note: 'Closed vocabularies. Declaring a value the platform does not implement fails registration with 422.',
  },
  runtimeMethods: ['create', 'validateAction', 'applyAction', 'snapshot', 'restore', 'shutdown'],
  tests: {
    required: true,
    manifestField: 'tests',
    fields: {
      gameplay: 'Lowercase hyphenated Playwright selector registered in scripts/native-gameplay.browser.mjs',
      unit: 'Repo-relative path to the compiled authoritative runtime suite, run by npm test',
      players: 'Optional integer >= 2; browser contexts the gameplay case drives (default 2)',
    },
    playwright: {
      harness: 'scripts/native-gameplay.browser.mjs',
      image: 'test-utilities',
      runOne: 'npm run test:gameplay -- <selector>',
      runAll: 'npm run test:games',
      list: 'npm run test:gameplay -- --list',
      cards: 'npm run test:game-cards',
      mustCover: [
        'Launch from the homepage Game Card, not a hardcoded URL',
        'At least two independent browser contexts reaching the same session',
        'One server-rejected or server-authoritative assertion, not only local DOM state',
        'Plugin disposal after a game switch leaves no timers, listeners or canvases',
      ],
      mustNot: ['Skip when the platform or a device is unavailable', 'Depend on another game having run first'],
    },
  },
  homepage: { source: 'GET /api/games', cardKey: 'id', cardFields: ['title', 'description', 'players', 'version'],
    launch: 'POST /api/session with { gameId: id }' },
  deployment: 'Operator must stage trusted runtime files in GAMES_DIR and serve matching client assets in the web app. This API does not upload, build or execute request-supplied code.',
  persistence: 'Registration is in memory; valid staged files are rediscovered at startup. Preserve the games tree in deployment.',
  acceptance: ['SDK publication validation', 'authoritative gameplay tests', 'Playwright homepage card launch', 'two-player gameplay and switch cleanup'],
} as const;

/**
 * Timing-safe operator credential check shared by the registration and
 * administration surfaces. Participant tokens never satisfy it.
 */
export function createOperatorTokenCheck(operatorToken?: string): (authorization: string) => boolean {
  const expected = operatorToken ? createHash('sha256').update(operatorToken).digest() : undefined;
  return (authorization: string) => {
    if (!expected) return false;
    const presented = createHash('sha256').update(authorization.replace(/^Bearer\s+/i, '')).digest();
    return timingSafeEqual(expected, presented);
  };
}

/**
 * Publication-gate report for every catalog entry. Games added as compiled-in
 * entries bypass the file-registration gate, so this makes their compliance
 * observable instead of assumed. Non-compliant entries keep serving; the
 * report is what the acceptance gate and authoring agents read.
 */
export function catalogConformance(catalog: GameCatalog): {
  apiVersion: string;
  compliant: number;
  total: number;
  games: { id: string; ok: boolean; errors: string[] }[];
} {
  const games = catalog.list().map((manifest) => {
    const result = validateManifest(manifest, { requirePublication: true });
    return { id: manifest.id, ok: result.ok, errors: result.errors };
  });
  return {
    apiVersion: GAME_REGISTRATION_REQUIREMENTS.apiVersion,
    compliant: games.filter((g) => g.ok).length,
    total: games.length,
    games,
  };
}

interface Options {
  gamesDir: string;
  operatorToken?: string;
  getCatalog(): GameCatalog;
  replaceCatalog(catalog: GameCatalog): void;
  reload(): Promise<LoadResult>;
}

export function createGameRegistrationHandler(options: Options) {
  let queue: Promise<unknown> = Promise.resolve();
  const expected = options.operatorToken ? createHash('sha256').update(options.operatorToken).digest() : undefined;
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (path !== '/api/games' && path !== '/api/games/requirements' && path !== '/api/games/conformance' && path !== '/api/games/scaffold' && path !== '/api/games/reload') return false;
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    if (req.method === 'GET' && path === '/api/games/requirements') { send(200, GAME_REGISTRATION_REQUIREMENTS); return true; }
    if (req.method === 'GET' && path === '/api/games/conformance') { send(200, catalogConformance(options.getCatalog())); return true; }
    if (req.method === 'GET' && path === '/api/games') { send(200, options.getCatalog().list()); return true; }
    if (req.method !== 'POST' || path === '/api/games/requirements' || path === '/api/games/conformance') { send(405, { error: 'method_not_allowed' }); return true; }
    if (!expected) { send(503, { error: 'registration_disabled' }); return true; }
    const authorization = req.headers.authorization ?? '';
    const supplied = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!supplied || !timingSafeEqual(expected, createHash('sha256').update(supplied).digest())) {
      send(401, { error: 'unauthorized' }); return true;
    }
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      const buffer = Buffer.from(chunk);
      size += buffer.length;
      if (size > GAME_REGISTRATION_REQUIREMENTS.registration.maxBodyBytes) { send(413, { error: 'body_too_large' }); return true; }
      chunks.push(buffer);
    }
    let directory: string | undefined;
    let scaffold: { directory: string; title: string; description: string } | undefined;
    if (path === '/api/games') {
      if (!(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) { send(415, { error: 'json_required' }); return true; }
      try {
        const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1
          || !('directory' in body) || typeof body.directory !== 'string' || body.directory.length > 80
          || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(body.directory)) throw new Error('invalid');
        directory = body.directory;
      } catch { send(400, { error: 'invalid_registration', message: 'Expected only { directory: "game-folder" }.' }); return true; }
    }
    if (path === '/api/games/scaffold') {
      if (!(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) { send(415, { error: 'json_required' }); return true; }
      try {
        const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('invalid');
        const candidate = body as Record<string, unknown>;
        // Only naming and card copy are accepted: never source, assets or paths.
        const extra = Object.keys(candidate).filter(key => !['directory', 'title', 'description'].includes(key));
        if (extra.length > 0) throw new Error('invalid');
        if (typeof candidate['directory'] !== 'string' || !GAME_DIRECTORY_RE.test(candidate['directory']) || candidate['directory'].length > 80) throw new Error('invalid');
        if (typeof candidate['title'] !== 'string' || typeof candidate['description'] !== 'string') throw new Error('invalid');
        const card = validateGameCard(candidate);
        if (!card.ok) { send(422, { error: 'game_card_invalid', problems: card.errors }); return true; }
        scaffold = { directory: candidate['directory'], title: candidate['title'], description: candidate['description'] };
      } catch { send(400, { error: 'invalid_scaffold', message: 'Expected { directory, title, description }.' }); return true; }
    }
    const operation = queue.then(async () => {
      if (path === '/api/games/reload') {
        const result = await options.reload();
        send(result.problems.length ? 207 : 200, { games: result.entries.map(entry => entry.manifest.id), problems: result.problems });
        return;
      }
      if (scaffold) {
        try {
          const created = await scaffoldGame({ gamesDir: options.gamesDir, ...scaffold });
          send(201, created);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'scaffold failed';
          send(/exists|EEXIST/.test(message) ? 409 : 422, { error: 'scaffold_failed', message });
        }
        return;
      }
      const loaded = await loadFileCatalog({ gamesDir: options.gamesDir, directories: [directory!], requireRuntime: true });
      if (loaded.problems.length || loaded.entries.length !== 1) { send(422, { error: 'game_requirements_failed', problems: loaded.problems }); return; }
      const entry = loaded.entries[0]!;
      const current = options.getCatalog();
      if (current.get(entry.manifest.id)) { send(409, { error: 'game_already_registered', id: entry.manifest.id }); return; }
      const next = new GameCatalog([...current.list().map(manifest => current.get(manifest.id)!), entry]);
      options.replaceCatalog(next);
      res.setHeader('location', '/api/games');
      send(201, { game: next.get(entry.manifest.id)!.manifest });
    });
    queue = operation.catch(() => {});
    try { await operation; } catch { send(500, { error: 'registration_failed' }); }
    return true;
  };
}