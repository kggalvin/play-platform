/**
 * TTS persona voice service: provider-agnostic extension point.
 *
 * Design (ADR-008): games and agents request speech through the platform,
 * never with embedded provider keys. The platform routes to a configured
 * provider (LiteLLM on this host, or direct) and returns audio plus the
 * persona's voice binding. Providers are registered at startup from config;
 * adding ElevenLabs later is a config entry, not a code change.
 *
 * Persona voices: each persona can carry a `voice` binding (provider +
 * voice id). Games that speak (Graphogram voice links, Dunno's Alec
 * Tribeck, hosted personas) resolve the binding here.
 */

export interface VoiceBinding {
  /** Provider id, e.g. "litellm-openai", "elevenlabs". */
  provider: string;
  /** Provider-native voice id (e.g. "alloy", a ElevenLabs voice_id). */
  voice: string;
  /** Optional style instruction (OpenAI tts supports it; others ignore). */
  style?: string;
}

export interface TtsRequest {
  personaId: string;
  text: string;
  /** Override the persona binding for one request. */
  binding?: VoiceBinding;
  format?: 'mp3' | 'wav' | 'opus';
}

export interface TtsResult {
  audio: Buffer;
  contentType: string;
  provider: string;
  voice: string;
}

export interface TtsProvider {
  id: string;
  /** Human label for logs and the personas admin surface. */
  label: string;
  synthesize(req: TtsRequest, binding: VoiceBinding): Promise<TtsResult>;
}

/**
 * LiteLLM-backed provider: OpenAI-compatible /audio/speech. Covers OpenAI
 * TTS, Azure Speech, and any provider LiteLLM routes (elevenlabs, vertex).
 * The platform key is scoped and never leaves the server.
 */
export interface LitellmProviderOptions {
  baseUrl: string;
  /** Scoped LiteLLM key (platform-issued, not the master key). */
  apiKey: string;
  /** Model id as registered in LiteLLM, e.g. "openai/gpt-4o-mini-tts". */
  model: string;
  label?: string;
}

export function litellmProvider(opts: LitellmProviderOptions): TtsProvider {
  return {
    id: 'litellm',
    label: opts.label ?? `litellm:${opts.model}`,
    async synthesize(req, binding) {
      const res = await fetch(`${opts.baseUrl.replace(/\/+$/, '')}/audio/speech`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${opts.apiKey}` },
        body: JSON.stringify({
          model: opts.model,
          input: req.text.slice(0, 4000),
          voice: binding.voice,
          ...(binding.style ? { response_format: 'mp3' } : {}),
        }),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        throw new Error(`TTS provider failed (${res.status}): ${detail.slice(0, 200)}`);
      }
      return {
        audio: Buffer.from(await res.arrayBuffer()),
        contentType: res.headers.get('content-type') ?? 'audio/mpeg',
        provider: 'litellm',
        voice: binding.voice,
      };
    },
  };
}

/**
 * Direct ElevenLabs provider: used when the platform holds an ElevenLabs
 * key directly instead of routing through LiteLLM. Same interface, so
 * games and agents see no difference.
 */
export interface ElevenLabsProviderOptions {
  apiKey: string;
  baseUrl?: string;
  model?: string;
}

export function elevenlabsProvider(opts: ElevenLabsProviderOptions): TtsProvider {
  const base = opts.baseUrl ?? 'https://api.elevenlabs.io/v1';
  return {
    id: 'elevenlabs',
    label: 'elevenlabs',
    async synthesize(req, binding) {
      const res = await fetch(`${base}/text-to-speech/${encodeURIComponent(binding.voice)}?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'xi-api-key': opts.apiKey },
        body: JSON.stringify({
          text: req.text.slice(0, 2500),
          model_id: opts.model ?? 'eleven_multilingual_v2',
          voice_settings: { stability: 0.5, similarity_boost: 0.75 },
        }),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        throw new Error(`ElevenLabs failed (${res.status}): ${detail.slice(0, 200)}`);
      }
      return { audio: Buffer.from(await res.arrayBuffer()), contentType: 'audio/mpeg', provider: 'elevenlabs', voice: binding.voice };
    },
  };
}

/** Registry: provider id -> provider. Extend without touching call sites. */
export class TtsRegistry {
  private providers = new Map<string, TtsProvider>();

  register(provider: TtsProvider): void {
    this.providers.set(provider.id, provider);
  }

  get(id: string): TtsProvider | undefined {
    return this.providers.get(id);
  }

  list(): { id: string; label: string }[] {
    return [...this.providers.values()].map((p) => ({ id: p.id, label: p.label }));
  }

  /** Synthesize with a binding, falling back to the default provider. */
  async synthesize(req: TtsRequest, defaultProviderId: string): Promise<TtsResult> {
    const binding = req.binding ?? { provider: defaultProviderId, voice: 'alloy' };
    const provider = this.providers.get(binding.provider) ?? this.providers.get(defaultProviderId);
    if (!provider) throw new Error(`No TTS provider configured (wanted ${binding.provider})`);
    return provider.synthesize(req, binding);
  }
}