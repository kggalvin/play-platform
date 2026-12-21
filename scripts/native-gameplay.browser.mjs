import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import test from 'node:test';
import { once } from 'node:events';
import { createGamePreview } from './serve-little-games.mjs';
import { games as deckGames } from '../packages/deck-games/src/runtime.mjs';

const cases = {
  ...Object.fromEntries(deckGames.map(game => [game.id, {
    game: `org.little-games.${game.id}`, run: fixture => deckGame(fixture, game),
  }])),
  'green-screen': { game: 'org.little-games.green-screen', run: greenScreen },
  'green-screen-ui': { game: 'org.little-games.green-screen', run: greenScreenUI },
  movement: { game: 'org.play.movement', run: movement },
  graphogram: { game: 'org.little-games.graphogram', run: graphogram },
  dunno: { game: 'org.little-games.dunno', run: dunno },
  charades: { game: 'org.little-games.charades', run: charades },
  'charades-timeout': { game: 'org.little-games.charades', run: charadesTimeout },
  improv: { game: 'org.little-games.improv', run: improv },
  mafia: { game: 'org.little-games.mafia', run: mafia },
  'cold-read': { game: 'org.little-games.cold-read', run: coldRead },
  'sherlock-hmmms': { game: 'org.little-games.sherlock-hmmms', run: sherlock },
  'over-your-shoulder': { game: 'org.little-games.over-your-shoulder', run: shoulder },
  chatbots: { game: 'org.little-games.chatbots', run: chatbots },
  semantic: { game: 'org.little-games.semantic', run: semantic },
  'pirate-choir': { game: 'org.little-games.pirate-choir', run: pirate },
  'borrowed-voices': { game: 'org.little-games.borrowed-voices', run: borrowed },
  marionettes: { game: 'org.little-games.marionettes', run: fixture => handGame(fixture, 'marionettes') },
  'sticky-fingers': { game: 'org.little-games.sticky-fingers', run: fixture => handGame(fixture, 'sticky-fingers') },
  'swords-and-wizards': { game: 'org.play.swords-and-wizards', run: swordsWizards },
  'gravity-pong': { game: 'org.play.gravity-pong', run: gravityPong },
  'quantum-maze': { game: 'org.play.quantum-maze', run: quantumMaze },
  'tiny-planet': { game: 'org.play.tiny-planet', run: tinyPlanet },
  media: { game: 'org.little-games.dunno', run: media },
};
const args = process.argv.slice(2);
const listOnly = args.length === 1 && args[0] === '--list';
const selected = args.length === 0 || (args.length === 1 && args[0] === '--all') ? Object.keys(cases) : [...new Set(args)];
if (listOnly) {
  console.log(Object.keys(cases).join('\n'));
} else {
  const unknown = selected.filter(name => !Object.hasOwn(cases, name));
  if (unknown.length) throw new Error(`Unknown gameplay test: ${unknown.join(', ')}. Choose ${Object.keys(cases).join(', ')}, --all, or --list.`);
}

