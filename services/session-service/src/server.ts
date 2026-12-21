import { createServer } from 'node:http';
import { GameCatalog, type CatalogEntry } from './catalog.js';
import { loadFileCatalog } from './catalog-loader.js';
import { ManagerError, SessionManager } from './manager.js';
import { loadConfig } from './config.js';
import { MemoryDurableStore, MemoryEphemeralStore, newId } from './store.js';
import { attachWsServer } from './ws-server.js';
import { readFileSync } from 'node:fs';
import { createGameRegistrationHandler } from './game-registration.js';
import { createAdminHandler } from './admin.js';

const cfg = loadConfig();
const durable = new MemoryDurableStore();
const ephemeral = new MemoryEphemeralStore();
const catalog = GameCatalog.default();

const manager = new SessionManager({ durable, ephemeral, catalog, config: cfg });
const GAMES_DIR = process.env['GAMES_DIR'] ?? new URL('../../../../games/', import.meta.url).pathname;
const tokenFile = process.env['GAME_REGISTRATION_TOKEN_FILE'];
const operatorToken = tokenFile ? readFileSync(tokenFile, 'utf8').trim() : process.env['GAME_REGISTRATION_TOKEN'];
const handleGames = createGameRegistrationHandler({
  gamesDir: GAMES_DIR, operatorToken,
  getCatalog: () => manager.getCatalog(),
  replaceCatalog: next => manager.replaceCatalog(next),
  reload: reloadCatalog,
});
// Operator administration and dungeon-master narration share the
// registration credential; see docs/game-registration.md.
const handleAdmin = createAdminHandler({
  operatorToken, durable, ephemeral, manager, newMessageId: () => newId('msg'),
});

const httpServer = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type, authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (url.pathname === '/healthz') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (url.pathname === '/api/games' || url.pathname === '/api/games/requirements' || url.pathname === '/api/games/conformance' || url.pathname === '/api/games/reload') {
    try { await handleGames(req, res); }
    catch { if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'registration_failed' })); }
    return;
  }

  if (url.pathname.startsWith('/api/admin/')) {
    try { await handleAdmin(req, res); }
    catch { if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'admin_failed' })); }
    return;
  }

  if (url.pathname === '/api/session' && req.method === 'POST') {
    // Optional home-screen choice: { gameId } selects the starting game.
    let startGameId: string | undefined;
    try {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      if (chunks.length > 0) {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { gameId?: string };
        if (typeof body.gameId === 'string') startGameId = body.gameId;
      }
    } catch {
      // Empty or malformed body: fall back to the default game.
    }
    const created = await manager.createSession(startGameId);
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        sessionId: created.session.sessionId,
        mediaRoomId: created.session.mediaRoomId,
        gameInstanceId: created.session.gameInstanceId,
        hostToken: created.host.token,
        inviteToken: created.inviteToken,
        joinUrl: manager.joinUrl(created.session.sessionId, created.inviteToken),
      }),
    );
    return;
  }

  const inviteJoinMatch = /^\/api\/session\/([^/]+)\/join$/.exec(url.pathname);
  if (inviteJoinMatch && req.method === 'POST') {
    let body: { inviteToken?: string; kind?: 'human' | 'agent'; persona?: unknown } = {};
    try {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as typeof body;
    } catch {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'malformed_body' }));
      return;
    }
    if (!body.inviteToken) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'invite_token_required' }));
      return;
    }
    try {
      const joined = await manager.join(inviteJoinMatch[1]!, { inviteToken: body.inviteToken, kind: body.kind ?? 'human', ...(body.persona !== undefined ? { persona: body.persona } : {}) });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ participantId: joined.participantId, role: joined.role, token: joined.token }));
    } catch (err) {
      const code = err instanceof ManagerError ? err.code : 'internal_error';
      const status = code === 'session_not_found' ? 404 : 401;
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: code }));
    }
    return;
  }

  const sessionMatch = /^\/api\/session\/([^/]+)$/.exec(url.pathname);
  if (sessionMatch && req.method === 'GET') {
    const info = await durable.getSession(sessionMatch[1]!);
    if (!info) {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'session_not_found' }));
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        sessionId: info.sessionId,
        mediaRoomId: info.mediaRoomId,
        currentGameId: info.currentGameId,
        gameInstanceId: info.gameInstanceId,
        switchEpoch: info.switchEpoch,
      }),
    );
    return;
  }


  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: 'not_found' }));
});

/**
 * Games tree scanned by the file loader; override with GAMES_DIR.
 * Default: the repo games/ directory, resolved from the compiled server
 * location (services/session-service/dist/src/server.js -> ../../../games).
 */
async function reloadCatalog() {
  const result = await loadFileCatalog({ gamesDir: GAMES_DIR, requireRuntime: true });
  // Merge: file-registered games win on id collisions; the current catalog's
  // entries (compiled-in defaults plus previously loaded files) survive when
  // no directory claims their id. Runtimes come from the file loader for
  // registered games, or from the existing catalog otherwise.
  const existing = manager.getCatalog();
  const merged = new Map<string, CatalogEntry>();
  for (const id of existing.list().map((m) => m.id)) {
    const entry = existing.get(id);
    if (entry) merged.set(id, entry);
  }
  for (const entry of result.entries) merged.set(entry.manifest.id, entry);
  manager.replaceCatalog(new GameCatalog([...merged.values()]));

  for (const p of result.problems) {
    console.warn(`[session-service] catalog: skipped ${p.directory}: ${p.reason}`);
  }
  console.log(`[session-service] catalog reloaded: ${merged.size} games (${result.entries.length} from files, ${result.problems.length} skipped)`);
  return result;
}

// Initial load at boot merges file-registered games into the default catalog.
void reloadCatalog();

process.on('SIGHUP', () => {
  void reloadCatalog();
});

const ws = attachWsServer(httpServer, {
  manager,
  ephemeral,
  getSessionInfo: async (sid) => {
    const s = await durable.getSession(sid);
    return s ? { mediaRoomId: s.mediaRoomId, gameInstanceId: s.gameInstanceId } : undefined;
  },
  getManifestForSession: async (sid) => {
    const s = await durable.getSession(sid);
    return s ? manager.getCatalog().get(s.currentGameId)?.manifest : undefined;
  },
  getParticipant: async (_sid, pid) => durable.getParticipant(pid),
});

httpServer.listen(cfg.port, () => {
  console.log(`[session-service] listening on :${cfg.port} (livekit=${cfg.livekitUrl})`);
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    void ws.close().then(() => manager.shutdown()).then(() => process.exit(0));
  });
}