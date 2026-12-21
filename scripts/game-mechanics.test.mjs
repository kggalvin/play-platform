/**
 * Test wrapper for the browser game-mechanics suite. Skips cleanly when the
 * platform is not deployed (no HTTP response), so it is safe in unit runs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./game-mechanics.browser.mjs', import.meta.url));
const BASE = process.env['PLAY_PLATFORM_URL'] ?? 'https://videohead.duckdns.org/play-platform';

test('game mechanics multi-joiner browser suite', { skip: process.env['PLAY_PLATFORM_E2E'] !== '1' }, () => {
  // Liveness gate: only run when the deployed platform answers.
  const probe = spawnSync('curl', ['-sk', '--max-time', '5', '-o', '/dev/null', '-w', '%{http_code}', `${BASE}/api/games`], { encoding: 'utf8' });
  if (probe.status !== 0 || probe.stdout !== '200') {
    console.log(`platform not reachable at ${BASE}; skipping browser suite`);
    return;
  }
  const result = spawnSync('node', [script], { encoding: 'utf8', timeout: 300_000, env: { ...process.env, PLAY_PLATFORM_URL: BASE } });
  console.log(result.stdout);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /PASS: game mechanics multi-joiner test/);
});