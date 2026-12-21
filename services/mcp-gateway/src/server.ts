/**
 * MCP Streamable HTTP gateway at /mcp (ADR-007). Authenticated by bearer
 * token; the token maps to a scoped BridgeParticipant. No filesystem, shell
 * or secret tools exist: the catalog is exactly play.tools/0.1.0.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import type { McpToolName } from '@play-platform/contracts';
import { TOOL_DEFINITIONS, callTool, ToolError, type BridgeParticipant, type PlatformBridge } from './tools.js';

export interface GatewayOptions {
  bridge: PlatformBridge;
  /** Resolves a bearer token to a scoped participant; null denies access. */
  authenticate(token: string): Promise<BridgeParticipant | null>;
  port?: number;
  /**
   * Optional TTS service (ADR-008). When present, the gateway exposes
   * POST /tts/speak for persona speech synthesis through configured
   * providers (LiteLLM, ElevenLabs, ...). Games/agents never see keys.
   */
  tts?: import('./tts.js').TtsRegistry;
  /** Default TTS provider id when a request omits a binding. */
  ttsDefaultProvider?: string;
  /**
   * Optional OpenAI-compatible agent surface (ADR-007). When present the
   * gateway serves /v1/chat/completions, /v1/models and /v1/tools with the
   * same bearer auth and the same scoped tool catalog as /mcp.
   */
  chat?: import('./chat.js').ChatService;
}

function buildMcpServer(opts: GatewayOptions, participant: BridgeParticipant): McpServer {
  const server = new McpServer({ name: 'play-platform-gateway', version: '0.1.0' });
  for (const def of TOOL_DEFINITIONS) {
    // The SDK's registerTool generic infers the schema type from inputSchema;
    // our schemas are hand-built JSON Schema, so type the handler loosely.
    (server as McpServer & { registerTool(name: string, init: unknown, cb: (args: Record<string, unknown>) => Promise<unknown>): void }).registerTool(
      def.name,
      { description: def.description, inputSchema: def.inputSchema },
      async (args: Record<string, unknown>) => {
        try {
          const result = await callTool(opts.bridge, def.name as McpToolName, args, participant);
          return { content: [{ type: 'text' as const, text: JSON.stringify(result) }], structuredContent: result as Record<string, unknown> };
        } catch (err) {
          const code = err instanceof ToolError ? err.code : 'internal_error';
          const message = err instanceof Error ? err.message : 'Internal error.';
          return { content: [{ type: 'text' as const, text: JSON.stringify({ error: code, message }) }], isError: true };
        }
      },
    );
  }
  return server;
}

export function createGatewayHttpServer(opts: GatewayOptions) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const auth = req.headers['authorization'] ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';

    // TTS surface (ADR-008): POST /tts/speak, same bearer auth as /mcp.
    if (req.url === '/tts/speak' || req.url === '/tts/speak/') {
      await handleTtsSpeak(opts, req, res, token);
      return;
    }
    if (req.url === '/tts/providers' || req.url === '/tts/providers/') {
      const participant = token ? await opts.authenticate(token) : null;
      if (!participant) {
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'unauthorized' }));
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ providers: opts.tts?.list() ?? [], default: opts.ttsDefaultProvider ?? null }));
      return;
    }

    // OpenAI-compatible agent surface (ADR-007): same bearer auth as /mcp.
    const path = (req.url ?? '/').split('?')[0]!.replace(/\/$/, '') || '/';
    if (path.startsWith('/v1')) {
      const caller = token ? await opts.authenticate(token) : null;
      if (!caller) {
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'unauthorized', type: 'invalid_request_error' } }));
        return;
      }
      const { handleChatRequest } = await import('./chat.js');
      const claimed = await handleChatRequest({
        ...(opts.chat ? { chat: opts.chat } : {}),
        bridge: opts.bridge,
        participant: caller,
        req,
        res,
        path,
      });
      if (claimed) return;
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'not_found', type: 'invalid_request_error' } }));
      return;
    }

    if (req.url !== '/mcp' && req.url !== '/mcp/') {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'not_found' }));
      return;
    }
    const participant = token ? await opts.authenticate(token) : null;
    if (!participant) {
      res.writeHead(401, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'unauthorized' }));
      return;
    }
    const server = buildMcpServer(opts, participant);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res);
  };
}

/** POST /tts/speak: { personaId, text, binding?, format? } -> audio. */
async function handleTtsSpeak(opts: GatewayOptions, req: IncomingMessage, res: ServerResponse, token: string): Promise<void> {
  const participant = token ? await opts.authenticate(token) : null;
  if (!participant) {
    res.writeHead(401, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'unauthorized' }));
    return;
  }
  if (!opts.tts) {
    res.writeHead(503, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'tts_not_configured' }));
    return;
  }
  if (req.method !== 'POST') {
    res.writeHead(405, { allow: 'POST' });
    res.end(JSON.stringify({ error: 'method_not_allowed' }));
    return;
  }
  try {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
      personaId?: string;
      text?: string;
      binding?: { provider?: string; voice?: string; style?: string };
      format?: 'mp3' | 'wav' | 'opus';
    };
    if (!body.text || typeof body.text !== 'string') {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'text_required' }));
      return;
    }
    const result = await opts.tts.synthesize(
      {
        personaId: body.personaId ?? participant.participantId,
        text: body.text,
        ...(body.binding?.provider && body.binding?.voice ? { binding: { provider: body.binding.provider, voice: body.binding.voice, ...(body.binding.style ? { style: body.binding.style } : {}) } } : {}),
        ...(body.format ? { format: body.format } : {}),
      },
      opts.ttsDefaultProvider ?? 'litellm',
    );
    res.writeHead(200, { 'content-type': result.contentType, 'content-length': String(result.audio.length) });
    res.end(result.audio);
  } catch (err) {
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'tts_failed', message: err instanceof Error ? err.message : String(err) }));
  }
}

export async function startGateway(opts: GatewayOptions): Promise<() => Promise<void>> {
  const port = opts.port ?? Number(process.env['PORT'] ?? 8942);
  const http = createServer((req, res) => {
    void createGatewayHttpServer(opts)(req, res).catch((err) => {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'internal_error', detail: String(err) }));
    });
  });
  await new Promise<void>((resolve) => http.listen(port, resolve));
  console.log(`[mcp-gateway] listening on :${port}/mcp`);
  return () => new Promise((resolve) => http.close(() => resolve()));
}

// Re-export for tests and host wiring.
export { TOOL_DEFINITIONS, callTool, ToolError } from './tools.js';
export { z };