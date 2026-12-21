import type { Persona, PluginManifest } from '@play-platform/contracts';
import { PersonaAvatar } from './PersonaAvatar.js';
import { helpFor, type GameHelp } from './game-help.js';

interface HomeScreenProps {
  persona: Persona | null;
  games: PluginManifest[];
  error?: string;
  /** Start a session in the chosen game. */
  onPick(gameId: string): void;
  onChangeIdentity(): void;
}

/** Fallback copy for catalog entries without title/description. */
function titleFor(manifest: PluginManifest): string {
  return manifest.title ?? manifest.id.split('.').slice(-1)[0] ?? manifest.id;
}

function descriptionFor(manifest: PluginManifest): string {
  if (manifest.description) return manifest.description;
  return `${manifest.players.max} players · ${manifest.capabilities.rendering.join(', ')} rendering.`;
}

/** Collapsible how-to-play guide under a game card. */
function GameHelpDisclosure({ help }: { help: GameHelp | undefined }): JSX.Element | null {
  if (!help) return null;
  return (
    <details style={styles.helpBox}>
      <summary style={styles.helpSummary}>How to play</summary>
      <div style={styles.helpBody}>
        <p style={styles.helpGoal}>{help.goal}</p>
        <ol style={styles.helpList}>
          {help.steps.map((step, i) => <li key={i}>{step}</li>)}
        </ol>
        {help.controls && help.controls.length > 0 && (
          <>
            <p style={styles.helpLabel}>Controls</p>
            <ul style={styles.helpList}>
              {help.controls.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          </>
        )}
        {help.tips && help.tips.length > 0 && (
          <>
            <p style={styles.helpLabel}>Good to know</p>
            <ul style={styles.helpList}>
              {help.tips.map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          </>
        )}
      </div>
    </details>
  );
}

/**
 * Home screen: the game catalog as selectable cards. Shown after login (and
 * after a session ends), before the Create-a-Session flow.
 */
export function HomeScreen({ persona, games, error, onPick, onChangeIdentity }: HomeScreenProps): JSX.Element {
  return (
    <main style={styles.center}>
      <div style={styles.wrap}>
        <header style={styles.header}>
          <div>
            <h1 style={styles.h1}>Play Platform</h1>
            <p style={styles.muted}>Pick a game to start a session. Voice, games and agents share one room.</p>
          </div>
          {persona && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <PersonaAvatar persona={persona} size={30} />
              <span style={{ fontSize: 13 }}>{persona.displayName}</span>
              <button type="button" onClick={onChangeIdentity} title="Change identity" style={{ fontSize: 12 }}>
                Change
              </button>
            </div>
          )}
        </header>

        <div style={styles.grid}>
          {games.length === 0 && <p style={styles.muted}>Loading games…</p>}
          {games.map((g) => (
            <div key={g.id} style={styles.gameCardWrap}>
              <button data-game-card={g.id} type="button" style={styles.gameCard} onClick={() => onPick(g.id)} title={`Start a session in ${titleFor(g)}`}>
                <span style={styles.gameTitle}>{titleFor(g)}</span>
                <span style={styles.gameDesc}>{descriptionFor(g)}</span>
                <span style={styles.gameMeta}>
                  {g.players.min}-{g.players.max} players · v{g.version}
                </span>
              </button>
              <GameHelpDisclosure help={helpFor(g.id)} />
            </div>
          ))}
        </div>

        {error && <p style={styles.error}>{error}</p>}
      </div>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  center: { flex: 1, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '48px 24px' },
  wrap: { width: '100%', maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 20 },
  header: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 },
  h1: { margin: 0, fontSize: 26 },
  muted: { color: 'var(--muted)', margin: '6px 0 0', fontSize: 14 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 },
  gameCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    textAlign: 'left',
    background: 'var(--panel)',
    border: '1px solid var(--line)',
    borderRadius: 8,
    padding: 16,
    cursor: 'pointer',
  },
  gameTitle: { fontSize: 16, fontWeight: 600 },
  gameDesc: { fontSize: 13, color: 'var(--muted)', lineHeight: 1.4 },
  gameMeta: { fontSize: 12, color: 'var(--muted)' },
  gameCardWrap: { display: 'flex', flexDirection: 'column', gap: 0 },
  helpBox: {
    border: '1px solid var(--line)', borderRadius: '0 0 8px 8px', marginTop: -8,
    background: 'var(--panel)', fontSize: 13,
  },
  helpSummary: {
    cursor: 'pointer', padding: '6px 16px', color: 'var(--muted)', fontSize: 12,
    userSelect: 'none',
  },
  helpBody: { padding: '0 16px 12px', display: 'flex', flexDirection: 'column', gap: 6 },
  helpGoal: { margin: 0, fontSize: 13, lineHeight: 1.4 },
  helpLabel: { margin: '4px 0 0', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' },
  helpList: { margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.45 },
  error: { color: '#f87171', margin: 0, fontSize: 14 },
};