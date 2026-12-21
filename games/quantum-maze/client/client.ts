/**
 * Quantum Maze browser plugin (SDK-001 lifecycle, canvas2d rendering).
 *
 * Visual language: architectural blueprint. Chambers are drafted as plans on
 * navy drafting paper with cyan construction lines, dimension ticks, hatched
 * sealed barriers and a corner title block. Your own barrier openings are
 * drawn as question marks until a pulse develops them; your partner's plan is
 * pinned beside yours as a reference sheet, openings and all.
 */
import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { QuantumMazePlayerSnapshot } from '../src/index.js';

type Frame = QuantumMazePlayerSnapshot;

const PAPER = '#07182b';
const INK = '#8fd8ff';
const CHALK = '#eaf6ff';
const SEALED = '#ff7a59';
const OPEN = '#6ee7a8';

const STYLE = `
:host{display:block}
*{box-sizing:border-box}
header{display:flex;flex-wrap:wrap;gap:10px;align-items:baseline;margin:0 0 10px}
h2{margin:0;flex:1 1 220px;font:400 23px/1.15 "Iowan Old Style",Georgia,serif;letter-spacing:0;color:${CHALK}}
#phase{font:400 12px/1 ui-monospace,monospace;color:${INK};text-transform:uppercase}
canvas{display:block;width:100%;aspect-ratio:25/14;background:${PAPER};border:1px solid #1d4a6e;border-radius:2px;touch-action:none}
canvas:focus-visible{outline:2px solid ${INK};outline-offset:2px}
.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
#pad{display:grid;grid-template-columns:repeat(3,44px);grid-template-rows:repeat(2,40px);gap:4px}
#pad button{padding:0}
#pad .spacer{visibility:hidden}
button{font:400 13px/1 ui-monospace,monospace;padding:9px 13px;border:1px solid ${INK};border-radius:2px;background:transparent;color:${INK};cursor:pointer}
button:hover:enabled{background:#0e2c45}
button:disabled{opacity:.4;cursor:default}
p{margin:8px 0;font:14px/1.55 "Iowan Old Style",Georgia,serif;color:#cfe6f6}
#status{min-height:20px}
#notice{color:${SEALED};min-height:18px;font-family:ui-monospace,monospace;font-size:13px}
#log{margin:8px 0;padding-left:20px;font:12px/1.6 ui-monospace,monospace;color:#9fc0d8;max-height:112px;overflow:auto}
h3{margin:12px 0 6px;font:600 14px ui-monospace,monospace;color:${INK}}
ol,ul{margin:0;padding-left:22px;line-height:1.55}
summary{cursor:pointer;padding:8px 0;font:600 13px ui-monospace,monospace;color:${INK}}
[hidden]{display:none!important}
`;

const MARKUP = `<header><h2>Quantum Maze</h2><span id="phase"></span></header>
<canvas width="1000" height="560" tabindex="0"></canvas>
<p id="status" role="status"></p>
<div class="controls">
<div id="pad" role="group" aria-label="Move runner">
<span class="spacer"></span><button id="up" aria-label="Step north">N</button><span class="spacer"></span>
<button id="left" aria-label="Step west">W</button><button id="down" aria-label="Step south">S</button><button id="right" aria-label="Step east">E</button>
</div>
<button id="pulse">Pulse my openings</button>
</div>
<div class="controls"><button id="join">Enter a chamber</button><button id="leave">Leave chamber</button><button id="start">Open a new maze</button></div>
<p id="notice" role="alert"></p>
<ol id="log" aria-label="Chamber log"></ol>
<details><summary>How to play</summary>
<p>Two chambers are entangled. The switches you latch open the barriers in your partner's chamber, and you cannot see where your own barrier openings are.</p>
<h3>Solving a maze</h3>
<ol><li>Enter a chamber; the host opens a new maze.</li><li>Walk onto the three switches in your chamber to unseal your partner's barriers.</li><li>Read your partner's reference sheet aloud: you can see their openings, they cannot.</li><li>Both runners must reach the exit before the chambers re-seal.</li></ol>
<h3>Controls</h3>
<ul><li>Arrow keys or WASD with the plan focused, or the compass buttons.</li><li>Three pulses per chamber briefly develop your own openings on the plan.</li></ul>
</details>`;

