/**
 * Agent chat panel: talks to the gateway's OpenAI-compatible /v1 surface
 * (ADR-007). The gateway proxies completions to LiteLLM and executes the
 * play.tools catalog itself, so an agent here can join the session, read
 * state, submit actions, message players, and (with an operator token)
 * administer and narrate — exactly what the same token could do over MCP.
 *
 * Streaming is not supported by /v1, so each turn is one request/response.
 * Tool executions the gateway ran come back in `play_platform.tools_executed`
 * and are rendered as compact activity lines.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  agentBaseUrl,
  loadAgentSettings,
  saveAgentSettings,
  type AgentSettings,
} from './agent-settings.js';

interface Props {
  /** Session id when inside a session; empty on the home screen. */
  sessionId: string;
  /** Current game id, used to seed the system prompt. */
  gameId: string;
}

interface Line {
  kind: 'user' | 'assistant' | 'tool' | 'error';
  text: string;
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
}

const SUGGESTIONS = [
  'What game are we playing and how does it work?',
  'Join this session and introduce yourself.',
  'Send a message to the players.',
];

function systemPrompt(sessionId: string, gameId: string): string {
  const sessionLine = sessionId
    ? `You are an agent in a live Play Platform session (${sessionId}, game ${gameId}). Use the platform tools to observe the session, message players, and act in the game when asked. Keep messages short and friendly.`
    : `You are an agent on the Play Platform. The player is on the home screen choosing a game. Use the platform tools to describe games, create a session, or join one when asked.`;
  return sessionLine;
}

