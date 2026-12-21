import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { DECK_HELP } from '../packages/deck-games/src/help.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? '/usr/local/lib/python3.12/site-packages/playwright/driver/package');
const base = process.env.PLAY_PLATFORM_URL ?? 'http://127.0.0.1:18941';
const artifacts = process.env.ARTIFACTS ?? '/tmp/deck-help';
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  for (const [slug, help] of Object.entries(DECK_HELP)) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base);
    await page.getByLabel('Display name', { exact: true }).fill('Help Tester');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const card = page.locator(`[data-game-card="org.little-games.${slug}"]`);
    const homeHelp = card.locator('..').locator('details');
    await homeHelp.locator('summary').click();
    for (const line of [help.goal, ...help.steps, ...help.controls, ...help.tips]) assert.ok((await homeHelp.innerText()).includes(line), `${slug} homepage: ${line}`);
    await card.click();
    const root = page.locator(`[data-game="${slug}"]`);
    const gameHelp = root.locator('details[data-game-help]');
    await gameHelp.locator('summary').click();
    for (const line of [help.goal, ...help.steps, ...help.controls, ...help.tips]) assert.ok((await gameHelp.innerText()).includes(line), `${slug} in-game: ${line}`);
    for (const [size, width, height] of [['desktop', 1280, 900], ['mobile', 390, 844]]) {
      await page.setViewportSize({ width, height });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${slug} ${size}: no overflow`);
      if (slug === 'borrowed-eyes') await page.screenshot({ path: `${artifacts}/${slug}-${size}.png`, fullPage: true });
    }
    await gameHelp.locator('summary').click();
    assert.equal(await gameHelp.getAttribute('open'), null);
    assert.deepEqual(errors, []);
    console.log(`PASS ${slug}: homepage and in-game HTML help, desktop/mobile, collapse`);
    await page.close();
  }
} finally { await browser.close(); }