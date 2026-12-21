import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createGamePreview } from './serve-little-games.mjs';
import { gameProjects } from './game-projects.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const server = createGamePreview().listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;
const artifacts = process.env.ARTIFACTS ?? '/tmp/little-games-browser';
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox', '--use-fake-device-for-media-stream'] });
const results = [];
try {
  assert.equal((await fetch(`${base}/package.json`)).status, 404);
  for (const game of (await gameProjects()).filter(game => game.legacy)) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    const missing = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.url().startsWith(base) && response.status() >= 400) missing.push(new URL(response.url()).pathname);
    });
    try {
      if (game.legacy.status === 'external') {
        let destination = '';
        await page.route('https://morphazoid.com/**', route => {
          destination = route.request().url();
          return route.fulfill({ contentType: 'text/html', body: '<title>External destination intercepted</title>' });
        });
        await page.goto(`${base}/games/${game.name}/`);
        await page.waitForURL('https://morphazoid.com/witch.html');
        assert.equal(destination, game.legacy.externalUrl);
      } else {
        await page.goto(`${base}/games/${game.name}/`, { waitUntil: 'networkidle', timeout: 30000 });
        assert.ok((await page.locator('body').innerText()).trim().length > 30, 'Rendered game content');
        assert.ok(await page.locator('button, canvas, input').count(), 'Game controls present');
        await page.screenshot({ path: `${artifacts}/${game.name}-desktop.png` });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.screenshot({ path: `${artifacts}/${game.name}-mobile.png` });
        assert.deepEqual(missing, [], 'Local dependencies load');
        assert.deepEqual(errors, [], 'No uncaught startup errors');
      }
      results.push({ game: game.name, status: 'pass', mode: game.legacy.status });
    } catch (error) {
      results.push({ game: game.name, status: 'fail', error: error.message, errors, missing });
    } finally { await page.close(); }
    console.log(JSON.stringify(results.at(-1)));
  }
  await writeFile(`${artifacts}/results.json`, JSON.stringify(results, null, 2));
  assert.equal(results.filter(result => result.status === 'fail').length, 0, 'All game entries must pass browser startup');
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}