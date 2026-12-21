import test from 'node:test';
import assert from 'node:assert/strict';
import { gameClientUrl } from '../src/index.js';

test('each client build gets a distinct import URL at root and prefixed deployments', () => {
  for (const base of ['https://example.test/', 'https://example.test/play-platform/']) {
    const client = { entrypoint: './games/sticky-fingers/client.js', integrity: `sha256-${'a'.repeat(64)}` };
    const first = gameClientUrl({ client }, base);
    const next = gameClientUrl({ client: { ...client, integrity: `sha256-${'b'.repeat(64)}` } }, base);
    assert.notEqual(first, next);
    assert.equal(new URL(first).searchParams.get('v'), client.integrity);
    assert.equal(new URL(first).pathname, `${new URL(base).pathname}games/sticky-fingers/client.js`);
    assert.equal(gameClientUrl({ client }, base), first);
    assert.equal(new URL('../../tracking/fonts/dm-sans.woff2', first).pathname, `${new URL(base).pathname}tracking/fonts/dm-sans.woff2`);
  }
});

test('versioning preserves other query parameters but replaces a stale build key', () => {
  const result = new URL(gameClientUrl({ client: {
    entrypoint: './games/sticky-fingers/client.js?mode=play&v=old', integrity: `sha256-${'c'.repeat(64)}`,
  } }, 'https://example.test/'));
  assert.equal(result.searchParams.get('mode'), 'play');
  assert.deepEqual(result.searchParams.getAll('v'), [`sha256-${'c'.repeat(64)}`]);
});