export function create(): GamePlugin {
  let context: GameContext | undefined;
  let root: HTMLElement | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let painter: CanvasRenderingContext2D | null = null;
  let status: HTMLElement | undefined;
  let notice: HTMLElement | undefined;
  let phaseLabel: HTMLElement | undefined;
  let logList: HTMLElement | undefined;
  let pad: HTMLElement | undefined;
  let pulseButton: HTMLButtonElement | undefined;
  let joinButton: HTMLButtonElement | undefined;
  let leaveButton: HTMLButtonElement | undefined;
  let startButton: HTMLButtonElement | undefined;

  let frame: Frame | undefined;
  let unsubscribe: (() => void) | undefined;
  let animation = 0;
  let active = false;
  let disposed = false;
  let pending = false;

  async function submit(type: string, payload: unknown): Promise<void> {
    if (!active || disposed || !context) return;
    try {
      const receipt = await context.submitAction({ actionId: crypto.randomUUID(), type, payload });
      if (notice && !disposed) notice.textContent = receipt.status === 'rejected' ? receipt.error?.message ?? 'Action rejected' : '';
    } catch (error) {
      if (notice && !disposed) notice.textContent = String(error);
    }
  }

  async function command(type: string, payload: unknown): Promise<void> {
    if (pending) return;
    pending = true;
    refresh();
    try {
      await submit(type, payload);
    } finally {
      pending = false;
      refresh();
    }
  }

  function step(dx: number, dy: number): void {
    if (!frame || frame.phase !== 'running' || frame.me < 0) return;
    void command('step', { round: frame.round, dx, dy });
  }

  function onKey(event: KeyboardEvent): void {
    const moves: Record<string, [number, number]> = {
      ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
      w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    step(move[0], move[1]);
  }

  function refresh(): void {
    if (!frame || !root || disposed) return;
    root.dataset['phase'] = frame.phase;
    root.dataset['tick'] = String(frame.tick);
    root.dataset['round'] = String(frame.round);
    root.dataset['seats'] = String(frame.chambers.reduce((total, chamber) => total + chamber.seats, 0));
    root.dataset['chamber'] = String(frame.chamber);
    root.dataset['me'] = String(frame.me);

    const seated = frame.me >= 0;
    const running = frame.phase === 'running';
    const isHost = context?.role === 'host';
    const canAct = context?.role !== 'observer';
    if (joinButton) {
      joinButton.hidden = !canAct || seated;
      joinButton.disabled = pending;
    }
    if (leaveButton) {
      leaveButton.hidden = !canAct || !seated;
      leaveButton.disabled = pending;
    }
    if (startButton) {
      startButton.hidden = !isHost;
      startButton.disabled = pending || frame.chambers.every((chamber) => chamber.seats === 0);
      startButton.textContent = frame.round > 0 ? 'Open a new maze' : 'Open the maze';
    }
    if (pad) pad.hidden = !seated;
    if (pulseButton) {
      pulseButton.hidden = !seated;
      pulseButton.disabled = pending || !running || (frame.mine?.pulses ?? 0) < 1 || Boolean(frame.mine?.solved);
      pulseButton.textContent = `Pulse my openings (${frame.mine?.pulses ?? 0})`;
    }
    for (const id of ['up', 'down', 'left', 'right']) {
      const button = pad?.querySelector<HTMLButtonElement>(`#${id}`);
      if (button) button.disabled = pending || !running || Boolean(frame.mine?.solved);
    }
    if (phaseLabel) {
      phaseLabel.textContent = running
        ? `maze ${frame.round} | ${frame.remaining}s left | ${frame.wiring} wiring`
        : frame.phase === 'solved' ? 'chambers clear' : frame.phase === 'failed' ? 'chambers re-sealed' : 'awaiting a maze';
    }
    if (status) {
      const mine = frame.mine;
      status.textContent = frame.phase === 'solved'
        ? 'Both runners reached their exits. The entanglement holds.'
        : frame.phase === 'failed'
          ? 'The chambers re-sealed. Open a new maze to try a fresh layout.'
          : mine
            ? `Chamber ${frame.chamber === 0 ? 'A' : 'B'}: ${mine.pressed.filter(Boolean).length} of 3 switches latched, ${mine.open.filter(Boolean).length} of your barriers unsealed. Read your partner's openings to them.`
            : `${frame.chambers.map((chamber, index) => `${index === 0 ? 'A' : 'B'}:${chamber.seats}`).join('  ')} - enter a chamber to take a runner.`;
    }
    if (logList) {
      if (logList.childElementCount !== frame.log.length) {
        logList.replaceChildren(...frame.log.map(() => document.createElement('li')));
      }
      frame.log.forEach((line, index) => {
        const item = logList!.children[index] as HTMLElement | undefined;
        if (item && item.textContent !== line) item.textContent = line;
      });
    }
  }

  function onSnapshot(snapshot: GameSnapshot): void {
    if (disposed || snapshot.gameInstanceId !== context?.gameInstanceId) return;
    const next = snapshot.state as Frame | null;
    if (!next || !Array.isArray(next.chambers)) return;
    frame = next;
    refresh();
  }

  /** Draw one chamber plan. `secret` hides the gate rows behind question marks. */
  function plan(
    left: number,
    top: number,
    size: number,
    label: string,
    gates: number[] | null,
    open: boolean[],
    runner: { x: number; y: number } | null,
    switches: Array<{ x: number; y: number }>,
    pressed: boolean[],
    solved: boolean,
  ): void {
    if (!painter || !frame) return;
    const cell = size / frame.grid;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 420);

    painter.strokeStyle = 'rgba(143,216,255,0.16)';
    painter.lineWidth = 1;
    painter.beginPath();
    for (let index = 0; index <= frame.grid; index += 1) {
      painter.moveTo(left + index * cell, top);
      painter.lineTo(left + index * cell, top + size);
      painter.moveTo(left, top + index * cell);
      painter.lineTo(left + size, top + index * cell);
    }
    painter.stroke();

    painter.strokeStyle = INK;
    painter.lineWidth = 2;
    painter.strokeRect(left, top, size, size);

    // Dimension ticks along the top edge, in the manner of a measured drawing.
    painter.strokeStyle = 'rgba(143,216,255,0.45)';
    painter.lineWidth = 1;
    painter.beginPath();
    painter.moveTo(left, top - 12);
    painter.lineTo(left + size, top - 12);
    for (let index = 0; index <= frame.grid; index += 1) {
      painter.moveTo(left + index * cell, top - 16);
      painter.lineTo(left + index * cell, top - 8);
    }
    painter.stroke();

    frame.barriers.forEach((x, index) => {
      const bx = left + x * cell;
      const unsealed = open[index] === true;
      const row = gates ? gates[index] : undefined;
      painter!.strokeStyle = unsealed ? OPEN : SEALED;
      painter!.lineWidth = 4;
      painter!.beginPath();
      if (row === undefined) {
        painter!.moveTo(bx, top);
        painter!.lineTo(bx, top + size);
        painter!.stroke();
        painter!.fillStyle = unsealed ? OPEN : SEALED;
        painter!.font = `600 ${Math.round(cell * 0.62)}px ui-monospace, monospace`;
        painter!.textAlign = 'center';
        painter!.globalAlpha = 0.45 + 0.4 * pulse;
        painter!.fillText('?', bx, top + size / 2 + cell * 0.22);
        painter!.globalAlpha = 1;
      } else {
        painter!.moveTo(bx, top);
        painter!.lineTo(bx, top + row * cell);
        painter!.moveTo(bx, top + (row + 1) * cell);
        painter!.lineTo(bx, top + size);
        painter!.stroke();
        painter!.setLineDash([5, 5]);
        painter!.strokeStyle = unsealed ? OPEN : 'rgba(255,122,89,0.55)';
        painter!.lineWidth = 2;
        painter!.beginPath();
        painter!.moveTo(bx - cell * 0.3, top + (row + 0.5) * cell);
        painter!.lineTo(bx + cell * 0.3, top + (row + 0.5) * cell);
        painter!.stroke();
        painter!.setLineDash([]);
      }
      painter!.fillStyle = unsealed ? OPEN : SEALED;
      painter!.font = '600 11px ui-monospace, monospace';
      painter!.textAlign = 'center';
      painter!.fillText(String(index + 1), bx, top + size + 16);
    });

    switches.forEach((cellPos, index) => {
      const cx = left + (cellPos.x + 0.5) * cell;
      const cy = top + (cellPos.y + 0.5) * cell;
      const latched = pressed[index] === true;
      painter!.strokeStyle = latched ? OPEN : INK;
      painter!.lineWidth = 2;
      painter!.beginPath();
      painter!.arc(cx, cy, cell * 0.3, 0, Math.PI * 2);
      painter!.stroke();
      if (latched) {
        painter!.fillStyle = OPEN;
        painter!.beginPath();
        painter!.arc(cx, cy, cell * 0.14, 0, Math.PI * 2);
        painter!.fill();
      }
      painter!.fillStyle = latched ? OPEN : INK;
      painter!.font = '600 10px ui-monospace, monospace';
      painter!.textAlign = 'center';
      painter!.fillText(String(index + 1), cx, cy - cell * 0.38);
    });

    const ex = left + (frame.exit.x + 0.5) * cell;
    const ey = top + (frame.exit.y + 0.5) * cell;
    painter.strokeStyle = solved ? OPEN : CHALK;
    painter.lineWidth = 2;
    painter.setLineDash([4, 4]);
    painter.strokeRect(ex - cell * 0.34, ey - cell * 0.34, cell * 0.68, cell * 0.68);
    painter.setLineDash([]);
    painter.fillStyle = solved ? OPEN : 'rgba(234,246,255,0.7)';
    painter.font = '600 10px ui-monospace, monospace';
    painter.textAlign = 'center';
    painter.fillText('EXIT', ex, ey + cell * 0.52);

    if (runner) {
      const rx = left + (runner.x + 0.5) * cell;
      const ry = top + (runner.y + 0.5) * cell;
      painter.fillStyle = CHALK;
      painter.beginPath();
      painter.arc(rx, ry, cell * 0.22, 0, Math.PI * 2);
      painter.fill();
      painter.strokeStyle = 'rgba(234,246,255,0.5)';
      painter.lineWidth = 1;
      painter.beginPath();
      painter.arc(rx, ry, cell * 0.22 + 4 + pulse * 4, 0, Math.PI * 2);
      painter.stroke();
    }

    painter.fillStyle = CHALK;
    painter.font = '400 15px "Iowan Old Style", Georgia, serif';
    painter.textAlign = 'left';
    painter.fillText(label, left, top - 24);
  }

  function draw(): void {
    animation = requestAnimationFrame(draw);
    if (!painter || !canvas || !frame || disposed) return;
    painter.setTransform(1, 0, 0, 1, 0, 0);
    painter.fillStyle = PAPER;
    painter.fillRect(0, 0, canvas.width, canvas.height);

    painter.strokeStyle = 'rgba(143,216,255,0.07)';
    painter.lineWidth = 1;
    painter.beginPath();
    for (let x = 0; x <= canvas.width; x += 20) {
      painter.moveTo(x, 0);
      painter.lineTo(x, canvas.height);
    }
    for (let y = 0; y <= canvas.height; y += 20) {
      painter.moveTo(0, y);
      painter.lineTo(canvas.width, y);
    }
    painter.stroke();
    painter.strokeStyle = 'rgba(143,216,255,0.4)';
    painter.lineWidth = 1;
    painter.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

    if (frame.me < 0 || !frame.mine || !frame.partner) {
      painter.fillStyle = CHALK;
      painter.font = '400 26px "Iowan Old Style", Georgia, serif';
      painter.textAlign = 'center';
      painter.fillText('Observation sheet', canvas.width / 2, canvas.height / 2 - 14);
      painter.font = '400 15px ui-monospace, monospace';
      painter.fillStyle = INK;
      painter.fillText(
        frame.chambers.map((chamber, index) => `CHAMBER ${index === 0 ? 'A' : 'B'}  ${chamber.open.filter(Boolean).length}/3 unsealed  ${chamber.solved ? 'CLEAR' : 'SEALED'}`).join('      '),
        canvas.width / 2,
        canvas.height / 2 + 22,
      );
      return;
    }

    plan(60, 90, 380, `CHAMBER ${frame.chamber === 0 ? 'A' : 'B'} - YOUR PLAN`, frame.mine.gates, frame.mine.open,
      frame.mine.runner, frame.mine.switches, frame.mine.pressed, frame.mine.solved);
    plan(560, 120, 300, `CHAMBER ${frame.chamber === 0 ? 'B' : 'A'} - REFERENCE SHEET`, frame.partner.gates,
      frame.chambers[frame.chamber === 0 ? 1 : 0]?.open ?? [], frame.partner.staffed ? frame.partner.runner : null,
      [], [], frame.partner.solved);

    painter.fillStyle = 'rgba(143,216,255,0.75)';
    painter.font = '400 12px ui-monospace, monospace';
    painter.textAlign = 'left';
    painter.fillText('OPENINGS ON YOUR OWN PLAN ARE UNDEVELOPED - YOUR PARTNER CAN READ THEM', 60, canvas.height - 34);
    painter.textAlign = 'right';
    painter.fillText(`SHEET ${frame.round} / ${frame.remaining}s`, canvas.width - 60, canvas.height - 34);
  }

  return {
    async initialize(next: GameContext): Promise<void> {
      context = next;
      const host = document.createElement('section');
      host.dataset['game'] = 'quantum-maze';
      host.style.cssText = `width:100%;min-width:0;max-width:1100px;margin:auto;padding:12px;box-sizing:border-box;background:${PAPER};color:${CHALK};border-radius:4px`;
      const shadow = host.attachShadow({ mode: 'open' });
      const sheet = document.createElement('style');
      sheet.textContent = STYLE;
      const body = document.createElement('div');
      body.innerHTML = MARKUP;
      shadow.append(sheet, ...Array.from(body.childNodes));
      root = host;

      canvas = shadow.querySelector('canvas') ?? undefined;
      if (canvas) {
        canvas.setAttribute('aria-label', 'Quantum Maze chamber plans');
        painter = canvas.getContext('2d');
        canvas.onkeydown = onKey;
      }
      status = shadow.getElementById('status') ?? undefined;
      notice = shadow.getElementById('notice') ?? undefined;
      phaseLabel = shadow.getElementById('phase') ?? undefined;
      logList = shadow.getElementById('log') ?? undefined;
      pad = shadow.getElementById('pad') ?? undefined;
      pulseButton = (shadow.getElementById('pulse') as HTMLButtonElement | null) ?? undefined;
      joinButton = (shadow.getElementById('join') as HTMLButtonElement | null) ?? undefined;
      leaveButton = (shadow.getElementById('leave') as HTMLButtonElement | null) ?? undefined;
      startButton = (shadow.getElementById('start') as HTMLButtonElement | null) ?? undefined;

      const moves: Array<[string, number, number]> = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]];
      for (const [id, dx, dy] of moves) {
        const button = shadow.getElementById(id) as HTMLButtonElement | null;
        if (button) button.onclick = () => step(dx, dy);
      }
      if (pulseButton) pulseButton.onclick = () => void command('pulse', { round: frame?.round ?? 0 });
      if (joinButton) joinButton.onclick = () => void command('join', {});
      if (leaveButton) leaveButton.onclick = () => void command('leave', {});
      if (startButton) startButton.onclick = () => void command('start', { round: frame?.round ?? 0 });

      next.mountElement.appendChild(host);
      unsubscribe = next.onSnapshot(onSnapshot);
      onSnapshot(await next.getSnapshot());
    },

    async start(): Promise<void> {
      active = true;
      if (!animation) animation = requestAnimationFrame(draw);
      refresh();
    },

    async pause(): Promise<void> {
      active = false;
      cancelAnimationFrame(animation);
      animation = 0;
    },

    async resume(): Promise<void> {
      active = true;
      if (!animation) animation = requestAnimationFrame(draw);
    },

    async stop(): Promise<void> {
      active = false;
      cancelAnimationFrame(animation);
      animation = 0;
    },

    async dispose(): Promise<void> {
      if (disposed) return;
      disposed = true;
      active = false;
      cancelAnimationFrame(animation);
      animation = 0;
      unsubscribe?.();
      unsubscribe = undefined;
      if (canvas) canvas.onkeydown = null;
      root?.remove();
      root = undefined;
      canvas = undefined;
      painter = null;
      frame = undefined;
      context = undefined;
    },
  };
}
