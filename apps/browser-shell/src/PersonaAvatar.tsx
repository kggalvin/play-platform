import type { Persona } from '@play-platform/contracts';
import { initials, nameColor } from './persona.js';

/** Renders a persona icon: image data URL, emoji, or initials fallback. */
export function PersonaAvatar({ persona, size = 28, title }: { persona?: Persona; size?: number; title?: string }): JSX.Element {
  const name = persona?.displayName ?? '?';
  const icon = persona?.icon ?? '';
  const style: React.CSSProperties = {
    width: size,
    height: size,
    borderRadius: '50%',
    background: nameColor(name),
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    fontSize: size * 0.42,
    flexShrink: 0,
  };
  if (icon.startsWith('data:image/')) {
    return (
      <span style={style} title={title ?? name}>
        <img src={icon} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </span>
    );
  }
  return (
    <span style={style} title={title ?? name}>
      {icon || initials(name)}
    </span>
  );
}