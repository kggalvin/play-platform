import type { GameMedia, GameMediaTrack } from '@play-platform/contracts';

export class SessionGameMedia implements GameMedia {
  private audioLeases = new Set<object>();
  private audioListeners = new Set<() => void>();
  audioSuppressed(): boolean { return this.audioLeases.size > 0; }
  onAudioChange(listener: () => void): () => void {
    this.audioListeners.add(listener);
    return () => this.audioListeners.delete(listener);
  }
  claimAudioPlayback(): () => void {
    const lease = {};
    this.audioLeases.add(lease);
    for (const listener of this.audioListeners) listener();
    return () => {
      if (!this.audioLeases.delete(lease)) return;
      for (const listener of this.audioListeners) listener();
    };
  }
  private current: readonly GameMediaTrack[] = [];
  private listeners = new Set<() => void>();
  tracks(): readonly GameMediaTrack[] { return this.current; }
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  update(tracks: readonly GameMediaTrack[]): void {
    this.current = Object.freeze(tracks.map(track => Object.freeze({ ...track })));
    for (const listener of this.listeners) listener();
  }
}