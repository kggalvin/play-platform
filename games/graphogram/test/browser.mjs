import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const baseURL = process.env.PLAY_URL ?? 'http://127.0.0.1:18941';
const artifacts = process.env.ARTIFACTS ?? '/tmp/play-platform-browser';
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
try {
  const host = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  host.on('pageerror', error => errors.push(error.message));
  await host.goto(baseURL);
  const createdResponse = host.waitForResponse(response => response.url().endsWith('/api/session') && response.request().method() === 'POST');
  await host.getByRole('button', { name: 'Create a session' }).click();
  const created = await (await createdResponse).json();
  await host.getByRole('heading', { name: 'Graphogram' }).waitFor();
  await host.getByRole('button', { name: 'Enter graph' }).click();
  await host.getByText('1 voices | 0 links | revision 1', { exact: true }).waitFor();

  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
  guest.on('pageerror', error => errors.push(error.message));
  await guest.goto(`${baseURL}/?sessionId=${encodeURIComponent(created.sessionId)}&invite=${encodeURIComponent(created.inviteToken)}`);
  await guest.getByRole('heading', { name: 'Graphogram' }).waitFor();
  await guest.getByRole('button', { name: 'Enter graph' }).click();
  await host.getByText('2 voices | 0 links | revision 2', { exact: true }).waitFor();
  const snapshot = await host.request.get(`${baseURL}/api/session/${created.sessionId}`).then(response => response.json());
  const targetIds = await host.getByLabel('Target voice').locator('option').evaluateAll(options => options.map(option => option.value).filter(Boolean));
  for (const targetId of targetIds) {
    await host.getByLabel('Target voice').selectOption(targetId);
    await host.getByRole('button', { name: 'Link voice' }).click();
  }
  await guest.getByText('2 voices | 1 links | revision 3', { exact: true }).waitFor();
  await guest.getByRole('button', { name: 'Move right' }).click();
  await host.getByText('2 voices | 1 links | revision 4', { exact: true }).waitFor();

  for (const [name, page] of [['desktop', host], ['mobile', guest]]) {
    const canvas = page.locator('canvas');
    assert.ok(await canvas.evaluate(element => {
      const pixels = element.getContext('2d').getImageData(0, 0, element.width, element.height).data;
      let colored = 0;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        if (pixels[offset] > 70 || pixels[offset + 1] > 90 || pixels[offset + 2] > 90) colored++;
      }
      return colored > 1000;
    }), `${name} graph has visible nodes and links`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} has no horizontal overflow`);
    await page.screenshot({ path: `${artifacts}/graphogram-${name}.png`, fullPage: true });
  }

  await host.getByLabel('Switch game').selectOption('org.play.movement');
  await host.getByRole('heading', { name: 'Graphogram' }).waitFor({ state: 'detached' });
  await guest.getByRole('heading', { name: 'Graphogram' }).waitFor({ state: 'detached' });
  await host.getByLabel('Switch game').selectOption('org.little-games.graphogram');
  await host.getByRole('heading', { name: 'Graphogram' }).waitFor();
  await guest.getByRole('heading', { name: 'Graphogram' }).waitFor();
  const switched = await host.request.get(`${baseURL}/api/session/${created.sessionId}`).then(response => response.json());
  assert.equal(switched.mediaRoomId, snapshot.mediaRoomId);
  assert.notEqual(switched.gameInstanceId, snapshot.gameInstanceId);
  assert.equal(await host.locator('canvas').count(), 1);
  assert.equal(await guest.locator('canvas').count(), 1);
  assert.deepEqual(errors, []);
  console.log('PASS: two browsers, shared links, movement, desktop/mobile pixels, no overflow, switch disposal, persistent media identity');
} finally {
  await browser.close();
}