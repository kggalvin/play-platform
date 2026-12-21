import type { ServiceConfig } from './manager.js';

export interface Env {
  PORT?: string;
  DATABASE_URL?: string;
  REDIS_URL?: string;
  LIVEKIT_URL?: string;
  LIVEKIT_API_KEY?: string;
  LIVEKIT_API_SECRET?: string;
  TURN_STATIC_AUTH_SECRET?: string;
  TURN_HOST?: string;
  STUN_URLS?: string;
  PUBLIC_BASE_URL?: string;
  DEFAULT_GAME_ID?: string;
}

const REQUIRED = ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET', 'TURN_STATIC_AUTH_SECRET'] as const;

export function loadConfig(env: Env = process.env): ServiceConfig & { port: number } {
  const missing = REQUIRED.filter((k) => !env[k]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment: ${missing.join(', ')}. See .env.example.`);
  }
  return {
    port: Number(env['PORT'] ?? 8940),
    livekitUrl: env['LIVEKIT_URL']!,
    livekitApiKey: env['LIVEKIT_API_KEY']!,
    livekitApiSecret: env['LIVEKIT_API_SECRET']!,
    turnAuthSecret: env['TURN_STATIC_AUTH_SECRET']!,
    turnHost: env['TURN_HOST'] ?? 'localhost',
    stunUrls: (env['STUN_URLS'] ?? 'stun:stun.l.google.com:19302').split(','),
    publicBaseUrl: env['PUBLIC_BASE_URL'] ?? 'http://localhost:8940',
    defaultGameId: env['DEFAULT_GAME_ID'] ?? 'org.play.movement',
  };
}