import type { Persona, PluginManifest } from '@play-platform/contracts';
import { PersonaAvatar } from './PersonaAvatar.js';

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
            <button key={g.id} data-game-card={g.id} type="button" style={styles.gameCard} onClick={() => onPick(g.id)} title={`Start a session in ${titleFor(g)}`}>
              <span style={styles.gameTitle}>{titleFor(g)}</span>
              <span style={styles.gameDesc}>{descriptionFor(g)}</span>
              <span style={styles.gameMeta}>
                {g.players.min}-{g.players.max} players · v{g.version}
              </span>
            </button>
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
  error: { color: '#f87171', margin: 0, fontSize: 14 },
};