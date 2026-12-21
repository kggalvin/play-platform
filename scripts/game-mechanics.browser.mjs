/**
 * Browser-level game mechanics tests using multiple JS session joiners.
 *
 * Runs inside the test-utilities image (playwright ships with its node
 * driver; chromium must already be installed). Launches N headless browser
 * contexts against the deployed Play Platform, joins them to one session via
 * invite links, plays the movement game through real keyboard input, and
 * asserts the authoritative loop: input -> receipt -> revision -> fanout ->
 * other joiners' canvases update.
 *
 * Usage (from repo root):
 *   docker run --rm --network host \
 *     -v "$PWD":/workspace:ro test-utilities \
 *     node scripts/game-mechanics.browser.mjs
 *
 * Environment:
 *   PLAY_PLATFORM_URL  base URL (default https://videohead.duckdns.org/play-platform)
 *   MECHANICS_CONTEXTS joiner count (default 3)
 */
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const BASE = (process.env['PLAY_PLATFORM_URL'] ?? 'https://videohead.duckdns.org/play-platform').replace(/\/+$/, '');
const CONTEXTS = Number(process.env['MECHANICS_CONTEXTS'] ?? 3);

const pw = require('/usr/local/lib/python3.12/site-packages/playwright/driver/package');

const NAMES = ['FoxCommuter', 'WolfPlayer', 'FrogJumper', 'OwlGazer', 'BeeKeeper'];

async function waitFor(fn, { timeoutMs = 8000, intervalMs = 100, label = 'condition' } = {}) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await fn();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${label}`);
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

/** Create a session via REST and return the join URL. */
async function createSession() {
  const res = await fetch(`${BASE}/api/session`, { method: 'POST' });
  assert.equal(res.status, 201, 'session create');
  const body = await res.json();
  assert.match(body.sessionId, /^ses_/);
  assert.ok(body.joinUrl.includes('invite='), 'join URL carries invite');
  return body;
}

/** Join one browser context to the session and wait for the game canvas. */
async function joiner(browser, { name, icon, joinUrl }) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // Seed the persona so the login screen is skipped (mirrors a returning user).
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((p) => localStorage.setItem('play-platform.persona.v1', JSON.stringify(p)), { displayName: name, icon });
  await page.goto(joinUrl, { waitUntil: 'domcontentloaded' });

  // Wait for the in-session shell: the game canvas mounts, and the People
  // list eventually carries this joiner's persona (fanout). The status line
  // only fills with "rev N" once a snapshot arrives, so don't gate on it.
  await waitFor(() => page.locator('canvas').first().isVisible(), { label: `${name} game canvas` });
  await waitFor(() => page.locator('aside ul').first().innerText().then((t) => t.includes(name)), {
    label: `${name} visible in People`,
  });

  return { context, page, errors, name };
}

/** Press a movement key and wait for the revision counter to advance. */
async function moveAndAwait(j, key, prevRevision) {
  await j.page.locator('canvas').first().click({ position: { x: 5, y: 5 } });
  await j.page.keyboard.press(key);
  await waitFor(
    async () => {
      const text = await j.page.locator('aside p').last().innerText();
      const m = /rev (\d+)/.exec(text);
      return m && Number(m[1]) > prevRevision ? Number(m[1]) : null;
    },
    { label: `${j.name} revision advance after ${key}` },
  );
}

function currentRevision(text) {
  const m = /rev (\d+)/.exec(text);
  return m ? Number(m[1]) : 0;
}

/** Count non-background pixels on a joiner's canvas (player dots present). */
async function canvasDots(page) {
  return page.evaluate(() => {
    const c = document.querySelector('canvas');
    if (!c) return -1;
    const g = c.getContext('2d');
    const data = g.getImageData(0, 0, c.width, c.height).data;
    let nonBg = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (Math.abs(data[i] - 16) > 30 || Math.abs(data[i + 1] - 20) > 30 || Math.abs(data[i + 2] - 24) > 30) nonBg++;
    }
    return nonBg;
  });
}

async function main() {
  const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
  const joiners = [];
  try {
    // 1. Create the session.
    const session = await createSession();
    console.log(`session ${session.sessionId} created; joining ${CONTEXTS} browsers`);

    // 2. Join all browsers via the same shared invite (multi-use).
    for (let i = 0; i < CONTEXTS; i++) {
      joiners.push(
        await joiner(browser, {
          name: NAMES[i] ?? `Player${i}`,
          icon: ['🦊', '🐺', '🐸', '🦉', '🐝'][i] ?? '⭐',
          joinUrl: session.joinUrl,
        }),
      );
      console.log(`  ${NAMES[i] ?? `Player${i}`} joined`);
    }

    // 3. Everyone sees everyone: participant fanout carries personas.
    for (const j of joiners) {
      const people = await j.page.locator('aside ul').first().innerText();
      for (const other of joiners.filter((o) => o !== j)) {
        assert.ok(people.includes(other.name), `${j.name} should see ${other.name} in People`);
      }
    }
    console.log('participant fanout: all joiners see all personas');

    // 4. Host moves; every other joiner's revision and canvas follow.
    //    Focus the canvas once, then pace keypresses: the status line lags
    //    the authoritative revision slightly under fanout backpressure.
    const host = joiners[0];
    const others = joiners.slice(1);
    await host.page.locator('canvas').first().click({ position: { x: 5, y: 5 } });
    let hostRev = currentRevision(await host.page.locator('aside p').last().innerText());
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
      await host.page.keyboard.press(key);
      await host.page.waitForTimeout(400);
      hostRev = await waitFor(
        async () => {
          const text = await host.page.locator('aside p').last().innerText();
          const rev = currentRevision(text);
          return rev > hostRev ? rev : null;
        },
        { timeoutMs: 8000, label: `host ${key} advance` },
      );
    }
    for (const j of others) {
      await waitFor(
        async () => currentRevision(await j.page.locator('aside p').last().innerText()) >= hostRev,
        { label: `${j.name} catches up to rev ${hostRev}` },
      );
      const dots = await canvasDots(j.page);
      assert.ok(dots > 0, `${j.name} canvas should render player dots (got ${dots})`);
    }
    console.log(`host moved to rev ${hostRev}; all joiners rendered dots`);

    // 5. A second joiner moves; the host sees it (bidirectional authority).
    const mover = others[0];
    const moverRev = currentRevision(await mover.page.locator('aside p').last().innerText());
    await moveAndAwait(mover, 'ArrowRight', moverRev);
    await waitFor(
      async () => currentRevision(await host.page.locator('aside p').last().innerText()) > hostRev,
      { label: 'host sees mover action' },
    );
    console.log('bidirectional: second joiner action reached host');

    // 6. Dedupe/reject surface: no page errors anywhere.
    for (const j of joiners) {
      assert.deepEqual(j.errors, [], `${j.name} should have no page errors`);
    }
    console.log('no page errors across all joiners');
    console.log('PASS: game mechanics multi-joiner test');
  } finally {
    for (const j of joiners) await j.context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

main().catch((err) => {
  console.error('FAIL:', err.message);
  process.exit(1);
});