export function AgentChatPanel({ sessionId, gameId }: Props): JSX.Element {
  const [settings, setSettings] = useState<AgentSettings>(() => loadAgentSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [lines, setLines] = useState<Line[]>([
    { kind: 'assistant', text: 'Hi, I\'m a platform agent. Ask me about the game, or tell me what to do in the session.' },
  ]);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string>('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const configured = Boolean(settings.token.trim());
  const pill = useMemo(() => {
    if (!configured) return { text: 'agent · needs token', cls: 'warn' };
    return { text: settings.model || 'gateway default', cls: 'ok' };
  }, [configured, settings.model]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [lines]);

  // Discover models once a token is present.
  useEffect(() => {
    if (!configured) {
      setModels([]);
      return;
    }
    const ctrl = new AbortController();
    void fetch(`${agentBaseUrl(settings)}/v1/models`, {
      headers: { authorization: `Bearer ${settings.token.trim()}` },
      signal: ctrl.signal,
    })
      .then((r) => (r.ok ? (r.json() as Promise<{ data?: { id: string }[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((body) => setModels((body.data ?? []).map((m) => m.id)))
      .catch(() => setModels([]));
    return () => ctrl.abort();
  }, [configured, settings]);

  function persist(next: AgentSettings) {
    setSettings(next);
    saveAgentSettings(next);
  }

  async function send(text: string) {
    const msg = text.trim();
    if (!msg || busy || !configured) return;
    setInput('');
    setLines((l) => [...l, { kind: 'user', text: msg }]);
    setBusy(true);
    setStatus('thinking…');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt(sessionId, gameId) },
      ...history,
      { role: 'user', content: msg },
    ];
    try {
      const res = await fetch(`${agentBaseUrl(settings)}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${settings.token.trim()}` },
        body: JSON.stringify({
          model: settings.model.trim() || undefined,
          messages,
          stream: false,
        }),
        signal: ctrl.signal,
      });
      const body = (await res.json()) as {
        choices?: { message?: { content?: string | null } }[];
        error?: { message?: string };
        play_platform?: { tools_executed?: { tool: string; ok: boolean }[]; unhandled_tool_calls?: string[] };
      };
      if (!res.ok) {
        throw new Error(body.error?.message ?? `request failed (${res.status})`);
      }
      const executed = body.play_platform?.tools_executed ?? [];
      for (const call of executed) {
        setLines((l) => [...l, { kind: call.ok ? 'tool' : 'error', text: `${call.ok ? '✓' : '✗'} ${call.tool}` }]);
      }
      const unhandled = body.play_platform?.unhandled_tool_calls ?? [];
      if (unhandled.length) {
        setLines((l) => [...l, { kind: 'tool', text: `→ left for the client: ${unhandled.join(', ')}` }]);
      }
      const answer = body.choices?.[0]?.message?.content?.trim();
      if (answer) setLines((l) => [...l, { kind: 'assistant', text: answer }]);
      // Keep the conversation, minus the system prompt, for the next turn.
      const nextHistory: ChatMessage[] = [
        ...history,
        { role: 'user', content: msg },
        { role: 'assistant', content: answer ?? '' },
      ];
      setHistory(nextHistory);
      setStatus('');
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setStatus('cancelled');
      } else {
        setLines((l) => [...l, { kind: 'error', text: (err as Error).message }]);
        setStatus('');
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  return (
    <div style={styles.panel} data-agent-panel="">
      <div style={styles.head}>
        <strong style={{ fontSize: 13 }}>Agent</strong>
        <span style={{ ...styles.pill, color: pill.cls === 'ok' ? 'var(--accent)' : 'var(--warn)' }} title="Gateway model">
          {pill.text}
        </span>
        <button type="button" style={styles.iconBtn} onClick={() => setSettingsOpen((v) => !v)} title="Agent settings" aria-expanded={settingsOpen}>
          ⚙
        </button>
      </div>

      {settingsOpen && (
        <div style={styles.settings}>
          <label style={styles.label}>
            Gateway token
            <input
              type="password"
              value={settings.token}
              onChange={(e) => persist({ ...settings, token: e.target.value })}
              placeholder="Platform bearer token"
              style={styles.input}
              autoComplete="off"
            />
          </label>
          <label style={styles.label}>
            Model
            {models.length > 0 ? (
              <select value={settings.model} onChange={(e) => persist({ ...settings, model: e.target.value })} style={styles.input}>
                <option value="">gateway default</option>
                {models.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={settings.model}
                onChange={(e) => persist({ ...settings, model: e.target.value })}
                placeholder="gateway default"
                style={styles.input}
              />
            )}
          </label>
          <label style={styles.label}>
            Gateway base URL
            <input
              type="text"
              value={settings.baseUrl}
              onChange={(e) => persist({ ...settings, baseUrl: e.target.value })}
              placeholder="same origin"
              style={styles.input}
            />
          </label>
          <p style={styles.hint}>
            The token is the platform bearer (GATEWAY_API_TOKEN, or the operator credential for admin and DM tools). It stays in this tab only.
          </p>
        </div>
      )}

      <div style={styles.log}>
        {lines.map((line, i) => (
          <div
            key={i}
            style={{
              ...styles.line,
              color: line.kind === 'error' ? 'var(--warn)' : line.kind === 'tool' ? 'var(--muted)' : 'var(--text)',
              fontStyle: line.kind === 'tool' ? 'italic' : 'normal',
              fontSize: line.kind === 'tool' ? 12 : 13,
            }}
          >
            {line.text}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {!configured && (
        <div style={styles.suggestions}>
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" style={styles.suggestion} onClick={() => setSettingsOpen(true)}>
              {s}
            </button>
          ))}
          <p style={styles.hint}>Add the platform bearer token in ⚙ to start chatting.</p>
        </div>
      )}

      <form
        style={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={configured ? 'Ask the agent…' : 'Token required'}
          disabled={!configured || busy}
          style={styles.input}
          aria-label="Agent message"
        />
        {busy ? (
          <button type="button" style={styles.sendBtn} onClick={() => abortRef.current?.abort()} title="Cancel">
            ■
          </button>
        ) : (
          <button type="submit" style={styles.sendBtn} disabled={!configured || !input.trim()} title="Send">
            ➤
          </button>
        )}
      </form>
      {status && <p style={styles.hint}>{status}</p>}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  panel: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    background: 'var(--panel)',
    border: '1px solid var(--line)',
    borderRadius: 8,
    padding: 10,
    minHeight: 0,
  },
  head: { display: 'flex', alignItems: 'center', gap: 8 },
  pill: { fontSize: 11, marginLeft: 'auto', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 140 },
  iconBtn: { background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, padding: '2px 4px', color: 'var(--muted)' },
  settings: { display: 'flex', flexDirection: 'column', gap: 6, borderBottom: '1px solid var(--line)', paddingBottom: 8 },
  label: { display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11, color: 'var(--muted)' },
  input: { font: 'inherit', fontSize: 13, padding: '6px 8px', background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 6, width: '100%' },
  hint: { margin: 0, fontSize: 11, color: 'var(--muted)', lineHeight: 1.4 },
  log: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    overflowY: 'auto',
    minHeight: 120,
    maxHeight: 260,
    padding: '4px 2px',
  },
  line: { overflowWrap: 'anywhere', lineHeight: 1.4 },
  suggestions: { display: 'flex', flexDirection: 'column', gap: 4 },
  suggestion: {
    font: 'inherit',
    fontSize: 12,
    textAlign: 'left',
    padding: '6px 8px',
    background: 'var(--bg)',
    color: 'var(--text)',
    border: '1px solid var(--line)',
    borderRadius: 6,
    cursor: 'pointer',
  },
  form: { display: 'flex', gap: 6 },
  sendBtn: {
    font: 'inherit',
    fontSize: 14,
    padding: '6px 10px',
    background: 'var(--bg)',
    color: 'var(--text)',
    border: '1px solid var(--line)',
    borderRadius: 6,
    cursor: 'pointer',
  },
};