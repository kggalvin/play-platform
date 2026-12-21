import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4' };

export function createGamePreview() {
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      const pathname = decodeURIComponent(url.pathname);
      if (!pathname.startsWith('/games/') && !pathname.startsWith('/vendor/gamebrain/')) {
        response.writeHead(404); response.end(); return;
      }
      let filename = resolve(root, '.' + pathname);
      const allowed = [resolve(root, 'games') + sep, resolve(root, 'vendor/gamebrain') + sep];
      if (!allowed.some(prefix => filename.startsWith(prefix))) throw new Error('Outside preview');
      if ((await stat(filename)).isDirectory()) filename = resolve(filename, 'index.html');
      filename = await realpath(filename);
      if (!allowed.some(prefix => filename.startsWith(prefix))) throw new Error('Outside preview');
      const contents = await readFile(filename);
      response.writeHead(200, { 'content-type': types[extname(filename)] ?? 'application/octet-stream',
        'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      response.end(contents);
    } catch { response.writeHead(404); response.end(); }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  createGamePreview().listen(Number(process.env.PORT ?? 18943), '0.0.0.0', () => {
    console.log('Standalone games preview ready on port ' + (process.env.PORT ?? 18943));
  });
}