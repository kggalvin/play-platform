import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import test from 'node:test';

const cases = {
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
    const prompt = await host.locator('[data-game="dunno"] h3').innerText();
    assert.equal(await guest.locator('[data-game="dunno"] h3').innerText(), prompt);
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
  await host.getByText('Got it', { exact: true }).waitFor();
  await guest.getByText('Got it', { exact: true }).waitFor();
  assert.ok((await host.getByLabel('Charades scores').innerText()).includes('You | 1 points'));
  assert.ok((await guest.getByLabel('Charades scores').innerText()).includes('You | 1 points'));
  await host.getByRole('button', { name: 'Draw prompt', exact: true }).click();
  await guest.locator('[data-prompt]').filter({ hasText: 'Fold a fitted sheet' }).waitFor();
  await host.getByLabel('Your guess').fill('Close enough');
  await host.getByRole('button', { name: 'Guess', exact: true }).click();
  await guest.getByRole('button', { name: 'Award point', exact: true }).click();
  await host.getByText('Got it', { exact: true }).waitFor();
  assert.ok((await host.getByLabel('Charades scores').innerText()).includes('You | 2 points'));
  await host.getByRole('button', { name: 'Draw prompt', exact: true }).click();
  await host.getByRole('button', { name: 'Pass', exact: true }).click();
  await guest.getByText('Passed', { exact: true }).waitFor();
  for (const [name, page] of [['desktop', host], ['mobile', guest]]) {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} overflow`);
    assert.ok(await page.locator('[data-game="charades"] img').evaluate(image => image.complete && image.naturalWidth > 0));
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