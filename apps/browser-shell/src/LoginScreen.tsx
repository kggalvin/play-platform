import { useRef, useState } from 'react';
import type { Persona } from '@play-platform/contracts';
import { PERSONA_MAX_NAME } from '@play-platform/contracts';
import { EMOJI_CHOICES, fileToPersonaIcon, initials, loadStoredPersona, nameColor, storePersona } from './persona.js';

interface LoginScreenProps {
  /** Called with the validated persona when the user continues. */
  onSubmit(persona: Persona): void;
  initialError?: string;
}

/**
 * Login screen: identify yourself with a display name + icon (emoji, upload,
 * or initials fallback) before joining or creating a session. The persona is
 * stored locally so returning browsers keep it.
 */
export function LoginScreen({ onSubmit, initialError }: LoginScreenProps): JSX.Element {
  const stored = loadStoredPersona();
  const [name, setName] = useState(stored?.displayName ?? '');
  const [icon, setIcon] = useState<string>(stored?.icon ?? '');
  const [error, setError] = useState(initialError ?? '');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const previewName = name.trim() || '?';

  const pickFile = async (file: File): Promise<void> => {
    try {
      setIcon(await fileToPersonaIcon(file));
      setError('');
    } catch (err) {
      setError(String(err instanceof Error ? err.message : err));
    }
  };

  const submit = (): void => {
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > PERSONA_MAX_NAME) {
      setError(`Please enter a name (1-${PERSONA_MAX_NAME} characters).`);
      return;
    }
    if (icon.length > 8 * 1024) {
      setError('Image is too large; pick a smaller one.');
      return;
    }
    const persona: Persona = { displayName: trimmed, icon };
    storePersona(persona);
    onSubmit(persona);
  };

  return (
    <main style={styles.center}>
      <div style={styles.card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: nameColor(previewName),
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              fontSize: 24,
              flexShrink: 0,
            }}
          >
            {icon.startsWith('data:image/') ? (
              <img src={icon} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              icon || initials(previewName)
            )}
          </span>
          <div>
            <h1 style={styles.h1}>Who's playing?</h1>
            <p style={styles.muted}>Pick a name and icon. Shown to everyone in the session.</p>
          </div>
        </div>

        <label style={styles.label} htmlFor="persona-name">
          Display name
        </label>
        <input
          id="persona-name"
          value={name}
          maxLength={PERSONA_MAX_NAME}
          placeholder="e.g. FoxCommuter"
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          autoFocus
        />

        <span style={styles.label}>Icon</span>
        <div style={styles.emojiRow}>
          {EMOJI_CHOICES.map((e) => (
            <button
              key={e}
              type="button"
              aria-label={`emoji ${e}`}
              onClick={() => {
                setIcon(icon === e ? '' : e);
                setError('');
              }}
              style={{
                ...styles.emojiBtn,
                ...(icon === e ? styles.emojiSelected : {}),
                fontSize: 20,
                padding: 4,
                lineHeight: 1,
              }}
            >
              {e}
            </button>
          ))}
          <button type="button" onClick={() => fileRef.current?.click()} title="Upload an image" style={{ fontSize: 13 }}>
            Upload…
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void pickFile(f);
              e.target.value = '';
            }}
          />
          {icon && !icon.startsWith('data:') && (
            <button type="button" onClick={() => setIcon('')} title="Clear icon" aria-label="Clear icon" style={{ fontSize: 13 }}>
              Clear
            </button>
          )}
          {icon.startsWith('data:') && (
            <button type="button" onClick={() => setIcon('')} title="Remove uploaded image" aria-label="Remove uploaded image" style={{ fontSize: 13 }}>
              Remove
            </button>
          )}
        </div>

        <button className="primary" onClick={submit}>
          Continue
        </button>
        {error && <p style={styles.error}>{error}</p>}
      </div>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  center: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 8, padding: 28, maxWidth: 460, width: '100%', display: 'flex', flexDirection: 'column', gap: 10 },
  h1: { margin: 0, fontSize: 22 },
  muted: { color: 'var(--muted)', margin: '4px 0 0', fontSize: 13 },
  label: { fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--muted)', marginTop: 6 },
  emojiRow: { display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' },
  emojiBtn: { background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 6, cursor: 'pointer' },
  emojiSelected: { borderColor: 'var(--accent)', background: 'var(--panel)' },
  error: { color: '#f87171', margin: 0, fontSize: 13 },
};