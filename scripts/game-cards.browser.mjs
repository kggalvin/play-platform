import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? '/usr/local/lib/python3.12/site-packages/playwright/driver/package');
const base = (process.env.PLAY_PLATFORM_URL ?? 'http://127.0.0.1:18941').replace(/\/$/, '');
const response = await fetch(`${base}/api/games`);
assert.equal(response.status, 200);
const games = await response.json();
assert.ok(games.length > 0);
assert.equal(new Set(games.map(game => game.id)).size, games.length);
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  for (const game of games) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/`);
    await page.getByLabel('Display name', { exact: true }).fill('Card Tester');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.locator('[data-game-card]').first().waitFor();
    assert.equal(await page.locator('[data-game-card]').count(), games.length);
    const card = page.locator(`[data-game-card="${game.id}"]`);
    assert.equal(await card.count(), 1);
    assert.ok((await card.innerText()).includes(game.title));
    assert.ok((await card.innerText()).includes(game.description));
    const creation = page.waitForResponse(result => result.url().endsWith('/api/session') && result.request().method() === 'POST');
    await card.click();
    const created = await creation;
    assert.equal(created.status(), 201);
    assert.equal(created.request().postDataJSON().gameId, game.id);
    const session = await created.json();
    await page.getByLabel('Switch game').waitFor();
    const current = await page.request.get(`${base}/api/session/${session.sessionId}`);
    assert.equal(current.status(), 200);
    assert.equal((await current.json()).currentGameId, game.id);
    await page.waitForFunction(() => (document.querySelector('[data-testid="game-mount"]')?.childElementCount ?? 0) > 0);
    assert.deepEqual(errors, []);
    console.log(`PASS Game Card -> session -> plugin: ${game.id}`);
    await page.close();
  }
} finally { await browser.close(); }