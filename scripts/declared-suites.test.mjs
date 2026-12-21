/**
 * Declared test suites must be real (ADR-009).
 *
 * Every published manifest names the suites that gate its releases. A name is
 * only useful if it resolves: a selector that no longer exists, or a unit path
 * that was renamed, turns the publication gate and `GET /api/games/conformance`
 * into reassuring fiction. These checks fail the build instead.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateGameTests } from '@play-platform/contracts';
// Imported from the build output: these assertions are about what actually
// ships, and the package exposes no subpath export for the catalog.
import { GameCatalog } from '../services/session-service/dist/src/catalog.js';

const root = new URL('../', import.meta.url);
const harness = fileURLToPath(new URL('./native-gameplay.browser.mjs', import.meta.url));

function registeredSelectors() {
  const result = spawnSync(process.execPath, [harness, '--list'], {
    env: { ...process.env, PLAYWRIGHT_MODULE: '/nonexistent/declared-suites', PLAY_PLATFORM_URL: 'http://127.0.0.1:1' },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim().split('\n');
}

const manifests = GameCatalog.default().list();

test('every published game declares a well-formed tests block', () => {
  assert.ok(manifests.length > 0, 'catalog is empty');
  for (const manifest of manifests) {
    const declaration = validateGameTests(manifest.tests);
    assert.ok(declaration.ok, `${manifest.id}: ${declaration.errors.join('; ')}`);
  }
});

test('declared gameplay selectors are registered in the Playwright harness', () => {
  const selectors = new Set(registeredSelectors());
  for (const manifest of manifests) {
    assert.ok(
      selectors.has(manifest.tests.gameplay),
      `${manifest.id} declares gameplay selector "${manifest.tests.gameplay}", which is not registered in native-gameplay.browser.mjs`,
    );
  }
});

test('declared unit suites exist on disk after a build', () => {
  const missing = [];
  for (const manifest of manifests) {
    if (!existsSync(new URL(manifest.tests.unit, root))) missing.push(`${manifest.id} -> ${manifest.tests.unit}`);
  }
  // Compiled output is a build artifact, so report every missing path at once
  // rather than failing on whichever game happens to sort first.
  assert.deepEqual(missing, [], `declared unit suites not found:\n  ${missing.join('\n  ')}`);
});
