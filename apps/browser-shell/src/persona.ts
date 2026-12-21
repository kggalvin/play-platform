/**
 * Persona helpers for the login screen: emoji shortcode rendering, image
 * resize-to-dataURL, and localStorage persistence so returning users keep
 * their identity across sessions.
 */
import type { Persona } from '@play-platform/contracts';

const STORAGE_KEY = 'play-platform.persona.v1';

/** A small curated emoji set; anything else falls back to initials. */
export const EMOJI_CHOICES = ['🦊', '🐺', '🐸', '🐙', '🦉', '🐝', '🦁', '🐬', '🦖', '🐧', '🦜', '🐼', '🌵', '🍄', '⭐', '🔥'];

export function loadStoredPersona(): Persona | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Persona;
    if (typeof parsed?.displayName === 'string' && typeof parsed?.icon === 'string') return parsed;
    return null;
  } catch {
    return null;
  }
}

export function storePersona(persona: Persona): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persona));
  } catch {
    // Storage can be unavailable (private mode); persona still works per-session.
  }
}

/** Deterministic pastel color from a display name (avatar background). */
export function nameColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360} 55% 38%)`;
}

/** Initials fallback when no icon is chosen. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]![0] ?? '';
  const second = parts.length > 1 ? parts[parts.length - 1]![0] ?? '' : '';
  return (first + second).toUpperCase();
}

/**
 * Read a user-picked image file and resize it to a <=128px square data URL,
 * centered-cropped. Keeps payloads inside the persona size cap.
 */
export function fileToPersonaIcon(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose an image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode the image.'));
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const g = canvas.getContext('2d');
        if (!g) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        g.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}