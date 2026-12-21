import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { games as deckGames } from '../packages/deck-games/src/runtime.mjs';

const script = fileURLToPath(new URL('./native-gameplay.browser.mjs', import.meta.url));
const env = { ...process.env, PLAYWRIGHT_MODULE: '/nonexistent/playwright-selection-test', PLAY_PLATFORM_URL: 'http://127.0.0.1:1' };

test('gameplay inventory lists tests without Playwright or a running server', () => {
  const result = spawnSync(process.execPath, [script, '--list'], { env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split('\n'), [...deckGames.map(game => game.id), 'green-screen', 'green-screen-ui', 'movement', 'graphogram', 'dunno', 'charades', 'charades-timeout', 'improv', 'mafia', 'cold-read', 'sherlock-hmmms', 'over-your-shoulder', 'chatbots', 'semantic', 'pirate-choir', 'borrowed-voices', 'marionettes', 'sticky-fingers', 'swords-and-wizards', 'gravity-pong', 'quantum-maze', 'tiny-planet', 'media']);
});

test('invalid selectors fail before opening a browser or creating a session', () => {
  for (const args of [['unknown-game'], ['--all', 'dunno'], ['--list', 'improv']]) {
    const result = spawnSync(process.execPath, [script, ...args], { env, encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Unknown gameplay test/);
    assert.doesNotMatch(result.stderr, /Cannot find module/);
  }
});