const require = createRequire(import.meta.url);
const base = (process.env.PLAY_PLATFORM_URL ?? 'http://127.0.0.1:18941').replace(/\/$/, '');
const artifacts = process.env.ARTIFACTS ?? '/tmp/native-gameplay';
if (!listOnly) {
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? '/usr/local/lib/python3.12/site-packages/playwright/driver/package');
  await mkdir(artifacts, { recursive: true });
  for (const name of selected) {
    await test(`gameplay: ${name}`, { timeout: 180_000 }, async () => {
      const browser = await chromium.launch({ args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
      try {
        const fixture = await createSession(browser, cases[name].game);
        await cases[name].run(fixture);
        assert.deepEqual(fixture.errors, [], 'No uncaught browser errors');
      } finally { await browser.close(); }
    });
  }
}

async function createSession(browser, gameId) {
  const host = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  const privateFrames = [];
  for (const [page, name] of [[host, 'Host Tester'], [guest, 'Guest Tester']]) {
    if (process.env.PLAY_PLATFORM_LOCAL_NETWORK === '1') {
      await page.context().grantPermissions(['local-network-access'], { origin: new URL(base).origin });
    }
    page.on('pageerror', error => errors.push(`${name}: ${error.message}`));
    await page.goto(`${base}/`);
    await page.getByLabel('Display name', { exact: true }).fill(name);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
  }
  guest.on('websocket', socket => socket.on('framereceived', frame => {
    try {
      const envelope = JSON.parse(String(frame.payload));
      if (envelope.type === 'game.state.snapshot') privateFrames.push(envelope.payload.state);
      if (envelope.type === 'game.state.delta') privateFrames.push(envelope.payload.delta);
    } catch {}
  }));
  const createdResponse = host.waitForResponse(response => response.url().endsWith('/api/session') && response.request().method() === 'POST');
  await host.locator(`[data-game-card="${gameId}"]`).click();
  const response = await createdResponse;
  assert.equal(response.status(), 201, 'Session creation succeeds');
  const session = await response.json();
  await waitForGame(host, gameId);
  await guest.goto(`${base}/?sessionId=${encodeURIComponent(session.sessionId)}&invite=${encodeURIComponent(session.inviteToken)}`);
  await waitForGame(guest, gameId);
  const current = await sessionInfo(host, session);
  assert.equal(current.currentGameId, gameId);
  return { host, guest, session, errors, privateFrames };
}

async function waitForGame(page, gameId) {
  await page.getByLabel('Switch game').waitFor();
  if (gameId === 'org.play.movement') await page.locator('[data-testid="game-mount"] canvas').waitFor();
  else if (gameId === 'org.little-games.graphogram') await page.getByRole('heading', { name: 'Graphogram', exact: true }).waitFor();
  else await page.locator(`[data-game="${gameId.split('.').at(-1)}"]`).waitFor();
}

async function sessionInfo(page, session) {
  const response = await page.request.get(`${base}/api/session/${session.sessionId}`);
  assert.equal(response.status(), 200);
  return response.json();
}

async function deckGame({ host, guest, session, privateFrames }, game) {
  const root = `[data-game="${game.id}"]`;
  for (const page of [host, guest]) await page.locator(root).getByRole('button', { name: 'Join table', exact: true }).click();
  for (const page of [host, guest]) await page.locator(`${root}[data-seats="2"]`).waitFor();
  await host.locator(root).getByRole('button', { name: 'Start round', exact: true }).click();
  for (const page of [host, guest]) await page.locator(`${root}[data-phase="playing"]`).waitFor();
  const canvas = guest.locator(root).locator('canvas');
  await canvas.focus(); await canvas.press('ArrowRight'); await canvas.press('Space');
  if (game.buttons.length) await guest.locator(root).getByRole('button', { name: game.buttons[0], exact: true }).click();
  await guest.waitForFunction(selector => Number(document.querySelector(selector)?.dataset.tick) >= 10, root);
  const latest = privateFrames.at(-1);
  assert.equal(latest.players.length, 2);
  assert.equal(latest.me, 1);
  assert.ok(latest.tick >= 10 && latest.state, 'Guest receives authoritative per-player frames');
  if (!game.view) assert.equal(latest.players[1].x, .55, 'Guest keyboard input is accepted by the authoritative runtime');
  if (game.id === 'velvet-rope') assert.deepEqual(latest.state.choice, [-1, 0], 'Guest sees its own ballot but not the host ballot');
  assert.ok(!('board' in latest) && !('random' in latest), 'Server checkpoint stays off the wire');
  if (game.id === 'borrowed-eyes') assert.ok(latest.state.goal, 'Navigator receives private dive chart');
  for (const [size, page] of [['desktop', host], ['mobile', guest]]) {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${size} fits viewport`);
    const variation = await page.locator(root).locator('canvas').evaluate(element => {
      const pixels = element.getContext('2d').getImageData(0, 0, element.width, element.height).data;
      const colors = new Set();
      for (let offset = 0; offset < pixels.length; offset += 400) colors.add(`${pixels[offset]},${pixels[offset + 1]},${pixels[offset + 2]}`);
      return colors.size;
    });
    assert.ok(variation > 3, `${game.id} ${size} renders game artwork`);
    await page.screenshot({ path: `${artifacts}/${game.id}-${size}.png`, fullPage: true });
  }
  if (game.id === 'hotel-portage') {
    for (const page of [host, guest]) {
      await page.locator('[data-media-connected="true"]').waitFor();
      await page.getByRole('button', { name: 'Turn camera on', exact: true }).click();
      await page.getByRole('button', { name: 'Unmute microphone', exact: true }).click();
    }
    for (const page of [host, guest]) await page.waitForFunction(selector => {
      const element = document.querySelector(selector);
      return Number(element?.dataset.mediaTracks) >= 2 && Number(element?.dataset.videoDraws) > 0;
    }, root, { timeout: 60000 });
  }
  const before = await sessionInfo(host, session);
  await host.getByLabel('Switch game').selectOption('org.little-games.dunno');
  for (const page of [host, guest]) {
    await waitForGame(page, 'org.little-games.dunno');
    assert.equal(await page.locator(root).count(), 0, 'Native game is disposed after switch');
  }
  assert.equal((await sessionInfo(host, session)).mediaRoomId, before.mediaRoomId);
  if (game.id === 'hotel-portage') {
    for (const page of [host, guest]) {
      await page.locator('[data-media-connected="true"]').waitFor();
      await page.getByRole('button', { name: 'Turn camera off', exact: true }).click();
      await page.getByRole('button', { name: 'Mute microphone', exact: true }).click();
    }
  }
}

async function greenScreen({ host, guest, privateFrames, session }) {
  const root = '[data-game="green-screen"]';
  for (const page of [host, guest]) await page.locator(root).getByRole('button', { name: 'Join stage', exact: true }).click();
  await guest.locator(`${root} #count`).filter({ hasText: '/ 2' }).waitFor();
  assert.equal(await host.locator(`${root} button[data-place]`).count(), 90);
  await host.locator(`${root} button[data-place="cafe"]`).click();
  await guest.locator(`${root} #stage[data-place="cafe"]`).waitFor();
  await host.locator(root).getByRole('button', { name: 'Props', exact: true }).click();
  const prop = host.locator(`${root} button[data-wear]`).first();
  const propId = await prop.getAttribute('data-wear');
  await prop.click();
  await host.locator(`${root} #look`).filter({ hasText: '1 on you' }).waitFor();
  await host.locator(`${root} #pass`).click();
  await guest.locator(`${root} #look`).filter({ hasText: '1 on you' }).waitFor();
  assert.deepEqual(privateFrames.at(-1).people[1].items, [propId]);
  assert.deepEqual(privateFrames.at(-1).people[0].items, []);
  await host.locator(root).getByRole('button', { name: 'Spotlight', exact: true }).click();
  await guest.waitForFunction(selector => {
    const element = document.querySelector(selector);
    return element?.shadowRoot?.querySelector('.actor')?.style.width === '63%';
  }, root);
  await guest.locator(root).getByRole('button', { name: 'Line up', exact: true }).click();
  for (const page of [host, guest]) {
    await page.locator('[data-media-connected="true"]').waitFor();
    await page.getByRole('button', { name: 'Turn camera on', exact: true }).click();
    await page.waitForFunction(selector => {
      const shadow = document.querySelector(selector)?.shadowRoot;
      return shadow && [...shadow.querySelectorAll('.actor canvas')].some(canvas => {
        const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        return pixels.some((value, index) => index % 4 === 3 && value > 0);
      });
    }, root, { timeout: 60000 });
  }
  await host.locator(root).getByRole('button', { name: 'Wardrobe', exact: true }).click();
  await host.locator(`${root} button[data-wear]`).first().click();
  await host.locator(`${root} .actor.mine .greenWear [data-wear]`).first().waitFor();
  for (const [name, page] of [['desktop', host], ['mobile', guest]]) {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.ok(await page.locator(`${root} #stage`).evaluate(element => getComputedStyle(element).getPropertyValue('--set').includes('cafe')));
    await page.screenshot({ path: `${artifacts}/green-screen-${name}.png`, fullPage: true });
  }
  const before = await sessionInfo(host, session);
  await host.getByLabel('Switch game').selectOption('org.little-games.dunno');
  await waitForGame(host, 'org.little-games.dunno'); await waitForGame(guest, 'org.little-games.dunno');
  assert.equal(await host.locator(root).count(), 0);
  assert.equal((await sessionInfo(host, session)).mediaRoomId, before.mediaRoomId);
  for (const page of [host, guest]) await page.getByRole('button', { name: 'Turn camera off', exact: true }).click();
  console.log('PASS Green Screen: original studio UI, 90 sets, props, wardrobe, cast layout, video cutouts, mobile and switch cleanup');
}

async function greenScreenUI({ host, guest }) {
  const server = createGamePreview().listen(0, '127.0.0.1');
  await once(server, 'listening');
  let originalContext;
  const reference = `http://127.0.0.1:${server.address().port}/vendor/gamebrain/playtest/green-screen.html`;
  try {
    originalContext = await host.context().browser().newContext();
    const original = await originalContext.newPage();
    await original.goto(reference);
    await original.locator('button[data-place="cafe"]').waitFor();
    const native = host.locator('[data-game="green-screen"]');
    await native.getByRole('button', { name: 'Join stage', exact: true }).click();
    await native.locator('#count').filter({ hasText: 'Solo' }).waitFor();
    const inventory = async root => ({
      ids: await root.locator('button[data-place]').evaluateAll(buttons => buttons.map(button => button.dataset.place)),
      labels: await root.locator('button[data-place] span').allTextContents(),
      images: await root.locator('button[data-place] img').evaluateAll(images => images.map(image => new URL(image.src).pathname.split('/').slice(-2).join('/'))),
    });
    assert.deepEqual(await inventory(native), await inventory(original.locator('body')), 'Original set IDs, labels and image assets are preserved');
    for (const tab of ['Wardrobe', 'Props']) {
      await original.getByRole('button', { name: tab, exact: true }).click();
      await native.getByRole('button', { name: tab, exact: true }).click();
      const illustrations = buttons => buttons.map(button => {
        const figure = button.querySelector('figure').cloneNode(true);
        for (const image of figure.querySelectorAll('image[href]')) {
          const url = new URL(image.getAttribute('href'));
          image.setAttribute('href', url.pathname.split('/playtest/')[1]);
        }
        return { id: button.dataset.wear, text: button.textContent, art: figure.innerHTML };
      });
      const originalItems = await original.locator('button[data-wear]').evaluateAll(illustrations);
      const nativeItems = await native.locator('button[data-wear]').evaluateAll(illustrations);
      assert.deepEqual(nativeItems, originalItems, `${tab} preserves the actual original illustrations`);
    }
    for (const root of [original, native]) {
      await root.getByRole('button', { name: 'Sets', exact: true }).click();
      await root.locator('button[data-place="cafe"]').click();
    }
    await native.locator('#stage[data-place="cafe"]').waitFor();
    const style = element => {
      const css = getComputedStyle(element);
      return { background: css.backgroundColor, color: css.color, borderColor: css.borderColor, borderRadius: css.borderRadius, aspectRatio: css.aspectRatio };
    };
    for (const selector of ['#stage', '#tabs button[aria-pressed="true"]', 'button[data-place="cafe"] figure', '.arrange button[data-act="line"]']) {
      assert.deepEqual(await native.locator(selector).evaluate(style), await original.locator(selector).evaluate(style), `Original visual treatment: ${selector}`);
    }
    const bodyStyle = await original.locator('body').evaluate(style);
    const nativeStyle = await native.locator('.green-root').evaluate(style);
    assert.equal(nativeStyle.background, bodyStyle.background);
    assert.equal(nativeStyle.color, bodyStyle.color);
    for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
      await original.setViewportSize({ width, height });
      await host.setViewportSize({ width, height });
      for (const [label, page, root] of [['original', original, original.locator('body')], ['native', host, native]]) {
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${label} ${name} no overflow`);
        const stage = await root.locator('#stage').boundingBox();
        assert.ok(stage && stage.width > 200 && Math.abs(stage.width / stage.height - 16 / 9) < .02, `${label} ${name} 16:9 stage`);
        const setLoaded = await root.locator('#stage').evaluate(async element => {
          const css = getComputedStyle(element).getPropertyValue('--set');
          const url = css.match(/url\(["']?(.*?)["']?\)/)?.[1];
          const image = new Image(); image.src = url ?? ''; await image.decode(); return image.naturalWidth > 0;
        });
        assert.ok(setLoaded, `${label} ${name} set image rendered`);
        await root.screenshot({ path: `${artifacts}/green-screen-ui-${name}-${label}.png` });
      }
    }
    console.log('PASS Green Screen UI parity: original set and wardrobe assets, selected states, palette, stage ratio, paired desktop/mobile screenshots');
  } finally {
    await originalContext?.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

async function handGame({ host, guest, privateFrames, session }, slug) {
  const puppets = slug === 'marionettes';
  const root = `[data-game="${slug}"]`;
  const workers = [];
  host.on('worker', worker => workers.push(worker));
  await host.evaluate(() => {
    const Original = window.AudioContext;
    window.__handAudio = [];
    window.AudioContext = class extends Original {
      constructor(...args) { super(...args); window.__handAudio.push(this); }
    };
  });
  for (const page of [host, guest]) await page.getByRole('button', { name: 'Join stage', exact: true }).click();
  for (const page of [host, guest]) {
    await page.getByText('2 players on stage', { exact: true }).waitFor();
    await page.locator(`${root} canvas[data-hands="2"]`).waitFor();
  }
  const initial = structuredClone(privateFrames.at(-1));
  const ids = Object.keys(initial.players);
  assert.equal(ids.length, 2);
  const canvas = host.locator(`${root} canvas`);
  const box = await canvas.boundingBox();
  assert.ok(box);
  const point = await canvas.evaluate(element => JSON.parse(element.dataset.points)[0][0]);
  const xFraction = point[0] / 1000;
  const yFraction = point[1] / (puppets ? 1200 : 1000);
  await host.mouse.move(box.x + box.width * xFraction, box.y + box.height * yFraction);
  await host.mouse.down();
  await host.mouse.move(box.x + box.width * (xFraction + .04), box.y + box.height * (yFraction + .04), { steps: 8 });
  await host.mouse.up();
  await guest.waitForFunction(selector => Number(document.querySelector(selector)?.dataset.revision) > 2, root);
  const moved = structuredClone(privateFrames.at(-1));
  assert.notDeepEqual(moved.players[ids[0]].hands, initial.players[ids[0]].hands);
  assert.deepEqual(moved.players[ids[1]].hands, initial.players[ids[1]].hands, 'Guest hand was not changed by host drag');
  await host.getByRole('button', { name: 'Two hands', exact: true }).click();
  await guest.locator(`${root} canvas[data-hands="3"]`).waitFor();
  await guest.getByRole('button', { name: 'Two hands', exact: true }).click();
  await host.locator(`${root} canvas[data-hands="4"]`).waitFor();
  if (puppets) {
    const revision = Number(await guest.locator(root).getAttribute('data-revision'));
    await host.getByLabel('Puppet costume').selectOption('3');
    await guest.waitForFunction(({ selector, revision }) => Number(document.querySelector(selector)?.dataset.revision) > revision, { selector: root, revision });
    assert.equal(privateFrames.at(-1).players[ids[0]].costume, 3);
    assert.equal(privateFrames.at(-1).players[ids[1]].costume, 0);
  } else {
    await host.getByRole('button', { name: 'Sound on', exact: true }).click();
    await host.getByRole('button', { name: 'Sound off', exact: true }).waitFor();
    assert.equal(await host.evaluate(() => window.__handAudio[0]?.state), 'running');
    await host.getByLabel('String voice').selectOption('reed');
    await guest.waitForFunction(selector => document.querySelector(selector)?.value === 'reed', 'select[aria-label="String voice"]');
    const revision = Number(await guest.locator(root).getAttribute('data-revision'));
    await guest.getByRole('button', { name: 'Pluck 3', exact: true }).click();
    for (const page of [host, guest]) await page.waitForFunction(({ selector, revision }) => Number(document.querySelector(selector)?.dataset.revision) > revision, { selector: root, revision });
    assert.equal(privateFrames.at(-1).pluck.finger, 2);
    assert.equal(privateFrames.at(-1).pluck.seq, 1);
  }
  for (const [name, page] of [['desktop', host], ['mobile', guest]]) {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    const design = await page.locator(root).evaluate(async element => {
      await document.fonts.load('16px HandGameDM');
      const canvas = element.querySelector('canvas');
      const title = element.querySelector('.hand-title');
      return { background: getComputedStyle(element).backgroundColor, title: getComputedStyle(title).color,
        square: canvas.width === canvas.height, font: document.fonts.check('16px HandGameDM'),
        layout: !!element.querySelector('.hand-layout'),
        versioned: performance.getEntriesByType('resource').some(resource => resource.name.includes(`/games/${element.dataset.game}/client.js?v=`)) };
    });
    assert.equal(design.background, puppets ? 'rgb(255, 231, 64)' : 'rgb(25, 12, 64)');
    if (!puppets) { assert.equal(design.title, 'rgb(228, 255, 67)'); assert.equal(design.square, true); }
    assert.equal(design.font, true);
    assert.equal(design.layout, true);
    assert.equal(design.versioned, true, 'Built plugin imports must carry the manifest version hash');
    assert.ok(await page.locator(`${root} canvas`).evaluate(element => {
      const pixels = element.getContext('2d').getImageData(0, 0, element.width, element.height).data;
      let colored = 0;
      for (let offset = 0; offset < pixels.length; offset += 4) if (pixels[offset] > 80 || pixels[offset + 1] > 100) colored++;
      return colored > 300;
    }));
    await page.screenshot({ path: `${artifacts}/${slug}-${name}.png`, fullPage: true });
  }
  const assetFailures = [];
  host.on('response', response => {
    if (response.url().includes('/tracking/') && response.status() >= 400) assetFailures.push(response.url());
  });
  await host.locator('[data-media-connected="true"]').waitFor();
  await host.getByRole('button', { name: 'Turn camera on', exact: true }).click();
  await host.waitForFunction(() => [...document.querySelectorAll('video')].some(video => video.videoWidth > 0));
  await host.getByRole('button', { name: 'Track hands', exact: true }).click();
  await host.getByText('No hands detected', { exact: true }).waitFor({ timeout: 60000 });
  assert.ok(workers.length > 0, 'Real local hand worker loaded');
  assert.deepEqual(assetFailures, []);
  const firstWorkerClosed = new Promise(resolve => workers.at(-1).once('close', resolve));
  await host.getByRole('button', { name: 'Manual controls', exact: true }).click();
  await firstWorkerClosed;
  await guest.locator(`${root} canvas[data-hands="4"]`).waitFor();
  workers.length = 0;
  await host.getByRole('button', { name: 'Track hands', exact: true }).click();
  await host.getByText('No hands detected', { exact: true }).waitFor({ timeout: 60000 });
  const closingWorkers = workers.map(worker => new Promise(resolve => worker.once('close', resolve)));
  const before = await sessionInfo(host, session);
  await host.getByLabel('Switch game').selectOption('org.little-games.dunno');
  await waitForGame(host, 'org.little-games.dunno');
  await waitForGame(guest, 'org.little-games.dunno');
  await Promise.all(closingWorkers);
  assert.equal(await host.locator(root).count(), 0);
  assert.equal(await guest.locator(root).count(), 0);
  if (!puppets) await host.waitForFunction(() => window.__handAudio.every(context => context.state === 'closed'));
  assert.equal((await sessionInfo(host, session)).mediaRoomId, before.mediaRoomId);
  assert.equal(await host.getByRole('button', { name: 'Turn camera off', exact: true }).count(), 1, 'Game disposal leaves session camera enabled');
  await host.getByRole('button', { name: 'Turn camera off', exact: true }).click();
  console.log(`PASS ${slug}: shared drag, actor ownership, two hands, ${puppets ? 'costumes' : 'synthesis and plucks'}, pixels, worker startup and switch disposal`);
}

async function takeSeats(host, guest, scoresLabel) {
  await host.getByRole('button', { name: 'Take a seat', exact: true }).click();
  await guest.getByRole('button', { name: 'Take a seat', exact: true }).click();
  await host.getByLabel(scoresLabel).getByRole('listitem').nth(1).waitFor();
  await guest.getByLabel(scoresLabel).getByRole('listitem').nth(1).waitFor();
}

async function dunno({ host, guest, privateFrames }) {
  await takeSeats(host, guest, 'Quiz scores');
  const scores = { host: 0, guest: 0 };
  for (let round = 1; round <= 5; round++) {
    await host.getByRole('button', { name: round === 1 ? 'Start quiz' : 'Next question', exact: true }).click();
    await host.getByText(`Question ${round} / 5`, { exact: true }).waitFor();
    await guest.getByText(`Question ${round} / 5`, { exact: true }).waitFor();
    const prompt = await host.locator('[data-game="dunno"] #prompt').innerText();
    assert.equal(await guest.locator('[data-game="dunno"] #prompt').innerText(), prompt);
    const options = await host.locator('[data-choice]').allTextContents();
    assert.deepEqual(await guest.locator('[data-choice]').allTextContents(), options);
    await host.locator('[data-choice="0"]').click();
    await host.getByText('Answer locked', { exact: true }).waitFor();
    assert.equal(await host.locator('[data-choice="0"]').isDisabled(), true);
    await guest.locator('[data-choice="1"]').click();
    await host.locator('[data-game="dunno"]').getByRole('status').filter({ hasText: /^Answer:/ }).waitFor();
    await guest.locator('[data-game="dunno"]').getByRole('status').filter({ hasText: /^Answer:/ }).waitFor();
    const reveal = await host.locator('[data-game="dunno"]').getByRole('status').filter({ hasText: /^Answer:/ }).innerText();
    if (reveal === `Answer: ${options[0]}`) scores.host++;
    if (reveal === `Answer: ${options[1]}`) scores.guest++;
    assert.ok((await host.getByLabel('Quiz scores').innerText()).includes(`You | ${scores.host} points`));
    assert.ok((await guest.getByLabel('Quiz scores').innerText()).includes(`You | ${scores.guest} points`));
  }
  await host.getByText(/^Quiz complete/).waitFor();
  for (const state of privateFrames.filter(state => state?.phase === 'playing' && 'round' in state)) {
    assert.equal('correct' in state, false);
    assert.equal('picks' in state, false);
  }
  console.log('PASS Dunno: two players, five rounds, locked answers, server scores, no answer leaks');
}

async function charades({ host, guest, privateFrames }) {
  await takeSeats(host, guest, 'Charades scores');
  await host.getByText('Custom prompts', { exact: true }).click();
  await host.getByLabel('Custom prompts', { exact: true }).fill('Fold a fitted sheet');
  await host.getByRole('button', { name: 'Save prompts', exact: true }).click();
  await host.getByText('Prompt deck saved', { exact: true }).waitFor();
  privateFrames.length = 0;
  await host.getByRole('button', { name: 'Draw prompt', exact: true }).click();
  await host.locator('[data-prompt]').filter({ hasText: 'Fold a fitted sheet' }).waitFor();
  await guest.getByLabel('Your guess').waitFor();
  assert.equal(await guest.locator('[data-prompt]').innerText(), 'Guess the performance');
  assert.ok(privateFrames.some(state => state?.phase === 'playing'));
  for (const state of privateFrames.filter(state => state?.phase === 'playing')) {
    assert.equal('prompt' in state, false, 'private prompt must not reach the guessing browser');
    assert.equal('deck' in state, false);
  }
  await guest.getByLabel('Your guess').fill('Fold a fitted sheet');
  await guest.getByRole('button', { name: 'Guess', exact: true }).click();
  await host.locator('[data-game="charades"] #notice').filter({ hasText: 'Got it' }).waitFor();
  await guest.locator('[data-game="charades"] #notice').filter({ hasText: 'Got it' }).waitFor();
  assert.ok((await host.getByLabel('Charades scores').innerText()).includes('You | 1 points'));
  assert.ok((await guest.getByLabel('Charades scores').innerText()).includes('You | 1 points'));
  await host.getByRole('button', { name: 'Draw prompt', exact: true }).click();
  await guest.locator('[data-prompt]').filter({ hasText: 'Fold a fitted sheet' }).waitFor();
  await host.getByLabel('Your guess').fill('Close enough');
  await host.getByRole('button', { name: 'Guess', exact: true }).click();
  await guest.getByRole('button', { name: 'Award point', exact: true }).click();
  await host.locator('[data-game="charades"] #notice').filter({ hasText: 'Got it' }).waitFor();
  assert.ok((await host.getByLabel('Charades scores').innerText()).includes('You | 2 points'));
  await host.getByRole('button', { name: 'Draw prompt', exact: true }).click();
  await host.getByRole('button', { name: 'Pass', exact: true }).click();
  await guest.getByText('Passed', { exact: true }).waitFor();
  for (const [name, page] of [['desktop', host], ['mobile', guest]]) {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} overflow`);
    assert.ok(await page.locator('[data-game="charades"] figure').first().evaluate(element => getComputedStyle(element).backgroundImage.includes('charades.svg')));
    await page.screenshot({ path: `${artifacts}/charades-${name}.png`, fullPage: true });
  }
  console.log('PASS Charades: private wire snapshots, guessing, awards, rotation, pass, mobile');
}

async function charadesTimeout({ host, guest }) {
  await takeSeats(host, guest, 'Charades scores');
  await host.getByRole('button', { name: 'Draw prompt', exact: true }).click();
  await guest.getByText('Time is up', { exact: true }).waitFor({ timeout: 65000 });
  await host.getByText('Time is up', { exact: true }).waitFor();
  assert.ok((await host.getByLabel('Charades scores').innerText()).includes('You | 0 points'));
  console.log('PASS Charades timeout: real server clock reveals unanswered round without scoring');
}

async function improv({ host, guest }) {
  await host.getByRole('button', { name: 'Join cast', exact: true }).click();
  await guest.getByRole('button', { name: 'Join cast', exact: true }).click();
  await host.getByText('Scene 0 | Turn 0 | 2 in cast', { exact: true }).waitFor();
  assert.equal(await host.getByLabel('Exercise', { exact: true }).locator('option').count(), 48);
  await host.getByLabel('Exercise', { exact: true }).selectOption({ label: 'Questions Only' });
  await host.getByRole('button', { name: 'Start exercise', exact: true }).click();
  await guest.locator('[data-exercise]').filter({ hasText: 'Questions Only' }).waitFor();
  await host.getByText('Scene 1 | Turn 0 | 2 in cast', { exact: true }).waitFor();
  await host.getByLabel('Your line', { exact: true }).fill('Where did the suitcase go?');
  await host.getByRole('button', { name: 'Send offer', exact: true }).click();
  await guest.getByLabel('Scene offers').getByText(/Where did the suitcase go/).waitFor();
  await guest.getByLabel('Your line', { exact: true }).fill('Did you check the moon?');
  await guest.getByRole('button', { name: 'Send offer', exact: true }).click();
  await host.getByLabel('Scene offers').getByText(/Did you check the moon/).waitFor();
  await guest.getByText('Write an exercise', { exact: true }).click();
  await guest.getByLabel('Exercise name', { exact: true }).fill('A Shared Cup');
  await guest.getByLabel('Group rule', { exact: true }).fill('Pass the invisible cup.');
  await guest.getByLabel('Solo rule', { exact: true }).fill('Hold the invisible cup.');
  await guest.getByRole('button', { name: 'Share exercise', exact: true }).click();
  await host.locator('[data-exercise]').filter({ hasText: 'A Shared Cup' }).waitFor();
  await guest.getByText('Scene 2 | Turn 0 | 2 in cast', { exact: true }).waitFor();
  assert.equal(await host.getByLabel('Scene offers').getByRole('listitem').count(), 0);
  await host.getByRole('button', { name: 'Next turn', exact: true }).click();
  await guest.getByLabel('Scene offers').getByText(/silent turn/).waitFor();
  for (const [name, page] of [['desktop', host], ['mobile', guest]]) {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} improv overflow`);
    await page.screenshot({ path: `${artifacts}/improv-${name}.png`, fullPage: true });
  }
  console.log('PASS Improv: 48 exercises, shared selection, bidirectional offers, custom cards, scene reset, mobile');
}

async function media({ host, guest, session }) {
  const before = await sessionInfo(host, session);
  for (const page of [host, guest]) {
    await page.locator('[data-media-connected="true"]').waitFor();
    await page.getByRole('button', { name: 'Turn camera on', exact: true }).click();
    await page.getByRole('button', { name: 'Unmute microphone', exact: true }).click();
    await page.getByRole('button', { name: 'Mute microphone', exact: true }).waitFor();
  }
  for (const page of [host, guest]) {
    await page.waitForFunction(() => [...document.querySelectorAll('video')].filter(video => video.videoWidth > 0).length === 2);
  }
  const tracksBefore = await host.locator('video').evaluateAll(videos => videos.flatMap(video => [...video.srcObject.getVideoTracks()].map(track => track.id)).sort());
  for (const name of ['charades', 'improv', 'dunno']) {
    await host.getByLabel('Switch game').selectOption(`org.little-games.${name}`);
    await waitForGame(host, `org.little-games.${name}`);
    await waitForGame(guest, `org.little-games.${name}`);
    for (const page of [host, guest]) assert.equal(await page.locator('[data-game]').count(), 1, 'Previous plugin disposed');
    const tracksAfter = await host.locator('video').evaluateAll(videos => videos.flatMap(video => [...video.srcObject.getVideoTracks()].map(track => track.id)).sort());
    assert.deepEqual(tracksAfter, tracksBefore, 'Camera tracks survive game switch');
  }
  const after = await sessionInfo(host, session);
  assert.equal(after.mediaRoomId, before.mediaRoomId);
  assert.notEqual(after.gameInstanceId, before.gameInstanceId);
  for (const page of [host, guest]) {
    await page.getByRole('button', { name: 'Turn camera off', exact: true }).click();
    await page.getByRole('button', { name: 'Mute microphone', exact: true }).click();
  }
  await host.waitForFunction(() => document.querySelectorAll('video').length === 0);
  await guest.waitForFunction(() => document.querySelectorAll('video').length === 0);
  console.log('PASS media: two cameras render, microphones publish, tracks persist through switches, devices turn off');
}

async function swordsWizards({ host, guest, privateFrames }) {
  const root = '[data-game="swords-and-wizards"]';
  // Muster: each player picks a class and takes a seat.
  await host.locator(root).getByRole('button', { name: /Swordfighter/ }).first().click();
  await host.locator(root).getByRole('button', { name: /Take a seat/ }).click();
  await guest.locator(root).getByRole('button', { name: /Wizard/ }).first().click();
  await guest.locator(root).getByRole('button', { name: /Take a seat/ }).click();
  await host.getByText('2 / 4 heroes', { exact: true }).waitFor();
  await guest.getByText('2 / 4 heroes', { exact: true }).waitFor();
  // Guests cannot open the delve; the host can.
  assert.equal(await guest.locator(root).getByRole('button', { name: 'Begin the delve', exact: true }).count(), 0);
  await host.locator(root).getByRole('button', { name: 'Begin the delve', exact: true }).click();
  for (const page of [host, guest]) await page.getByText('Round 1', { exact: true }).waitFor();
  // Authoritative state: four monsters spawned, both heroes seated.
  const delve = privateFrames.filter(state => state?.phase === 'delve').at(-1);
  assert.ok(delve, 'Delve snapshot reaches the wire');
  assert.equal(Object.keys(delve.monsters).length, 4);
  assert.equal(Object.keys(delve.heroes).length, 2);
  assert.equal(delve.round, 1);
  assert.ok(delve.grid.walls.length > 0, 'Dungeon walls travel with the snapshot');

  // Guest (wizard) moves through the DOM action bar; the server validates it.
  const moveButton = guest.locator(`${root} [data-move-to]`).first();
  await moveButton.waitFor();
  const moveTarget = (await moveButton.getAttribute('data-move-to')).split(',').map(Number);
  const guestId = Object.keys(delve.heroes).find(id => delve.heroes[id].cls === 'wizards');
  assert.notDeepEqual([delve.heroes[guestId].pos.x, delve.heroes[guestId].pos.y], moveTarget);
  await moveButton.click();
  await guest.waitForTimeout(600);
  const latest = () => privateFrames.filter(state => state?.phase === 'delve').at(-1);
  assert.equal(latest().heroes[guestId].moved, true, 'Guest move is accepted by the authoritative runtime');
  assert.deepEqual([latest().heroes[guestId].pos.x, latest().heroes[guestId].pos.y], moveTarget);

  // The wizard attacks a monster in spell range when one is reachable; then
  // the host completes its turn. Heroes with no target Hold (defend), so the
  // round always completes and the monsters act.
  const guestAttack = guest.locator(`${root} [data-attack-target]`).first();
  if (await guestAttack.count()) await guestAttack.click();
  else await guest.locator(`${root} [data-wait-action]`).click();
  const hostMove = host.locator(`${root} [data-move-to]`).first();
  if (await hostMove.count()) await hostMove.click();
  await host.waitForTimeout(400);
  const hostAttack = host.locator(`${root} [data-attack-target]`).first();
  if (await hostAttack.count()) await hostAttack.click();
  else await host.locator(`${root} [data-wait-action]`).click();
  await host.waitForTimeout(900);
  const after = latest();
  assert.ok(after.round > 1, 'Once every hero moved and acted the round advances and the monsters act');
  assert.ok(after.log.some(entry => /^Round 2 begins/.test(entry.text)), 'Battle log announces the new round');
  // The WebGL canvas renders non-trivial pixels on both viewports.
  for (const page of [host, guest]) {
    assert.ok(await page.locator(root).locator('canvas').evaluate(canvas => {
      const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
      if (!gl) return false;
      const pixels = new Uint8Array(4 * 16);
      for (let index = 0; index < 16; index++) {
        gl.readPixels(Math.floor(gl.drawingBufferWidth * (index + 1) / 18), Math.floor(gl.drawingBufferHeight / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels.subarray(index * 4, index * 4 + 4));
      }
      const colors = new Set();
      for (let offset = 0; offset < pixels.length; offset += 4) colors.add(`${pixels[offset]},${pixels[offset + 1]},${pixels[offset + 2]}`);
      return colors.size > 2;
    }), 'Dungeon scene renders varied pixels');
  }
  console.log('PASS Swords & Wizards: muster, class picks, host-gated delve, authoritative combat rounds and 3D rendering');
}

/** Pixel variation across a canvas2d game surface, sampled on a middle band. */
async function paintedPixels(page, root) {
  return page.locator(root).locator('canvas').evaluate(canvas => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const colors = new Set();
    for (let offset = 0; offset < pixels.length; offset += 400) colors.add(`${pixels[offset]},${pixels[offset + 1]},${pixels[offset + 2]}`);
    return colors.size;
  });
}

async function fitsAndShoots(pages, root, slug, webgl = false) {
  for (const [size, page] of pages) {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${slug} ${size} fits viewport`);
    const variation = webgl
      ? await page.locator(root).locator('canvas').evaluate(canvas => {
        const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
        if (!gl) return 0;
        const pixels = new Uint8Array(4 * 16);
        for (let index = 0; index < 16; index++) {
          gl.readPixels(Math.floor(gl.drawingBufferWidth * (index + 1) / 18), Math.floor(gl.drawingBufferHeight / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels.subarray(index * 4, index * 4 + 4));
        }
        const colors = new Set();
        for (let offset = 0; offset < pixels.length; offset += 4) colors.add(`${pixels[offset]},${pixels[offset + 1]},${pixels[offset + 2]}`);
        return colors.size;
      })
      : await paintedPixels(page, root);
    assert.ok(variation > 2, `${slug} ${size} renders game artwork`);
    await page.screenshot({ path: `${artifacts}/${slug}-${size}.png`, fullPage: true });
  }
}

async function gravityPong({ host, guest, privateFrames }) {
  const root = '[data-game="gravity-pong"]';
  for (const page of [host, guest]) {
    await page.locator(root).getByRole('button', { name: 'Take a wall', exact: true }).click();
  }
  for (const page of [host, guest]) await page.locator(`${root}[data-seats="2"]`).waitFor();
  // The rally is host-gated: the guest is never shown the control.
  assert.equal(await guest.locator(root).getByRole('button', { name: 'Start rally', exact: true }).count(), 0);
  await host.locator(root).getByRole('button', { name: 'Start rally', exact: true }).click();
  for (const page of [host, guest]) await page.locator(`${root}[data-phase="rally"]`).waitFor();

  const seated = privateFrames.filter(state => state?.phase === 'rally').at(-1);
  assert.ok(seated, 'Rally snapshot reaches the guest');
  assert.equal(seated.seats.length, 2);
  assert.equal(seated.me, 1, 'The guest is told its own seat and no one else');
  assert.deepEqual(seated.seats.map(seat => seat.side), ['left', 'right']);
  assert.ok(seated.ball, 'The server serves the ball');
  assert.equal(seated.wells.length, 2);
  assert.ok(!('random' in seated) && !('specs' in seated), 'The private checkpoint stays off the wire');

  // The guest steers its own paddle; only the runtime may move it.
  const canvas = guest.locator(root).locator('canvas');
  await canvas.focus();
  for (let press = 0; press < 4; press++) {
    await canvas.press('ArrowDown');
    await guest.waitForTimeout(120);
  }
  await guest.waitForFunction(selector => Number(document.querySelector(selector)?.dataset.tick) >= 20, root);
  const moved = privateFrames.filter(state => state?.phase === 'rally' || state?.phase === 'finished').at(-1);
  assert.ok(moved.seats[1].pos > 0.5, 'Guest paddle input is accepted by the authoritative runtime');
  assert.equal(moved.seats[0].pos, 0.5, 'One paddle does not drag the other');
  assert.ok(moved.tick >= 20, 'The session clock drives the simulation');

  await fitsAndShoots([['desktop', host], ['mobile', guest]], root, 'gravity-pong');
  console.log('PASS Gravity Pong: two walls defended, host-gated rally, server-simulated ball and per-seat paddle authority');
}

async function quantumMaze({ host, guest, privateFrames }) {
  const root = '[data-game="quantum-maze"]';
  for (const page of [host, guest]) {
    await page.locator(root).getByRole('button', { name: 'Enter a chamber', exact: true }).click();
  }
  for (const page of [host, guest]) await page.locator(`${root}[data-seats="2"]`).waitFor();
  assert.equal(await guest.locator(root).getByRole('button', { name: /Open the maze|Open a new maze/ }).count(), 0);
  await host.locator(root).getByRole('button', { name: 'Open the maze', exact: true }).click();
  for (const page of [host, guest]) await page.locator(`${root}[data-phase="running"]`).waitFor();

  const latest = () => privateFrames.filter(state => state?.phase === 'running').at(-1);
  await guest.waitForFunction(selector => document.querySelector(selector)?.dataset.chamber === '1', root);
  const opened = latest();
  assert.ok(opened, 'Running snapshot reaches the guest');
  assert.equal(opened.chamber, 1, 'The second runner is placed in chamber B');
  assert.equal(opened.wiring, 'cross', 'Two staffed chambers are entangled');
  assert.equal(opened.mine.gates, null, 'A runner is never told their own openings');
  assert.equal(opened.partner.gates.length, 3, 'A runner can read the other chamber openings');
  assert.ok(opened.partner.gates.every(row => Number.isInteger(row)), 'Partner openings are concrete rows to read aloud');

  // Walk to the first switch, which lives in the band before any barrier.
  const aim = opened.mine.switches[0];
  const press = async (name) => {
    await guest.locator(root).getByRole('button', { name, exact: true }).click();
    await guest.waitForTimeout(260);
  };
  for (let guard = 0; guard < 10 && latest().mine.runner.y !== aim.y; guard++) {
    await press(latest().mine.runner.y > aim.y ? 'Step north' : 'Step south');
  }
  for (let guard = 0; guard < 10 && latest().mine.runner.x !== aim.x; guard++) {
    await press(latest().mine.runner.x > aim.x ? 'Step west' : 'Step east');
  }
  const latched = latest();
  assert.deepEqual({ x: latched.mine.runner.x, y: latched.mine.runner.y }, { x: aim.x, y: aim.y }, 'The runner reaches its switch');
  assert.equal(latched.mine.pressed[0], true, 'Standing on the switch latches it');
  assert.equal(latched.chambers[0].open[0], true, 'Chamber B unsealed the first barrier in chamber A');
  assert.equal(latched.chambers[1].open[0], false, 'Chamber B stays sealed until chamber A reciprocates');
  await host.locator(root).getByText('latched switch 1', { exact: false }).waitFor();

  // A metered pulse develops this runner's own openings, and only theirs.
  await guest.locator(root).getByRole('button', { name: 'Pulse my openings (3)', exact: true }).click();
  await guest.waitForTimeout(500);
  const lit = latest();
  assert.ok(Array.isArray(lit.mine.gates), 'A pulse develops the runner own openings');
  assert.equal(lit.chambers[1].pulses, 2, 'Pulses are metered per chamber');
  assert.equal(lit.chambers[0].pulses, 3, 'One chamber pulse does not spend the other');

  await fitsAndShoots([['desktop', host], ['mobile', guest]], root, 'quantum-maze');
  console.log('PASS Quantum Maze: entangled chambers, cross-wired switches, hidden own openings and metered pulses');
}

async function tinyPlanet({ host, guest, privateFrames }) {
  const root = '[data-game="tiny-planet"]';
  for (const page of [host, guest]) {
    await page.locator(root).getByRole('button', { name: 'Land on the planet', exact: true }).click();
  }
  for (const page of [host, guest]) await page.locator(`${root}[data-walkers="2"]`).waitFor();
  assert.equal(await guest.locator(root).getByRole('button', { name: 'Reseed the terrain', exact: true }).count(), 0);

  const latest = () => privateFrames.filter(state => state?.phase === 'live').at(-1);
  await guest.waitForFunction(selector => document.querySelector(selector)?.dataset.me === '1', root);
  const landed = latest();
  assert.equal(landed.me, 1, 'The guest is told its own walker and no other');
  assert.equal(landed.walkers.length, 2);
  assert.equal(landed.satchel.length, 3, 'A private satchel of seed packets is dealt');
  assert.ok(!('satchels' in landed), 'Other players satchels stay off the wire');
  assert.equal(landed.continents.length, 5, 'Seeded terrain travels with the snapshot');

  // Planting consumes a named packet and places a prop where the walker stands.
  const packet = landed.satchel[0];
  await guest.locator(root).getByRole('button', { name: `Plant ${landed.kinds[packet]}`, exact: true }).click();
  await guest.waitForFunction(selector => Number(document.querySelector(selector)?.dataset.props) === 1, root);
  const planted = latest();
  assert.equal(planted.props.length, 1);
  assert.equal(planted.props[0].kind, packet, 'The prop is the packet that was held');
  assert.equal(planted.props[0].hue, planted.walkers[1].hue, 'The prop carries its planter colour');
  assert.equal(planted.satchel.length, 3, 'The spent slot refills');
  await host.locator(root).getByText(`A ${landed.kinds[packet]} took root.`, { exact: true }).waitFor();

  // Walking is a server-clamped stride.
  const before = planted.walkers[1].lon;
  const globe = guest.locator(root).locator('canvas');
  await globe.focus();
  await globe.press('ArrowRight');
  await guest.waitForTimeout(400);
  assert.notEqual(latest().walkers[1].lon, before, 'Guest strides are accepted by the authoritative runtime');

  await fitsAndShoots([['desktop', host], ['mobile', guest]], root, 'tiny-planet', true);

  // Only the host may reseed, and it clears the shared ledger.
  await host.locator(root).getByRole('button', { name: 'Reseed the terrain', exact: true }).click();
  await guest.waitForFunction(selector => Number(document.querySelector(selector)?.dataset.props) === 0, root);
  const reseeded = latest();
  assert.equal(reseeded.round, 1);
  assert.equal(reseeded.props.length, 0, 'A host reseed clears the prop ledger for everyone');
  assert.equal(reseeded.walkers.length, 2, 'Walkers keep their place through a reseed');
  console.log('PASS Tiny Planet: shared world, private seed satchels, server-clamped strides and host-only reseed');
}

async function movement({ host, guest, privateFrames }) {
  const canvas = host.locator('[data-testid="game-mount"] canvas');
  await canvas.click();
  await host.keyboard.press('ArrowRight');
  await guest.getByText('Status: rev 1', { exact: true }).waitFor();
  await guest.locator('[data-testid="game-mount"] canvas').click();
  await guest.keyboard.press('ArrowDown');
  await host.getByText('Status: rev 2', { exact: true }).waitFor();
  await guest.getByText('Status: rev 2', { exact: true }).waitFor();
  const state = privateFrames.at(-1);
  assert.equal(Object.keys(state.players).length, 2);
  assert.deepEqual(Object.values(state.players).sort((left, right) => left.x - right.x), [{ x: 0, y: 1 }, { x: 1, y: 0 }]);
  for (const page of [host, guest]) {
    assert.ok(await page.locator('canvas').evaluate(canvas => {
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let colored = 0;
      for (let offset = 0; offset < pixels.length; offset += 4) if (pixels[offset + 1] > 100) colored++;
      return colored > 100;
    }));
  }
  console.log('PASS Movement: two players move independently and both canvases render authoritative state');
}

async function graphogram({ host, guest, privateFrames }) {
  for (const page of [host, guest]) await page.getByRole('button', { name: 'Enter graph', exact: true }).click();
  await host.getByText('2 voices | 0 links | revision 2', { exact: true }).waitFor();
  await guest.getByText('2 voices | 0 links | revision 2', { exact: true }).waitFor();
  const actorIds = Object.keys(privateFrames.at(-1).players);
  for (const id of actorIds) {
    await host.getByLabel('Target voice').selectOption(id);
    await host.getByRole('button', { name: 'Link voice', exact: true }).click();
  }
  await guest.getByText('2 voices | 1 links | revision 3', { exact: true }).waitFor();
  await guest.getByRole('button', { name: 'Move right', exact: true }).click();
  await host.getByText('2 voices | 1 links | revision 4', { exact: true }).waitFor();
  await guest.getByText('2 voices | 1 links | revision 4', { exact: true }).waitFor();
  assert.equal(privateFrames.at(-1).links.length, 1);
  assert.equal(Object.values(privateFrames.at(-1).players).reduce((sum, player) => sum + player.dx, 0), 1);
  console.log('PASS Graphogram trial: two participants, shared link and movement (not private audio routing)');
}

async function mafia({ host, guest, privateFrames }) {
  for (const page of [host, guest]) await page.getByRole('button', { name: 'Take a seat', exact: true }).click();
  await host.getByText('2 players seated', { exact: true }).waitFor();
  assert.equal(await guest.getByRole('button', { name: 'Deal roles', exact: true }).count(), 0);
  await host.getByRole('button', { name: 'Deal roles', exact: true }).click();
  await host.locator('[data-role]').filter({ hasText: 'Your role:' }).waitFor();
  await guest.locator('[data-role]').filter({ hasText: 'Your role:' }).waitFor();
  assert.equal(await host.getByLabel('Mafia table').getByRole('listitem').count(), 5);
  const initial = privateFrames.at(-1);
  assert.equal(initial.publicTable.phase, 'night');
  assert.ok(initial.publicTable.people.every(person => person.role === ''));
  const own = initial.table;
  assert.ok(own && typeof own.role === 'string');
  for (const [index, person] of own.people.entries()) {
    if (index !== own.me && !(own.role === 'Mafia' && person.role === 'Mafia')) assert.equal(person.role, null);
  }
  assert.equal('choices' in initial.publicTable, false);
  assert.equal('checks' in own, false);
  for (let phase = 0; phase < 24; phase++) {
    if (await host.locator('[data-winner]').count()) break;
    const turn = await host.locator('[data-game="mafia"]').getAttribute('data-turn');
    for (const page of [host, guest]) {
      if (await page.locator('[data-winner]').count()) break;
      if (await page.locator('[data-game="mafia"]').getAttribute('data-turn') !== turn) break;
      const choice = page.locator('[data-mafia-choice]:enabled').first();
      if (await choice.count()) {
        await choice.click();
        await page.waitForFunction(previous => {
          const root = document.querySelector('[data-game="mafia"]');
          return root?.getAttribute('data-turn') !== previous || root?.textContent.includes('Choice locked');
        }, turn);
      }
    }
    await host.waitForFunction(previous => document.querySelector('[data-game="mafia"]')?.getAttribute('data-turn') !== previous, turn, { timeout: 45000 });
    await guest.waitForFunction(previous => document.querySelector('[data-game="mafia"]')?.getAttribute('data-turn') !== previous, turn, { timeout: 45000 });
  }
  await host.locator('[data-winner]').waitFor();
  await guest.locator('[data-winner]').waitFor();
  assert.equal(await host.locator('[data-winner]').innerText(), await guest.locator('[data-winner]').innerText());
  for (const frame of privateFrames.filter(frame => frame?.publicTable && !frame.publicTable.winner)) {
    assert.ok(frame.publicTable.people.filter(person => person.alive).every(person => !person.role));
    assert.equal('checks' in (frame.table ?? {}), false);
    assert.equal('votes' in (frame.table ?? {}), false);
  }
  for (const [name, page] of [['desktop', host], ['mobile', guest]]) {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/mafia-${name}.png`, fullPage: true });
  }
  await host.getByLabel('Table seats').selectOption('8');
  await host.getByRole('button', { name: 'Deal roles', exact: true }).click();
  await guest.getByLabel('Mafia table').getByRole('listitem').nth(7).waitFor();
  assert.equal(await guest.locator('[data-winner]').count(), 0);
  console.log('PASS Mafia: two private players, bot table, phase choices, completed game, role isolation, eight-seat replay, mobile');
}

async function coldRead({ host, guest }) {
  for (const page of [host, guest]) await page.getByRole('button', { name: 'Join cast', exact: true }).click();
  await host.getByText('2 players in cast', { exact: true }).waitFor();
  await host.getByRole('button', { name: 'Choose scene', exact: true }).click();
  assert.equal(await guest.getByRole('button', { name: 'Action', exact: true }).count(), 0);
  await host.getByLabel('Script', { exact: true }).waitFor();
  assert.equal(await host.getByLabel('Script', { exact: true }).locator('option').count(), 15);
  await host.getByLabel('Script', { exact: true }).selectOption('0');
  await guest.locator('[data-scene]').filter({ hasText: 'Romeo & Juliet' }).waitFor();
  await host.getByRole('button', { name: 'Recast', exact: true }).click();
  await guest.getByLabel('Reading cast').getByText('Juliet: You', { exact: true }).waitFor();
  await host.getByRole('button', { name: 'Action', exact: true }).click();
  await guest.locator('[data-line]').waitFor();
  const first = await guest.locator('[data-line]').innerText();
  assert.equal(await host.locator('[data-line]').innerText(), first);
  await guest.getByRole('button', { name: 'Next line', exact: true }).click();
  await host.waitForFunction(previous => document.querySelector('[data-line]')?.textContent !== previous, first);
  await host.getByRole('button', { name: 'Back', exact: true }).click();
  await guest.locator('[data-line]').filter({ hasText: first }).waitFor();
  for (let count = 0; count < 30 && !(await host.getByText('Take complete', { exact: true }).count()); count++) {
    await host.locator('[data-game="cold-read"][data-pending="false"]').waitFor();
    if (await host.getByText('Take complete', { exact: true }).count()) break;
    const previous = await host.locator('[data-game="cold-read"]').getAttribute('data-cue');
    await host.getByRole('button', { name: 'Next line', exact: true }).click();
    await host.waitForFunction(previous => {
      const root = document.querySelector('[data-game="cold-read"]');
      return root?.getAttribute('data-cue') !== previous && root?.getAttribute('data-pending') === 'false';
    }, previous);
  }
  await guest.getByText('Take complete', { exact: true }).waitFor();
  await host.getByRole('button', { name: 'Another take', exact: true }).click();
  await host.getByLabel('Script', { exact: true }).waitFor();
  for (const [name, page] of [['desktop', host], ['mobile', guest]]) {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/cold-read-${name}.png`, fullPage: true });
  }
  console.log('PASS Cold Read: 15 scripts, shared cast, actor cue, director retake, completed reading, replay and mobile');
}

