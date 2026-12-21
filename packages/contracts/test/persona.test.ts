import test from 'node:test';
import assert from 'node:assert/strict';
import { PERSONA_MAX_ICON_BYTES, validatePersona } from '@play-platform/contracts';

test('valid persona: name + emoji shortcode', () => {
  const res = validatePersona({ displayName: 'FoxCommuter', icon: '🦊' });
  assert.equal(res.ok, true);
  assert.equal(res.ok && res.persona.displayName, 'FoxCommuter');
});

test('valid persona: name + data image icon', () => {
  const icon = `data:image/png;base64,${'A'.repeat(100)}`;
  const res = validatePersona({ displayName: 'Ada', icon });
  assert.equal(res.ok, true);
});

test('valid persona: name only (initials fallback)', () => {
  const res = validatePersona({ displayName: 'Ada' });
  assert.equal(res.ok, true);
  assert.equal(res.ok && res.persona.icon, '');
});

test('name trimming and length bounds', () => {
  assert.equal(validatePersona({ displayName: '  Ada  ' }).ok, true);
  assert.equal(validatePersona({ displayName: '' }).ok, false);
  assert.equal(validatePersona({ displayName: '   ' }).ok, false);
  assert.equal(validatePersona({ displayName: 'x'.repeat(33) }).ok, false);
  assert.equal(validatePersona({ displayName: 'x'.repeat(32) }).ok, true);
});

test('icon format enforcement', () => {
  assert.equal(validatePersona({ displayName: 'a', icon: 'not-an-icon' }).ok, false);
  assert.equal(validatePersona({ displayName: 'a', icon: 'data:text/html,<script>' }).ok, false);
  assert.equal(validatePersona({ displayName: 'a', icon: `data:image/png;base64,${'A'.repeat(PERSONA_MAX_ICON_BYTES + 10)}` }).ok, false);
  // Single literal emoji accepted; multi-char free text rejected.
  assert.equal(validatePersona({ displayName: 'a', icon: '🦊' }).ok, true);
  assert.equal(validatePersona({ displayName: 'a', icon: 'two words' }).ok, false);
});

test('malformed input rejected', () => {
  assert.equal(validatePersona(null).ok, false);
  assert.equal(validatePersona('nope').ok, false);
  assert.equal(validatePersona({}).ok, false);
  assert.equal(validatePersona({ displayName: 42 }).ok, false);
});