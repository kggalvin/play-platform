import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFile, readdir, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

/**
 * Serves the same prebuilt game bundles in development and production so
 * the catalog's integrity hashes describe the bytes delivered to browsers.
 */
function gameClientDevPlugin(): Plugin {
  const gamesRoot = fileURLToPath(new URL('../../games/', import.meta.url));
  return {
    name: 'play-game-clients',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const artwork = /^\/games\/([a-z0-9-]+)\/([a-z0-9-]+)\.svg$/.exec(req.url ?? '');
        if (artwork) {
          try {
            const source = await readFile(`${gamesRoot}${artwork[1]}/client/${artwork[2]}.svg`);
            res.setHeader('content-type', 'image/svg+xml'); res.end(source);
          } catch { res.statusCode = 404; res.end(); }
          return;
        }
        const match = /^\/games\/([a-z0-9-]+)\/client\.js(?:\?.*)?$/.exec(req.url ?? '');
        if (!match) return next();
        try {
          const source = await readFile(`${gamesRoot}${match[1]}/dist/client.js`, 'utf8');
          res.setHeader('content-type', 'text/javascript');
          res.end(source);
        } catch { res.statusCode = 404; res.end('Game bundle not built'); }
      });
    },
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'games/dunno/trivia.svg',
        source: await readFile(`${gamesRoot}dunno/client/trivia.svg`, 'utf8') });
      this.emitFile({ type: 'asset', fileName: 'games/charades/charades.svg',
        source: await readFile(`${gamesRoot}charades/client/charades.svg`, 'utf8') });
      this.emitFile({ type: 'asset', fileName: 'games/improv/improv.svg',
        source: await readFile(`${gamesRoot}improv/client/improv.svg`, 'utf8') });
      this.emitFile({ type: 'asset', fileName: 'games/mafia/mafia.svg',
        source: await readFile(`${gamesRoot}mafia/client/mafia.svg`, 'utf8') });
      this.emitFile({ type: 'asset', fileName: 'games/cold-read/cold-read.svg',
        source: await readFile(`${gamesRoot}cold-read/client/cold-read.svg`, 'utf8') });
      for (const game of await readdir(gamesRoot, { withFileTypes: true })) {
        if (!game.isDirectory()) continue;
        try { await access(`${gamesRoot}${game.name}/tsconfig.json`); }
        catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
          throw error;
        }
        // Only ship a client bundle when the build produced one; a native
        // game without client/client.ts (server-only or mid-port) is skipped.
        try {
          const client = await readFile(`${gamesRoot}${game.name}/dist/client.js`, 'utf8');
          this.emitFile({ type: 'asset', fileName: `games/${game.name}/client.js`, source: client });
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
        try {
          this.emitFile({ type: 'asset', fileName: `games/${game.name}/art.svg`, source: await readFile(`${gamesRoot}${game.name}/client/art.svg`, 'utf8') });
        } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
      }
    },
  };
}

// Base path: production is served behind Traefik under /play-platform (the
// prefix is stripped upstream, but asset URLs in index.html must keep it).
// Dev serves from root. Override with VITE_BASE for other mounts.
const base = process.env.VITE_BASE ?? (process.env.NODE_ENV === 'production' ? '/play-platform/' : '/');

// Dev proxy: WS and REST to the session service (:8940).
export default defineConfig({
  base,
  plugins: [gameClientDevPlugin(), react()],
  server: {
    port: 8941,
    proxy: {
      '/ws': { target: process.env.SESSION_SERVICE_URL ?? 'http://localhost:8940', ws: true },
      '/api': { target: process.env.SESSION_SERVICE_URL ?? 'http://localhost:8940', changeOrigin: true },
    },
  },
});