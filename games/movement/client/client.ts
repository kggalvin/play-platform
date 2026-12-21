/**
 * Movement arena canvas2d client plugin (SDK-001 lifecycle, canvas2d
 * rendering adapter). Authoritative-ws transport only: all state changes go
 * through the runtime; snapshots drive rendering.
 */
import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';

interface MovementSnapshot {
  bounds: { width: number; height: number };
  players: Record<string, { x: number; y: number }>;
  seed: string;
}

const CELL = 48;
const COLORS = ['#2dd4a7', '#f59e0b', '#60a5fa', '#f472b6', '#a3e635', '#e879f9', '#fb923c', '#34d399'];

export class MovementClient implements GamePlugin {
  private ctx?: GameContext;
  private canvas?: HTMLCanvasElement;
  private unsubscribe?: () => void;
  private disposed = false;
  private localColorIndex = 0;

  async initialize(ctx: GameContext): Promise<void> {
    this.ctx = ctx;
    const canvas = document.createElement('canvas');
    canvas.width = 10 * CELL;
    canvas.height = 10 * CELL;
    canvas.style.display = 'block';
    canvas.style.background = '#101418';
    canvas.style.borderRadius = '6px';
    ctx.mountElement.appendChild(canvas);
    this.canvas = canvas;

    this.unsubscribe = ctx.onSnapshot((s) => this.render(s));
    const snap = await ctx.getSnapshot();
    this.render(snap);

    // Keyboard movement: one action per keypress, serialized by the runtime.
    window.addEventListener('keydown', this.onKey);
  }

  private onKey = (e: KeyboardEvent): void => {
    if (this.disposed || !this.ctx) return;
    const map: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      w: [0, -1],
      s: [0, 1],
      a: [-1, 0],
      d: [1, 0],
    };
    const step = map[e.key];
    if (!step) return;
    e.preventDefault();
    void this.ctx.submitAction({
      actionId: `act_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
      type: 'move',
      payload: { dx: step[0], dy: step[1] },
    });
  };

  async start(): Promise<void> {}
  async pause(): Promise<void> {}
  async resume(): Promise<void> {}

  async stop(): Promise<void> {
    window.removeEventListener('keydown', this.onKey);
  }

  /** Idempotent: releases canvas, listeners and the snapshot subscription. */
  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('keydown', this.onKey);
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.canvas?.remove();
    this.canvas = undefined;
    this.ctx = undefined;
  }

  private render(s: GameSnapshot): void {
    if (!this.canvas || this.disposed) return;
    const g = this.canvas.getContext('2d');
    if (!g) return;
    const snap = s.state as MovementSnapshot;
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.strokeStyle = '#1f2937';
    for (let i = 0; i <= 10; i++) {
      g.beginPath();
      g.moveTo(i * CELL, 0);
      g.lineTo(i * CELL, this.canvas.height);
      g.stroke();
      g.beginPath();
      g.moveTo(0, i * CELL);
      g.lineTo(this.canvas.width, i * CELL);
      g.stroke();
    }
    const ids = Object.keys(snap.players);
    ids.forEach((id, i) => {
      const p = snap.players[id]!;
      g.fillStyle = COLORS[(i + this.localColorIndex) % COLORS.length]!;
      g.beginPath();
      g.arc(p.x * CELL + CELL / 2, p.y * CELL + CELL / 2, CELL / 3, 0, Math.PI * 2);
      g.fill();
    });
  }
}

// Browser entrypoint shape expected by the shell loader.
export function create(): GamePlugin {
  return new MovementClient();
}