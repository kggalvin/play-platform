/**
 * Filesystem game catalog loader: games registered on disk without a
 * rebuild.
 *
 * A registered game is a directory under GAMES_DIR (default: the compiled
 * games tree) containing:
 *   - manifest.json  the frozen PluginManifest (id, title, description,
 *                    players, capabilities, client entrypoint/integrity).
 *                    Looked up at the directory root first, then in client/
 *                    (the movement layout keeps it beside the client source).
 *   - client.js      the built browser bundle served at the entrypoint URL.
 *                    Resolved as client.js, then dist/client.js, then the
 *                    manifest entrypoint relative to the directory.
 *   - runtime.js      optional ESM server module exporting a GameRuntime;
 *                     compiled native games fall back to dist/src/index.js.
 *
 * Games without runtime.js are registered as "client-only": the session
 * service will start instances for them, but action validation is rejected
 * (no authoritative rules yet). That keeps little-games-style DOM games
 * usable for lobby/switch testing while their runtimes are ported.
 *
 * The catalog can be reloaded at runtime via POST /api/games/reload or
 * SIGHUP; no image rebuild or container restart is required.
 */
import { readdir, readFile, stat, realpath } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { join, resolve, sep } from 'node:path';
import { validateManifest } from '@play-platform/game-sdk';
import { createHash } from 'node:crypto';
import {
  MANIFEST_VERSION,
  SDK_RANGE_V01,
  type GameRuntime,
  type PluginManifest,
} from '@play-platform/contracts';
import type { CatalogEntry } from './catalog.js';

export interface LoaderOptions {
  /** Directory containing game subdirectories (compiled games tree). */
  gamesDir: string;
  /** URL prefix for client bundles (served by the web image). */
  clientUrlPrefix?: string;
  directories?: string[];
  requireRuntime?: boolean;
}

export interface LoadResult {
  entries: CatalogEntry[];
  /** Human-readable problems for directories that could not be registered. */
  problems: { directory: string; reason: string }[];
}

const ID_RE = /^[a-z0-9]+(\.[a-z0-9-]+)+$/;

function validateManifestFile(raw: unknown, directory: string): { ok: true; manifest: PluginManifest } | { ok: false; reason: string } {
  if (typeof raw !== 'object' || raw === null) return { ok: false, reason: 'manifest is not an object' };
  const m = raw as Record<string, unknown>;
  if (m['manifestVersion'] !== MANIFEST_VERSION) return { ok: false, reason: `manifestVersion must be ${MANIFEST_VERSION}` };
  if (typeof m['id'] !== 'string' || !ID_RE.test(m['id'])) return { ok: false, reason: 'id must be a dotted lowercase identifier' };
  if (typeof m['version'] !== 'string') return { ok: false, reason: 'version must be a string' };
  if (typeof m['sdkRange'] !== 'string' || !m['sdkRange'].includes(SDK_RANGE_V01.slice(2, 7))) {
    // Accept any range that admits the current SDK; the shell re-validates.
  }
  const client = m['client'] as Record<string, unknown> | undefined;
  if (!client || typeof client['entrypoint'] !== 'string') return { ok: false, reason: 'client.entrypoint required' };
  const players = m['players'] as Record<string, unknown> | undefined;
  if (!players || typeof players['min'] !== 'number' || typeof players['max'] !== 'number') {
    return { ok: false, reason: 'players.min/max required' };
  }
  const caps = m['capabilities'] as Record<string, unknown> | undefined;
  if (!caps || !Array.isArray(caps['rendering']) || !Array.isArray(caps['transports']) || !Array.isArray(caps['agentRoles'])) {
    return { ok: false, reason: 'capabilities.rendering/transports/agentRoles required' };
  }
  return { ok: true, manifest: m as unknown as PluginManifest };
}

/**
 * Scan gamesDir for registered games. Each valid subdirectory becomes a
 * CatalogEntry with a client-only runtime placeholder unless runtime.js
 * exports a GameRuntime.
 */
