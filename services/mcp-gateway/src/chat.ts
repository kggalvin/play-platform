/**
 * OpenAI-compatible agent surface at /v1 (ADR-007).
 *
 * Agent frameworks speak chat/completions far more widely than MCP, so the
 * gateway exposes the same play.tools catalog as OpenAI function tools and
 * executes them itself. A client posts messages, the model decides which
 * platform tools to call, the gateway runs them against the identical
 * PlatformBridge the MCP endpoint uses, and the loop continues until the
 * model answers in prose.
 *
 * Two properties make this safe to expose: tools are filtered to the scopes
 * the caller's token actually carries, and tool execution goes through
 * `callTool`, so no surface here can exceed what the same token could do over
 * MCP. The gateway does not host a model; completions are proxied to the
 * configured OpenAI-compatible upstream (LiteLLM on this host).
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { MCP_TOOLS, type McpToolName } from '@play-platform/contracts';
import { TOOL_DEFINITIONS, callTool, ToolError, type BridgeParticipant, type PlatformBridge } from './tools.js';

const MAX_BODY_BYTES = 256 * 1024;
const DEFAULT_MAX_TOOL_ROUNDS = 6;

export interface ChatOptions {
  /** OpenAI-compatible upstream, e.g. http://litellm-litellm-1:4000. */
  baseUrl: string;
  apiKey: string;
  /** Model used when a request omits one. */
  defaultModel: string;
  /** Models this surface advertises and accepts. */
  models?: string[];
  maxToolRounds?: number;
  fetchImpl?: typeof fetch;
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content?: string | null;
  name?: string;
  tool_call_id?: string;
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[];
}

const PLAY_TOOL_NAMES = new Set<string>(MCP_TOOLS.map((t) => t.name));
const SCOPE_BY_TOOL = new Map<string, string>(MCP_TOOLS.map((t) => [t.name, t.scope]));

/**
 * Platform tools in OpenAI function form, limited to the caller's scopes.
 * An agent is never shown a tool its token would be denied.
 */
export function toolsForParticipant(participant: BridgeParticipant): {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}[] {
  return TOOL_DEFINITIONS.filter((def) => {
    const scope = SCOPE_BY_TOOL.get(def.name);
    return scope !== undefined && participant.scopes.has(scope);
  }).map((def) => ({
    type: 'function' as const,
    function: { name: def.name, description: def.description, parameters: def.inputSchema },
  }));
}

async function readBody(req: IncomingMessage): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).byteLength;
    if (size > MAX_BODY_BYTES) return { ok: false, status: 413, error: 'body_too_large' };
    chunks.push(chunk as Buffer);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { ok: false, status: 400, error: 'malformed_body' };
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: 'malformed_body' };
  }
}

export class ChatService {
  private readonly fetchImpl: typeof fetch;
  private readonly maxToolRounds: number;

  constructor(private readonly options: ChatOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.maxToolRounds = options.maxToolRounds ?? DEFAULT_MAX_TOOL_ROUNDS;
  }

  models(): { id: string; object: 'model'; owned_by: string }[] {
    const ids = this.options.models?.length ? this.options.models : [this.options.defaultModel];
    return ids.map((id) => ({ id, object: 'model' as const, owned_by: 'play-platform' }));
  }

