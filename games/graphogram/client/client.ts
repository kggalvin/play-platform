import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { GraphogramState } from '../src/index.js';

export function create(): GamePlugin {
  let context: GameContext | undefined;
  let root: HTMLDivElement | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let targets: HTMLSelectElement | undefined;
  let status: HTMLOutputElement | undefined;
  let unsubscribe: (() => void) | undefined;
  let active = false;
  let disposed = false;
  let revision = 0;
  let playerIds = '';

  function render(snapshot: GameSnapshot): void {
    if (disposed || snapshot.gameInstanceId !== context?.gameInstanceId) return;
    revision = snapshot.revision;
    const state = snapshot.state as GraphogramState | null;
    const graphics = canvas?.getContext('2d');
    if (!graphics || !canvas) return;
    graphics.fillStyle = '#101418';
    graphics.fillRect(0, 0, 520, 520);
    graphics.strokeStyle = '#334349';
    graphics.beginPath();
    graphics.arc(260, 260, 184, 0, Math.PI * 2);
    graphics.stroke();
    if (!state?.players) return;
    const ids = Object.keys(state.players).sort();
    const positions = new Map<string, { x: number; y: number }>();
    ids.forEach((id, index) => {
      const angle = index / Math.max(ids.length, 1) * Math.PI * 2 - Math.PI / 2;
      const player = state.players[id]!;
      positions.set(id, { x: 260 + Math.cos(angle) * 184 + player.dx * 4,
        y: 260 + Math.sin(angle) * 184 + player.dy * 4 });
    });
    graphics.strokeStyle = '#f4b95b';
    graphics.lineWidth = 3;
    for (const link of state.links) {
      const from = positions.get(link.from);
      const to = positions.get(link.to);
      if (!from || !to) continue;
      graphics.beginPath();
      graphics.moveTo(from.x, from.y);
      graphics.lineTo(to.x, to.y);
      graphics.stroke();
    }
    ids.forEach((id, index) => {
      const point = positions.get(id)!;
      graphics.fillStyle = ['#2dd4a7', '#f4b95b', '#60a5fa', '#f472b6'][index % 4]!;
      graphics.beginPath();
      graphics.arc(point.x, point.y, 15, 0, Math.PI * 2);
      graphics.fill();
      graphics.fillStyle = '#e4ecef';
      graphics.font = '14px sans-serif';
      graphics.textAlign = 'center';
      graphics.fillText(`Voice ${index + 1}`, point.x, point.y + 32);
    });
    if (targets && playerIds !== ids.join(',')) {
      const selected = targets.value;
      targets.replaceChildren(new Option('Select voice', ''), ...ids.map((id, index) => new Option(`Voice ${index + 1}`, id)));
      targets.value = ids.includes(selected) ? selected : '';
      playerIds = ids.join(',');
    }
    if (status) status.value = `${ids.length} voices | ${state.links.length} links | revision ${revision}`;
  }

  async function submit(type: string, payload: unknown): Promise<void> {
    if (!active || disposed || !context) return;
    try {
      let receipt = await context.submitAction({ actionId: crypto.randomUUID(), type, payload, expectedRevision: revision });
      if (receipt.status === 'rejected' && receipt.error?.retryable && active && !disposed) {
        render(await context.getSnapshot());
        receipt = await context.submitAction({ actionId: crypto.randomUUID(), type, payload, expectedRevision: revision });
      }
      if (receipt.status === 'rejected' && status && !disposed) status.value = receipt.error?.message ?? 'Action rejected';
    } catch (error) {
      if (status && !disposed) status.value = String(error);
    }
  }

  function onKey(event: KeyboardEvent): void {
    if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement) return;
    const step: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const move = step[event.key];
    if (!move || !active) return;
    event.preventDefault();
    void submit('move', { dx: move[0], dy: move[1] });
  }

  return {
    async initialize(nextContext) {
      context = nextContext;
      root = document.createElement('div');
      root.style.cssText = 'width:100%;max-width:520px;display:grid;gap:12px;min-width:0';
      const title = document.createElement('h2');
      title.textContent = 'Graphogram';
      title.style.cssText = 'margin:0;font-size:22px';
      canvas = document.createElement('canvas');
      canvas.width = canvas.height = 520;
      canvas.setAttribute('aria-label', 'Graphogram voice-link graph');
      canvas.style.cssText = 'display:block;width:100%;aspect-ratio:1;max-width:520px';
      const controls = document.createElement('div');
      controls.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center';
      const enter = document.createElement('button');
      enter.textContent = 'Enter graph';
      enter.onclick = () => void submit('move', { dx: 0, dy: 0 });
      targets = document.createElement('select');
      targets.setAttribute('aria-label', 'Target voice');
      targets.append(new Option('Select voice', ''));
      const link = document.createElement('button');
      link.textContent = 'Link voice';
      link.onclick = () => { if (targets?.value) void submit('link-voices', { toId: targets.value }); };
      controls.append(enter, targets, link);
      for (const [label, symbol, dx, dy] of [
        ['Move left', '\u2190', -1, 0], ['Move up', '\u2191', 0, -1],
        ['Move down', '\u2193', 0, 1], ['Move right', '\u2192', 1, 0],
      ] as const) {
        const button = document.createElement('button');
        button.textContent = symbol;
        button.title = label;
        button.setAttribute('aria-label', label);
        button.style.cssText = 'width:40px;height:40px;padding:0';
        button.onclick = () => void submit('move', { dx, dy });
        controls.append(button);
      }
      status = document.createElement('output');
      status.style.cssText = 'font-size:13px;overflow-wrap:anywhere';
      root.append(title, canvas, controls, status);
      context.mountElement.append(root);
      unsubscribe = context.onSnapshot(render);
      render(await context.getSnapshot());
      root.addEventListener('keydown', onKey);
      root.tabIndex = 0;
    },
    async start() { active = true; },
    async pause() { active = false; },
    async resume() { active = !disposed; },
    async stop() { active = false; },
    async dispose() {
      if (disposed) return;
      disposed = true;
      active = false;
      unsubscribe?.();
      root?.removeEventListener('keydown', onKey);
      root?.remove();
      root = undefined;
      context = undefined;
      canvas = undefined;
      targets = undefined;
      status = undefined;
    },
  };
}