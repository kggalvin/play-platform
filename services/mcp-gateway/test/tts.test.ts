import test from 'node:test';
import assert from 'node:assert/strict';
import { TtsRegistry, litellmProvider, elevenlabsProvider } from '../src/tts.js';

/** Stub fetch to capture requests without network. */
function stubFetch(response: { status: number; body: string; contentType?: string }) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return new Response(response.body, { status: response.status, headers: { 'content-type': response.contentType ?? 'audio/mpeg' } });
  }) as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = original; } };
}

test('litellm provider posts OpenAI-compatible speech request', async () => {
  const stub = stubFetch({ status: 200, body: 'AUDIO' });
  try {
    const provider = litellmProvider({ baseUrl: 'http://litellm:4200', apiKey: 'sk-test', model: 'openai/gpt-4o-mini-tts' });
    const result = await provider.synthesize({ personaId: 'p1', text: 'Hello' }, { provider: 'litellm', voice: 'alloy' });
    assert.equal(result.audio.toString(), 'AUDIO');
    assert.equal(stub.calls.length, 1);
    assert.equal(stub.calls[0]!.url, 'http://litellm:4200/audio/speech');
    const body = JSON.parse(String(stub.calls[0]!.init?.body));
    assert.equal(body.model, 'openai/gpt-4o-mini-tts');
    assert.equal(body.voice, 'alloy');
    assert.equal(body.input, 'Hello');
  } finally {
    stub.restore();
  }
});

test('elevenlabs provider uses voice id in path and xi-api-key header', async () => {
  const stub = stubFetch({ status: 200, body: 'EL-AUDIO' });
  try {
    const provider = elevenlabsProvider({ apiKey: 'el-test' });
    const result = await provider.synthesize({ personaId: 'p1', text: 'Hi' }, { provider: 'elevenlabs', voice: 'voice_abc' });
    assert.equal(result.audio.toString(), 'EL-AUDIO');
    assert.match(stub.calls[0]!.url, /text-to-speech\/voice_abc/);
    const headers = stub.calls[0]!.init?.headers as Record<string, string>;
    assert.equal(headers['xi-api-key'], 'el-test');
  } finally {
    stub.restore();
  }
});

test('registry routes by binding provider and falls back to default', async () => {
  const stub = stubFetch({ status: 200, body: 'X' });
  try {
    const registry = new TtsRegistry();
    registry.register(litellmProvider({ baseUrl: 'http://x', apiKey: 'k', model: 'openai/tts-1' }));
    registry.register(elevenlabsProvider({ apiKey: 'e' }));
    assert.deepEqual(registry.list().map((p) => p.id), ['litellm', 'elevenlabs']);

    // Explicit binding wins.
    await registry.synthesize({ personaId: 'p', text: 'a', binding: { provider: 'elevenlabs', voice: 'v1' } }, 'litellm');
    assert.match(stub.calls[0]!.url, /elevenlabs/);
    // No binding: default provider.
    await registry.synthesize({ personaId: 'p', text: 'b' }, 'litellm');
    assert.match(stub.calls[1]!.url, /audio\/speech/);
  } finally {
    stub.restore();
  }
});

test('provider failure surfaces as an error, not a silent empty audio', async () => {
  const stub = stubFetch({ status: 429, body: 'rate limited' });
  try {
    const registry = new TtsRegistry();
    registry.register(litellmProvider({ baseUrl: 'http://x', apiKey: 'k', model: 'm' }));
    await assert.rejects(
      () => registry.synthesize({ personaId: 'p', text: 'a' }, 'litellm'),
      /429/,
    );
  } finally {
    stub.restore();
  }
});

test('unknown provider falls back to default when present', async () => {
  const stub = stubFetch({ status: 200, body: 'X' });
  try {
    const registry = new TtsRegistry();
    registry.register(litellmProvider({ baseUrl: 'http://x', apiKey: 'k', model: 'm' }));
    const result = await registry.synthesize({ personaId: 'p', text: 'a', binding: { provider: 'nonexistent', voice: 'v' } }, 'litellm');
    assert.equal(result.audio.toString(), 'X');
  } finally {
    stub.restore();
  }
});