  private async upstream(payload: Record<string, unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
    const response = await this.fetchImpl(`${this.options.baseUrl.replace(/\/$/, '')}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.options.apiKey}` },
      body: JSON.stringify(payload),
    });
    const text = await response.text();
    let body: Record<string, unknown> = {};
    try { body = text ? (JSON.parse(text) as Record<string, unknown>) : {}; } catch { body = { error: { message: text } }; }
    return { status: response.status, body };
  }

  /**
   * Runs the tool loop. Returns the upstream completion once the model stops
   * calling platform tools; a call to a tool this gateway does not own is
   * returned to the client unexecuted, which is the normal OpenAI contract.
   */
  async complete(input: {
    bridge: PlatformBridge;
    participant: BridgeParticipant;
    body: Record<string, unknown>;
  }): Promise<{ status: number; body: Record<string, unknown> }> {
    const requested = typeof input.body['model'] === 'string' ? (input.body['model'] as string) : this.options.defaultModel;
    if (this.options.models?.length && !this.options.models.includes(requested)) {
      return { status: 404, body: { error: { message: `Unknown model ${requested}.`, type: 'invalid_request_error' } } };
    }
    if (!Array.isArray(input.body['messages']) || (input.body['messages'] as unknown[]).length === 0) {
      return { status: 400, body: { error: { message: 'messages is required.', type: 'invalid_request_error' } } };
    }
    if (input.body['stream'] === true) {
      // Streaming would have to interleave tool execution with SSE frames;
      // refusing is clearer than silently returning a non-streamed body.
      return { status: 400, body: { error: { message: 'stream is not supported on this surface; use stream:false.', type: 'invalid_request_error' } } };
    }

    const messages = [...(input.body['messages'] as ChatMessage[])];
    const clientTools = Array.isArray(input.body['tools']) ? (input.body['tools'] as Record<string, unknown>[]) : [];
    const tools = [...toolsForParticipant(input.participant), ...clientTools];
    const passthrough = { ...input.body };
    delete passthrough['messages'];
    delete passthrough['tools'];
    delete passthrough['stream'];
    delete passthrough['model'];

    const executed: { tool: string; ok: boolean }[] = [];
    for (let round = 0; round <= this.maxToolRounds; round++) {
      const { status, body } = await this.upstream({
        ...passthrough,
        model: requested,
        messages,
        ...(tools.length > 0 ? { tools, tool_choice: input.body['tool_choice'] ?? 'auto' } : {}),
      });
      if (status !== 200) return { status, body };

      const choice = (body['choices'] as { message?: ChatMessage }[] | undefined)?.[0];
      const message = choice?.message;
      const calls = message?.tool_calls ?? [];
      const playCalls = calls.filter((call) => PLAY_TOOL_NAMES.has(call.function?.name));
      if (calls.length === 0 || playCalls.length === 0) {
        // Final answer, or a client-owned tool call the client must run.
        return { status: 200, body: { ...body, play_platform: { tools_executed: executed } } };
      }
      if (round === this.maxToolRounds) {
        return {
          status: 409,
          body: { error: { message: `Tool loop exceeded ${this.maxToolRounds} rounds without a final answer.`, type: 'tool_loop_exhausted' }, play_platform: { tools_executed: executed } },
        };
      }

      messages.push(message as ChatMessage);
      for (const call of playCalls) {
        let args: unknown = {};
        try { args = call.function.arguments ? JSON.parse(call.function.arguments) : {}; } catch { args = {}; }
        let result: unknown;
        let ok = true;
        try {
          result = await callTool(input.bridge, call.function.name as McpToolName, args, input.participant);
        } catch (error) {
          ok = false;
          const code = error instanceof ToolError ? error.code : 'internal_error';
          result = { error: code, message: error instanceof Error ? error.message : 'Tool failed.' };
        }
        executed.push({ tool: call.function.name, ok });
        messages.push({ role: 'tool', tool_call_id: call.id, name: call.function.name, content: JSON.stringify(result) });
      }
      // Any tool the gateway does not own is left for the client; stop so it
      // is not silently dropped from the conversation.
      if (playCalls.length !== calls.length) {
        return { status: 200, body: { ...body, play_platform: { tools_executed: executed, unhandled_tool_calls: calls.filter((c) => !PLAY_TOOL_NAMES.has(c.function?.name)).map((c) => c.function.name) } } };
      }
    }
    return { status: 500, body: { error: { message: 'Tool loop terminated unexpectedly.', type: 'internal_error' } } };
  }
}

/**
 * Handles /v1/* on the gateway. Returns true when it claimed the request;
 * authentication is performed by the caller so /v1 and /mcp cannot drift.
 */
export async function handleChatRequest(input: {
  chat?: ChatService;
  bridge: PlatformBridge;
  participant: BridgeParticipant;
  req: IncomingMessage;
  res: ServerResponse;
  path: string;
}): Promise<boolean> {
  const { chat, req, res, path } = input;
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };

  if (path !== '/v1/models' && path !== '/v1/chat/completions' && path !== '/v1/tools') return false;
  if (!chat) { send(503, { error: { message: 'Chat completions are not configured on this gateway.', type: 'not_configured' } }); return true; }

  if (path === '/v1/models') {
    if (req.method !== 'GET') { send(405, { error: { message: 'Use GET.', type: 'invalid_request_error' } }); return true; }
    send(200, { object: 'list', data: chat.models() });
    return true;
  }
  if (path === '/v1/tools') {
    if (req.method !== 'GET') { send(405, { error: { message: 'Use GET.', type: 'invalid_request_error' } }); return true; }
    // Discovery for agents that want the catalog without a completion.
    send(200, { object: 'list', data: toolsForParticipant(input.participant) });
    return true;
  }

  if (req.method !== 'POST') { send(405, { error: { message: 'Use POST.', type: 'invalid_request_error' } }); return true; }
  const parsed = await readBody(req);
  if (!parsed.ok) { send(parsed.status, { error: { message: parsed.error, type: 'invalid_request_error' } }); return true; }
  const result = await chat.complete({ bridge: input.bridge, participant: input.participant, body: parsed.body });
  send(result.status, result.body);
  return true;
}