async function openStage(host, guest, slug) {
  await host.getByRole('button', { name: 'Open cast', exact: true }).click();
  await guest.getByRole('button', { name: 'Join cast', exact: true }).click();
  await host.getByText('2 people in cast', { exact: true }).waitFor();
  await host.locator('[data-do="start"]').click();
  for (const page of [host, guest]) await page.waitForFunction(slug => document.querySelector(`[data-game="${slug}"]`)?.getAttribute('data-phase') !== 'lobby', slug);
}
async function stagePhase(page, slug, phase) {
  await page.locator(`[data-game="${slug}"][data-phase="${phase}"][data-pending="false"]`).waitFor();
}
async function sherlock({ host, guest, privateFrames }) {
  const slug = 'sherlock-hmmms';
  await openStage(host, guest, slug);
  await stagePhase(guest, slug, 'alibi');
  const alibi = privateFrames.at(-1).frame;
  assert.ok(alibi.show.mine);
  assert.equal('killer' in alibi.show, false);
  assert.equal('cards' in alibi.show, false);
  for (const page of [host, guest]) await page.locator('[data-do="submit"]').first().click();
  await stagePhase(host, slug, 'accuse'); await stagePhase(guest, slug, 'accuse');
  assert.equal('votes' in privateFrames.at(-1).frame.show, false);
  assert.equal('killer' in privateFrames.at(-1).frame.show, false);
  for (const page of [host, guest]) await page.locator('[data-do="submit"]:enabled').first().click();
  await stagePhase(host, slug, 'verdict'); await stagePhase(guest, slug, 'verdict');
  assert.equal(typeof privateFrames.at(-1).frame.show.killer, 'string');
  await host.locator('[data-do="cut"]').click();
  await stagePhase(guest, slug, 'alibi');
  console.log('PASS Sherlock: native alibis, private culprit cards, sealed ballots, verdict and redeal');
}
async function shoulder({ host, guest, privateFrames }) {
  const slug = 'over-your-shoulder';
  await openStage(host, guest, slug);
  for (let round = 0; round < 3; round++) {
    await stagePhase(host, slug, 'pack'); await stagePhase(guest, slug, 'pack');
    for (const page of [host, guest]) await page.locator('[data-do="submit"]').first().click();
    await stagePhase(host, slug, 'huddle');
    await host.locator('[data-do="cut"]').click();
    await stagePhase(host, slug, 'trust'); await stagePhase(guest, slug, 'trust');
    assert.ok(privateFrames.at(-1).frame.show.mine.packed);
    for (const page of [host, guest]) await page.locator('[data-do="submit"]').first().click();
    await stagePhase(host, slug, 'unmask'); await stagePhase(guest, slug, 'unmask');
    assert.ok(privateFrames.at(-1).frame.show.receipts.length >= 2);
    await host.locator('[data-do="cut"]').click();
  }
  await stagePhase(host, slug, 'finale'); await stagePhase(guest, slug, 'finale');
  console.log('PASS Shoulder: three native gift/mime/trust rounds, private cards and score receipts');
}
async function chatbots({ host, guest, privateFrames }) {
  const slug = 'chatbots';
  await openStage(host, guest, slug);
  for (const phase of ['broadcast', 'interview', 'cinema', 'choir', 'coup', 'coronation']) {
    await stagePhase(host, slug, phase); await stagePhase(guest, slug, phase);
    if (phase === 'coup') {
      await host.locator('[data-do="submit"]').first().click();
      await host.locator(`[data-game="${slug}"][data-pending="false"]`).waitFor();
      await guest.waitForFunction(() => document.querySelector('[data-stage-board]')?.textContent.includes('Vote sealed'));
      assert.ok(privateFrames.at(-1).frame.show.answers.some(answer => answer.line === 'Vote sealed'));
      await guest.locator('[data-do="submit"]').last().click();
    } else {
      for (const [page, name] of [[host, 'Host'], [guest, 'Guest']]) {
        await page.getByLabel('Optional answer', { exact: true }).fill(`${name} ${phase} line`);
        await page.locator('[data-do="post"]').click();
      }
    }
    await host.locator(`[data-game="${slug}"][data-pending="false"]`).waitFor();
    await host.locator('[data-do="cut"]').click();
  }
  await host.getByRole('button', { name: 'Back to lobby', exact: true }).waitFor();
  await guest.getByText(/Transmission 1/).waitFor();
  assert.ok(privateFrames.at(-1).frame.show.finished);
  console.log('PASS Chatbots: six native performance acts, human offers, sealed vote and closing credits');
}

