/**
 * Agent connection settings for the chat panel, stored per browser.
 *
 * The gateway's OpenAI-compatible /v1 surface (ADR-007) authenticates with
 * the platform bearer token (GATEWAY_API_TOKEN or the operator credential).
 * The panel asks for that token once and keeps it in sessionStorage so it
 * never lands in a URL, a log, or localStorage. The base URL defaults to the
 * page origin because /v1 is routed to the gateway on the same host.
 */
export interface AgentSettings {
  /** Gateway origin; empty means "same origin as the page". */
  baseUrl: string;
  /** Platform bearer token with agent scope. */
  token: string;
  /** Model id advertised by GET /v1/models; empty means the gateway default. */
  model: string;
}

const KEY = 'play-platform.agent.v1';

export const EMPTY_SETTINGS: AgentSettings = { baseUrl: '', token: '', model: '' };

export function loadAgentSettings(): AgentSettings {
  try {
    return { ...EMPTY_SETTINGS, ...JSON.parse(sessionStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...EMPTY_SETTINGS };
  }
}

export function saveAgentSettings(s: AgentSettings): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage full or blocked: settings live for this page view only.
  }
}

/** Resolve the gateway base: explicit override, or the page origin. */
export function agentBaseUrl(s: AgentSettings): string {
  const base = s.baseUrl.trim().replace(/\/+$/, '');
  return base || location.origin;
}