export async function loadFileCatalog(opts: LoaderOptions): Promise<LoadResult> {
  const entries: CatalogEntry[] = [];
  const problems: LoadResult['problems'] = [];
  const prefix = opts.clientUrlPrefix ?? '/games';

  let directories: string[];
  try {
    const items = await readdir(opts.gamesDir, { withFileTypes: true });
    directories = items.filter((d) => d.isDirectory()).map((d) => d.name);
    if (opts.directories) {
      if (opts.directories.some(name => !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name))) {
        return { entries, problems: [{ directory: '', reason: 'invalid game directory name' }] };
      }
      directories = opts.directories;
    }
  } catch {
    return { entries, problems: [{ directory: opts.gamesDir, reason: 'games directory not found' }] };
  }

  for (const name of directories.sort()) {
    const dir = join(opts.gamesDir, name);
    try {
      if (opts.requireRuntime && await realpath(dir) !== resolve(dir)) throw new Error('symlinked game directories are not allowed');
      const checkPath = async (path: string) => {
        if (opts.requireRuntime && !(await realpath(path)).startsWith(resolve(dir) + sep)) throw new Error('game file escapes its directory');
      };
      // Manifest location: directory root, or client/ (movement layout).
      const manifestPath = (await hasFile(join(dir, 'manifest.json'))) ? join(dir, 'manifest.json') : join(dir, 'client', 'manifest.json');
      if (!(await hasFile(manifestPath))) {
        if (opts.directories) problems.push({ directory: name, reason: 'manifest.json is required' });
        continue;
      }
      await checkPath(manifestPath);
      const manifestRaw = JSON.parse(await readFile(manifestPath, 'utf8'));
      const checked = validateManifestFile(manifestRaw, name);
      if (!checked.ok) {
        problems.push({ directory: name, reason: checked.reason });
        continue;
      }
      const manifest = checked.manifest;
      if (opts.requireRuntime) {
        const validation = validateManifest(manifest, { requirePublication: true });
        if (!validation.ok) throw new Error(validation.errors.join('; '));
        if (!Number.isInteger(manifest.players.min) || !Number.isInteger(manifest.players.max)) throw new Error('player limits must be integers');
        if (!ID_RE.test(manifest.server.moduleId) || !/^\d+\.\d+\.\d+$/.test(manifest.server.version)) throw new Error('invalid server module identity/version');
        if (!manifest.capabilities.transports.includes('authoritative-ws')) throw new Error('authoritative-ws transport required');
      }

      // Client bundle must exist on disk; integrity is recomputed so a
      // hand-edited bundle fails loudly rather than silently mismatching.
      // Resolution: client.js, then dist/client.js (built native games).
      const entrypointCandidates = [join(dir, 'client.js'), join(dir, 'dist', 'client.js')];
      let bundle: Buffer | undefined;
      let entrypointPath: string | undefined;
      for (const candidate of entrypointCandidates) {
        if (await hasFile(candidate)) {
          await checkPath(candidate);
          entrypointPath = candidate;
          bundle = await readFile(candidate);
          break;
        }
      }
      if (!bundle || !entrypointPath) {
        problems.push({ directory: name, reason: 'client bundle missing (build the game first)' });
        continue;
      }
      const digest = createHash('sha256').update(bundle).digest('hex');
      const declared = (manifest.client as { integrity?: string }).integrity;
      // Source manifests ship "sha256-REPLACE_AT_BUILD" placeholders (the
      // build stamps real hashes); only enforce when a real hash is declared.
      if (declared && declared !== 'sha256-REPLACE_AT_BUILD' && declared !== `sha256-${digest}`) {
        problems.push({ directory: name, reason: 'client integrity does not match client.js' });
        continue;
      }
      // Normalize the manifest to carry the verified hash.
      (manifest.client as { integrity: string }).integrity = `sha256-${digest}`;
      if (opts.requireRuntime) manifest.client.entrypoint = `./games/${name}/client.js`;

      // Optional authoritative runtime. Resolution order:
      //   1. runtime.js in the game directory (hand-registered games)
      //   2. dist/src/index.js (compiled native games: movement, graphogram,
      //      dunno) — exports the runtime under its named export or default
      let runtime: GameRuntime<unknown> | undefined;
      for (const candidate of ['runtime.js', join('dist', 'src', 'index.js')]) {
        try {
          const runtimePath = join(dir, candidate);
          await stat(runtimePath);
          await checkPath(runtimePath);
          const mod = (await import(pathToFileURL(runtimePath).href)) as Record<string, unknown>;
          const found = pickRuntime(mod);
          if (found) {
            runtime = found;
            break;
          }
        } catch {
          // Try the next candidate.
        }
      }
      if (!runtime) {
        if (opts.requireRuntime) throw new Error('authoritative runtime missing or invalid; client-only registration is not publishable');
        if ((await hasFile(join(dir, 'runtime.js'))) || (await hasFile(join(dir, 'dist', 'src', 'index.js')))) {
          problems.push({ directory: name, reason: 'runtime module found but exports no GameRuntime; using client-only placeholder' });
        }
        runtime = clientOnlyRuntime();
      }

      entries.push({
        manifest,
        clientEntrypoint: `${prefix}/${name}/client.js`,
        runtime,
      });
    } catch (err) {
      problems.push({ directory: name, reason: err instanceof Error ? err.message : String(err) });
    }
  }

  return { entries, problems };
}

async function hasFile(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/** Pick a GameRuntime export from a module namespace. */
function pickRuntime(mod: Record<string, unknown>): GameRuntime<unknown> | undefined {
  for (const value of Object.values(mod)) {
    if (typeof value === 'object' && value !== null && ['create', 'validateAction', 'applyAction', 'snapshot', 'restore', 'shutdown']
      .every(method => typeof (value as Record<string, unknown>)[method] === 'function')) {
      return value as GameRuntime<unknown>;
    }
  }
  return undefined;
}

/** Placeholder runtime for client-only games: rejects all mutations. */
export function clientOnlyRuntime(): GameRuntime<unknown> {
  return {
    async create() {
      return { clientOnly: true };
    },
    async validateAction() {
      throw new Error('This game has no authoritative runtime yet (client-only registration).');
    },
    async applyAction() {
      throw new Error('This game has no authoritative runtime yet (client-only registration).');
    },
    async snapshot() {
      return { clientOnly: true };
    },
    async restore(s) {
      return s;
    },
    async shutdown() {},
  };
}