import test from 'node:test';
import { createServer } from 'node:http';
import { GameCatalog } from '../dist/src/catalog.js';
test('catalog loads', () => { GameCatalog.default(); });
test('http boots', async () => { const http = createServer(); await new Promise((r) => http.listen(0, '127.0.0.1', r)); http.closeAllConnections?.(); await new Promise((r) => http.close(r)); });
