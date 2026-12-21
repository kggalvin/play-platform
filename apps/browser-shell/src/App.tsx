import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { Envelope, Persona, PluginManifest } from '@play-platform/contracts';
import { AuthoritativeActionBridge, LoopbackTransport, PluginHost, gameClientUrl, type GamePlugin } from '@play-platform/game-sdk';
import { HomeScreen } from './HomeScreen.js';
import { AgentChatPanel } from './AgentChatPanel.js';
import { SessionMedia } from './SessionMedia.js';
import { SessionGameMedia } from './game-media.js';
import { LoginScreen } from './LoginScreen.js';
import { PersonaAvatar } from './PersonaAvatar.js';
import { loadStoredPersona } from './persona.js';
import { SessionClient, type SessionEvent, type SessionJoinedInfo } from './session-client.js';

// Served behind Traefik under a path prefix (/play-platform in production,
// root in dev). Derive the prefix from the injected Vite base so all
// API/WS URLs resolve correctly in both modes.
const BASE = import.meta.env.BASE_URL.replace(/\/+$/, '');
const WS_URL = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}${BASE}/ws`;
const apiUrl = (path: string): string => `${BASE}${path}`;

type Phase = 'login' | 'landing' | 'home' | 'joining' | 'in-session';

interface CreateResponse {
  sessionId: string;
  mediaRoomId: string;
  gameInstanceId: string;
  hostToken: string;
  inviteToken: string;
  joinUrl: string;
}

export function App(): JSX.Element {
  // Login first: a stored persona skips straight to the game home screen.
  const [phase, setPhase] = useState<Phase>(() => (loadStoredPersona() ? 'home' : 'login'));
  const [error, setError] = useState('');
  const [persona, setPersona] = useState<Persona | null>(() => loadStoredPersona());
  const [session, setSession] = useState<SessionJoinedInfo | null>(null);
  const [joinUrl, setJoinUrl] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [games, setGames] = useState<PluginManifest[]>([]);
  const [online, setOnline] = useState(false);
  const [participants, setParticipants] = useState<{ participantId: string; role: string; kind: string; persona?: Persona }[]>([]);
  const [statusLine, setStatusLine] = useState('');

  const clientRef = useRef<SessionClient | null>(null);
  const [gameMedia] = useState(() => new SessionGameMedia());
  const hostRef = useRef<PluginHost | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const gamesRef = useRef<PluginManifest[]>([]);
  gamesRef.current = games;

  const params = new URLSearchParams(location.search);
  const urlSession = params.get('sessionId') ?? '';
  const urlInvite = params.get('invite') ?? '';

  useEffect(() => {
    void fetch(apiUrl('/api/games'))
      .then((r) => r.json() as Promise<PluginManifest[]>)
      .then(setGames)
      .catch(() => setGames([]));
  }, []);

  /** Load a game plugin into the viewport; tears down the previous one. */
  const loadPlugin = useCallback(async (manifest: PluginManifest, client: SessionClient): Promise<void> => {
    if (hostRef.current) {
      await hostRef.current.stop('switch'); // idempotent dispose; media untouched
      hostRef.current = null;
    }
    if (!mountRef.current) return;
    const instanceId = client.currentGameInstanceId();
    mountRef.current.innerHTML = '';

    const transport = new LoopbackTransport(async (env) => {
      const actionId = (env.payload as { actionId: string }).actionId;
      return new Promise<Envelope>((resolve) => {
        const off = client.on((e) => {
          if (e.kind === 'receipt' && e.actionId === actionId) {
            off();
            resolve({
              protocol: 'play.session',
              protocolVersion: '0.1.0',
              type: 'game.action.receipt',
              messageId: 'msg_bridge',
              sessionId: client.sessionIdOf(),
              payload: {
                actionId: e.actionId,
                status: e.status,
                ...(e.revision !== undefined ? { revision: e.revision } : {}),
                ...(e.error ? { error: e.error } : {}),
                gameInstanceId: client.currentGameInstanceId(),
              },
            });
          }
        });
        const action = env.payload as { type: string; payload: unknown; expectedRevision?: number };
        client.submitAction(actionId, action.type, action.payload, action.expectedRevision);
      });
    });
    const bridge = new AuthoritativeActionBridge(client.sessionIdOf(), client.currentGameInstanceId(), transport);
    const host = new PluginHost(client.sessionIdOf(), () => instanceId, mountRef.current, bridge,
      { participantId: client.participantId, role: client.role, media: gameMedia });
    if (client.latestSnapshot?.gameInstanceId === instanceId) host.latestSnapshot = client.latestSnapshot;

    const offEvent = client.on((e) => {
      if (e.kind === 'snapshot' || e.kind === 'delta') {
        const snap =
          e.kind === 'snapshot'
            ? e.snapshot
            : { gameInstanceId: e.gameInstanceId, revision: e.toRevision, state: e.delta, serverTime: new Date().toISOString() };
        if (snap.gameInstanceId !== instanceId) return;
        host.latestSnapshot = snap;
        host.pushSnapshot(snap);
      }
    });
    hostRef.current = host;
    host.addCleanup(offEvent);

    const entrypoint = gameClientUrl(manifest, document.baseURI);
    const mod = (await import(/* @vite-ignore */ entrypoint)) as { create?: () => GamePlugin } & GamePlugin;
    const plugin: GamePlugin = typeof mod.create === 'function' ? mod.create() : mod;
    await host.load(plugin, manifest);
  }, []);

  const handleEvent = useCallback(
    (e: SessionEvent, client: SessionClient): void => {
      switch (e.kind) {
        case 'joined':
          setSession(e.info);
          setPhase('in-session');
          break;
        case 'participants':
          setParticipants(e.participants as { participantId: string; role: string; kind: string; persona?: Persona }[]);
          break;
        case 'snapshot':
          setStatusLine(`rev ${e.snapshot.revision}`);
          break;
        case 'delta':
          setStatusLine(`rev ${e.toRevision}`);
          break;
        case 'switchPrepare':
          setStatusLine(`switching to ${e.targetGameId} (epoch ${e.epoch})`);
          break;
        case 'switchCommit': {
          setStatusLine(`switched @ rev ${e.revision}`);
          // Reload the plugin for the newly committed instance: ask the
          // session service which game is now active, then load its manifest.
          void (async () => {
            try {
              const res = await fetch(apiUrl(`/api/session/${encodeURIComponent(client.sessionIdOf())}`));
              if (!res.ok) return;
              const info = (await res.json()) as { currentGameId: string };
              const target = gamesRef.current.find((g) => g.id === info.currentGameId);
              if (target) await loadPlugin(target, client);
            } catch {
              // Plugin reload is best-effort; the WS fanout keeps state flowing.
            }
          })();
          break;
        }
        case 'switchAbort':
          setStatusLine(`switch aborted: ${e.reason}`);
          break;
        case 'receipt':
          if (e.status === 'rejected') setStatusLine(`action rejected: ${e.error?.code ?? '?'}`);
          break;
        case 'error':
          if (e.fatal) {
            setError(`Session ended or expired (${e.code}). Create a new session.`);
            setPhase('home');
          } else {
            setStatusLine(`error: ${e.code}`);
          }
          break;
        case 'status':
          setOnline(e.online);
          break;
      }
    },
    [loadPlugin],
  );

  const startClient = useCallback(
    (sessionId: string, token: string): void => {
      const client = new SessionClient(WS_URL);
      clientRef.current = client;
      client.on((e) => handleEvent(e, client));
      client.join(sessionId, token, persona ?? undefined);
    },
    [handleEvent, persona],
  );

  /** Login submit: remember the persona, then run the pending action. */
  const handleLogin = useCallback(
    (p: Persona): void => {
      setPersona(p);
      setError('');
      if (urlSession && urlInvite) {
        void joinWithInvite(p);
      } else {
        setPhase('home');
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [urlSession, urlInvite],
  );

  useEffect(() => {
    if (phase === 'in-session' && session && clientRef.current) {
      void loadPlugin(session.gameManifest, clientRef.current).catch(error => setStatusLine(String(error)));
    }
  }, [phase, session, loadPlugin]);

  const createAndJoin = useCallback(async (gameId?: string): Promise<void> => {
    setError('');
    setPhase('joining');
    try {
      const res = await fetch(apiUrl('/api/session'), {
        method: 'POST',
        ...(gameId ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ gameId }) } : {}),
      });
      if (!res.ok) throw new Error(`create failed: ${res.status}`);
      const body = (await res.json()) as CreateResponse;
      setJoinUrl(body.joinUrl);
      void QRCode.toDataURL(body.joinUrl, { width: 220 }).then(setQrDataUrl);
      startClient(body.sessionId, body.hostToken);
    } catch (err) {
      setError(String(err));
      setPhase('home');
    }
  }, [startClient]);

  const joinWithInvite = useCallback(
    async (p?: Persona | null): Promise<void> => {
      if (!urlSession || !urlInvite) {
        setError('Missing sessionId or invite in URL.');
        setPhase('home');
        return;
      }
      const usePersona = p ?? persona;
      if (!usePersona) {
        // No stored identity: the login screen collects one first.
        setPhase('login');
        return;
      }
      setError('');
      setPhase('joining');
      try {
        const res = await fetch(apiUrl(`/api/session/${encodeURIComponent(urlSession)}/join`), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ inviteToken: urlInvite, persona: usePersona }),
        });
        if (!res.ok) {
          const detail = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(detail?.error ? `join failed: ${detail.error}` : `join failed: ${res.status}`);
        }
        const body = (await res.json()) as { token: string };
        startClient(urlSession, body.token);
      } catch (err) {
        setError(String(err));
        setPhase(loadStoredPersona() ? 'home' : 'login');
      }
    },
    [startClient, persona, urlInvite, urlSession],
  );

  // Auto-join when the URL carries an invite (WEB-001: two browsers, one URL).
  const autoJoined = useRef(false);
  useEffect(() => {
    if (urlSession && urlInvite && !autoJoined.current) {
      autoJoined.current = true;
      void joinWithInvite();
    }
  }, [urlSession, urlInvite, joinWithInvite]);

  useEffect(
    () => () => {
      clientRef.current?.close();
      void hostRef.current?.dispose();
    },
    [],
  );


  if (phase === 'login') {
    return <LoginScreen onSubmit={handleLogin} initialError={error} />;
  }

  if (phase === 'home') {
    return <HomeScreen persona={persona} games={games} error={error} onPick={(id) => void createAndJoin(id)} onChangeIdentity={() => setPhase('login')} />;
  }

  if (phase !== 'in-session' || !session) {
    return (
      <main style={styles.center}>
        <div style={styles.card}>
          <h1 style={styles.h1}>Play Platform</h1>
          <p style={styles.muted}>Browser-native multiplayer sessions: voice, games and agents in one room.</p>
          {persona && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'center' }}>
              <PersonaAvatar persona={persona} size={32} />
              <span style={{ fontSize: 14 }}>{persona.displayName}</span>
              <button type="button" onClick={() => setPhase('login')} title="Change identity" style={{ fontSize: 12 }}>
                Change
              </button>
            </div>
          )}
          {phase === 'joining' && joinUrl && (
            <>
              <p style={styles.muted}>Share this link or QR code:</p>
              <code style={styles.link}>{joinUrl}</code>
              {qrDataUrl && <img src={qrDataUrl} alt="join QR" style={{ borderRadius: 8, marginTop: 12 }} />}
            </>
          )}
          {error && <p style={styles.error}>{error}</p>}
          <button type="button" onClick={() => setPhase('home')} style={{ fontSize: 13 }}>
            Back to games
          </button>
        </div>
      </main>
    );
  }


  return (
    <div style={styles.shell}>
      <header style={styles.header}>
        <strong>Play Platform</strong>
        <span style={{ ...styles.muted, marginLeft: 12 }}>{session.mediaRoomId}</span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ color: online ? 'var(--accent)' : 'var(--warn)', fontSize: 13 }} title={online ? 'Connected' : 'Disconnected'}>
            {online ? '● live' : '○ offline'}
          </span>
          <select
            disabled={!online || games.length < 2}
            defaultValue=""
            aria-label="Switch game"
            onChange={(e) => {
              if (e.target.value) clientRef.current?.requestSwitch(e.target.value);
              e.target.value = '';
            }}
            style={{ padding: '6px 8px' }}
          >
            <option value="" disabled>
              Switch game…
            </option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.id}
              </option>
            ))}
          </select>
        </span>
      </header>
      <div style={styles.body}>
        <aside style={styles.side}>
          <h3 style={styles.sideH}>People</h3>
          <ul style={styles.list}>
            {participants.map((p) => (
              <li key={p.participantId} style={{ ...styles.listItem, display: 'flex', alignItems: 'center', gap: 8 }}>
                <PersonaAvatar persona={p.persona} size={24} title={p.persona?.displayName ?? p.participantId} />
                <span>
                  {p.persona?.displayName ?? `${p.participantId.slice(0, 10)}…`}{' '}
                  <em style={styles.muted}>
                    ({p.role}
                    {p.kind === 'agent' ? ', agent' : ''})
                  </em>
                </span>
              </li>
            ))}
          </ul>
          <h3 style={styles.sideH}>Media</h3>
          <SessionMedia url={session.mediaUrl} token={session.mediaToken} participants={participants} gameMedia={gameMedia} />
          <p style={styles.muted}>Status: {statusLine || '—'}</p>
          <AgentChatPanel
            sessionId={clientRef.current?.sessionIdOf() ?? ''}
            gameId={session.gameManifest.id}
          />
        </aside>
        <section style={styles.gamePane}>
          <div ref={mountRef} style={styles.gameMount} data-testid="game-mount" />
        </section>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  center: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 8, padding: 32, maxWidth: 440, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14 },
  h1: { margin: 0, fontSize: 26 },
  muted: { color: 'var(--muted)', margin: 0, fontSize: 14 },
  error: { color: '#f87171', margin: 0, fontSize: 14 },
  link: { fontSize: 12, wordBreak: 'break-all', background: 'var(--bg)', padding: 8, borderRadius: 6 },
  shell: { display: 'flex', flexDirection: 'column', height: '100vh' },
  header: { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '10px 16px', borderBottom: '1px solid var(--line)', background: 'var(--panel)', overflowWrap: 'anywhere' },
  body: { flex: 1, display: 'flex', flexWrap: 'wrap', minHeight: 0, overflow: 'auto' },
  side: { flex: '1 1 180px', maxWidth: 240, minWidth: 0, borderRight: '1px solid var(--line)', padding: 14, display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--panel)' },
  sideH: { margin: '8px 0 0', fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--muted)' },
  list: { listStyle: 'none', margin: 0, padding: 0, fontSize: 13 },
  listItem: { padding: '4px 0', borderBottom: '1px solid var(--line)' },
  gamePane: { flex: '4 1 300px', minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 },
  gameMount: { display: 'flex', width: '100%', minWidth: 0, alignItems: 'center', justifyContent: 'center' },
};