async function semantic({ host, guest }) {
  await host.getByLabel('Your line', { exact: true }).fill('We found the moon in the river.');
  await host.getByRole('button', { name: 'Send line', exact: true }).click();
  for (const page of [host, guest]) await page.locator('[data-cue]').filter({ hasText: 'live | wonder | tell | discovery' }).waitFor();
  assert.equal(await guest.getByRole('button', { name: 'Refine cue', exact: true }).count(), 0);
  await host.getByRole('button', { name: 'Hold', exact: true }).click();
  await guest.locator('[data-cue]').filter({ hasText: 'hold | wonder' }).waitFor();
  await guest.getByLabel('Your line', { exact: true }).fill('Calm and gentle.');
  await guest.getByRole('button', { name: 'Send line', exact: true }).click();
  await host.getByLabel('Shared lines').getByText(/Calm and gentle/).waitFor();
  assert.ok((await host.locator('[data-cue]').innerText()).includes('hold | wonder'));
  await host.getByRole('button', { name: 'Live', exact: true }).click();
  await guest.locator('[data-cue]').filter({ hasText: 'live | calm' }).waitFor();
  await guest.getByLabel('tone', { exact: true }).selectOption('joy');
  await guest.getByRole('button', { name: 'Refine cue', exact: true }).click();
  await host.locator('[data-cue]').filter({ hasText: 'live | joy' }).waitFor();
  await guest.locator('[data-cue]').filter({ hasText: 'live | joy' }).waitFor();
  for (const page of [host, guest]) {
    await page.getByRole('button', { name: 'Tones on', exact: true }).click();
    await page.getByRole('button', { name: 'Tones off', exact: true }).waitFor();
    assert.ok(await page.locator('[data-game="semantic"] canvas').evaluate(canvas => {
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      return pixels.some((value, index) => index % 4 === 3 && value > 0);
    }));
  }
  await host.getByRole('button', { name: 'Blackout', exact: true }).click();
  await guest.locator('[data-cue]').filter({ hasText: 'blackout' }).waitFor();
  assert.equal(await guest.locator('canvas').evaluate(canvas => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some(value => value !== 0)), false);
  await host.getByRole('button', { name: 'Clear lines', exact: true }).click();
  await guest.waitForFunction(() => document.querySelector('[aria-label="Shared lines"]')?.childElementCount === 0);
  for (const [name, page] of [['desktop', host], ['mobile', guest]]) {
    await page.getByRole('button', { name: 'Tones off', exact: true }).click();
    await page.getByRole('button', { name: 'Tones on', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${artifacts}/semantic-${name}.png`, fullPage: true });
  }
  console.log('PASS Semantic: shared cues, held queue, author refinement, canvas pixels, sound activation, blackout and clear');
}

async function pirate({ host, guest, privateFrames }) {
  const slug = 'pirate-choir';
  await openStage(host, guest, slug);
  for (const page of [host, guest]) {
    await page.getByRole('button', { name: 'Sound on', exact: true }).click();
    await page.getByRole('button', { name: 'Sound off', exact: true }).waitFor();
  }
  for (let phrase = 0; phrase < 4; phrase++) {
    await stagePhase(host, slug, 'conduct'); await stagePhase(guest, slug, 'conduct');
    const hostCalling = await host.locator('[data-do="submit"]:enabled').count() > 0;
    const caller = hostCalling ? host : guest;
    const listener = hostCalling ? guest : host;
    await caller.locator('[data-do="submit"]').first().click();
    await stagePhase(listener, slug, 'listen');
    await listener.locator('[data-do="repeat"]').click();
    await listener.locator('[data-do="submit"]').first().click();
    await stagePhase(host, slug, 'remix'); await stagePhase(guest, slug, 'remix');
    assert.ok(privateFrames.at(-1).frame.show.musicCue.length === 4);
    await host.locator('[data-do="cut"]').click();
  }
  await host.getByRole('button', { name: 'Back to lobby', exact: true }).waitFor();
  await stagePhase(guest, slug, 'encore');
  assert.ok(privateFrames.at(-1).frame.show.finished);
  for (const page of [host, guest]) {
    await page.getByRole('button', { name: 'Sound off', exact: true }).click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
  console.log('PASS Pirate Choir: two players, synth unlock/replay, four phrases, echoes, baton rotation and final scores');
}

async function borrowed({ host, guest, privateFrames }) {
  const slug = 'borrowed-voices';
  await openStage(host, guest, slug);
  for (const page of [host, guest]) {
    await page.locator('[data-media-connected="true"]').waitFor();
    await page.getByRole('button', { name: 'Unmute microphone', exact: true }).click();
    await page.getByRole('button', { name: 'Mute microphone', exact: true }).waitFor();
  }
  for (const page of [host, guest]) {
    await page.locator('audio').waitFor({ state: 'attached' });
    await page.getByRole('button', { name: 'Enable mix', exact: true }).click();
    await page.getByRole('button', { name: 'Disable mix', exact: true }).waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll('audio')].every(audio => audio.muted));
    await page.getByRole('button', { name: 'Test tone', exact: true }).click();
  }
  await host.getByLabel('Voice effect', { exact: true }).selectOption('1');
  await guest.getByLabel('Voice channels').getByText(/High/).waitFor();
  await host.locator('[data-do="cut"]').click();
  await stagePhase(guest, slug, 'trade');
  await guest.getByLabel('Voice effect', { exact: true }).selectOption('5');
  await host.getByLabel('Voice channels').getByText(/Echo/).waitFor();
  await host.locator('[data-do="cut"]').click();
  await stagePhase(guest, slug, 'takeover');
  assert.equal(await guest.getByLabel('Voice effect', { exact: true }).isDisabled(), true);
  await host.locator('[data-do="cut"]').click();
  await stagePhase(guest, slug, 'duet');
  assert.equal(await guest.getByLabel('Wet mix', { exact: true }).isDisabled(), true);
  await host.locator('[data-do="cut"]').click();
  await stagePhase(guest, slug, 'coda');
  assert.ok(privateFrames.at(-1).frame.show.finished);
  for (const page of [host, guest]) {
    await page.waitForFunction(() => [...document.querySelectorAll('audio')].every(audio => !audio.muted));
    await page.getByRole('button', { name: 'Mute microphone', exact: true }).click();
  }
  console.log('PASS Borrowed Voices: session microphones, opted-in DSP, effect ownership, four sections, dry playback restored');
}