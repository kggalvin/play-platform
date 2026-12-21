/**
 * Gravity Pong browser plugin (SDK-001 lifecycle, canvas2d rendering).
 *
 * Visual language: neon vector arcade. Everything is drawn as additive glowing
 * strokes over a near-black field with a faint survey grid, a scanline wash and
 * a motion trail behind the ball. Rendering is driven entirely by authoritative
 * snapshots; the only thing this client sends is a paddle position.
 */
import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { GravityPongPlayerSnapshot, Side } from '../src/index.js';

type Frame = GravityPongPlayerSnapshot;

const SEAT_COLORS = ['#38f3ff', '#ff4ecd', '#9dff3c', '#ffb43c'];
const SEND_INTERVAL = 60;
const TRAIL_LENGTH = 26;

const STYLE = `
:host{display:block}
*{box-sizing:border-box}
header{display:flex;flex-wrap:wrap;gap:10px;align-items:baseline;margin:0 0 10px}
h2{margin:0;flex:1 1 220px;font:600 22px/1.1 "Courier New",ui-monospace,monospace;letter-spacing:0;color:#38f3ff;text-transform:uppercase}
#phase{font:600 12px/1 ui-monospace,monospace;color:#8fa0b8;text-transform:uppercase}
canvas{display:block;width:100%;aspect-ratio:25/16;background:#05060c;border:1px solid #16304a;border-radius:4px;touch-action:none}
canvas:focus-visible{outline:2px solid #38f3ff;outline-offset:2px}
.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
button{font:600 13px/1 ui-monospace,monospace;padding:9px 14px;border:1px solid #38f3ff;border-radius:3px;background:#06121c;color:#38f3ff;cursor:pointer;text-transform:uppercase}
button:hover:enabled{background:#0b2033}
button:disabled{opacity:.4;cursor:default}
button[aria-pressed="true"]{background:#38f3ff;color:#05060c}
ol,ul{margin:0;padding-left:22px;line-height:1.5}
p{margin:8px 0;font:13px/1.5 ui-monospace,monospace;color:#b6c4d6}
#status{min-height:20px;color:#dbe6f2}
#notice{color:#ff6b6b;min-height:18px}
#board{display:flex;flex-wrap:wrap;gap:10px;margin:8px 0;padding:0;list-style:none}
#board li{font:600 12px/1 ui-monospace,monospace;padding:6px 9px;border:1px solid currentColor;border-radius:3px}
h3{margin:12px 0 6px;font:600 14px ui-monospace,monospace;color:#8fa0b8}
summary{cursor:pointer;padding:8px 0;font:600 13px ui-monospace,monospace;color:#38f3ff}
[hidden]{display:none!important}
`;

const MARKUP = `<header><h2>Gravity Pong</h2><span id="phase"></span></header>
<canvas width="1000" height="640" tabindex="0"></canvas>
<ul id="board"></ul>
<p id="status" role="status"></p>
<div class="controls"><button id="join">Take a wall</button><button id="leave">Leave wall</button><button id="start">Start rally</button></div>
<p id="notice" role="alert"></p>
<details><summary>How to play</summary>
<p>Guard your wall while two gravity wells bend the ball away from a straight line.</p>
<h3>Playing a rally</h3>
<ol><li>Take a wall; each player defends one edge of the field.</li><li>The host starts the rally and the server serves the ball.</li><li>Slide your paddle to deflect. Undefended edges bounce the ball back.</li><li>Letting the ball past your wall scores a point for everyone else. First to five wins.</li></ol>
<h3>Controls</h3>
<ul><li>Move the pointer across the field, or focus the field and use the arrow keys.</li><li>Hold Shift with an arrow key for a finer nudge.</li></ul>
</details>`;

export function create(): GamePlugin {
  let context: GameContext | undefined;
  let root: HTMLElement | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let painter: CanvasRenderingContext2D | null = null;
  let status: HTMLElement | undefined;
  let notice: HTMLElement | undefined;
  let phaseLabel: HTMLElement | undefined;
  let board: HTMLElement | undefined;
  let joinButton: HTMLButtonElement | undefined;
  let leaveButton: HTMLButtonElement | undefined;
  let startButton: HTMLButtonElement | undefined;

  let frame: Frame | undefined;
  let unsubscribe: (() => void) | undefined;
  let animation = 0;
  let active = false;
  let disposed = false;
  let pending = false;
  let sending = false;
  let desired = 0.5;
  let lastSent = 0;
  let sentPos = -1;
  let trail: Array<{ x: number; y: number }> = [];
  let lastRound = -1;

  const clamp = (value: number): number => Math.max(0, Math.min(1, value));
  const mySeat = (): Frame['seats'][number] | undefined =>
    frame && frame.me >= 0 ? frame.seats[frame.me] : undefined;

  async function submit(type: string, payload: unknown): Promise<void> {
    if (!active || disposed || !context) return;
    try {
      const receipt = await context.submitAction({ actionId: crypto.randomUUID(), type, payload });
      if (notice && !disposed) notice.textContent = receipt.status === 'rejected' ? receipt.error?.message ?? 'Action rejected' : '';
    } catch (error) {
      if (notice && !disposed) notice.textContent = String(error);
    }
  }

  /** Rate-limited paddle stream; the runtime remains the only authority. */
  async function sendPaddle(): Promise<void> {
    if (sending || !active || disposed || !context || !frame) return;
    if (frame.phase !== 'rally' || frame.me < 0) return;
    const now = performance.now();
    if (now - lastSent < SEND_INTERVAL || Math.abs(desired - sentPos) < 0.002) return;
    sending = true;
    lastSent = now;
    const pos = Math.round(desired * 10000) / 10000;
    try {
      const receipt = await context.submitAction({
        actionId: crypto.randomUUID(),
        type: 'paddle',
        payload: { round: frame.round, pos },
      });
      if (receipt.status === 'accepted') sentPos = pos;
    } catch {
      // A dropped paddle frame is harmless: the next pointer move resends.
    } finally {
      sending = false;
    }
  }

  function refresh(): void {
    if (!frame || !root || disposed) return;
    root.dataset['phase'] = frame.phase;
    root.dataset['tick'] = String(frame.tick);
    root.dataset['round'] = String(frame.round);
    root.dataset['seats'] = String(frame.seats.length);
    root.dataset['me'] = String(frame.me);

    const seated = frame.me >= 0;
    const isHost = context?.role === 'host';
    const canAct = context?.role !== 'observer';
    if (joinButton) {
      joinButton.hidden = !canAct || seated;
      joinButton.disabled = pending || frame.phase === 'rally' || frame.seats.length >= 4;
    }
    if (leaveButton) {
      leaveButton.hidden = !canAct || !seated;
      leaveButton.disabled = pending;
    }
    if (startButton) {
      startButton.hidden = !isHost;
      startButton.disabled = pending || frame.phase === 'rally' || frame.seats.length < 1;
      startButton.textContent = frame.round > 0 ? 'New rally' : 'Start rally';
    }
    if (phaseLabel) {
      phaseLabel.textContent = frame.phase === 'rally'
        ? `rally ${frame.round} | streak ${frame.rally}`
        : frame.phase === 'finished' ? 'rally over' : 'waiting for walls';
    }
    if (board) {
      const wanted = frame.seats.map((seat, index) => `${seat.side} ${seat.score}`);
      if (board.childElementCount !== wanted.length) {
        board.replaceChildren(...wanted.map(() => document.createElement('li')));
      }
      frame.seats.forEach((seat, index) => {
        const item = board!.children[index] as HTMLElement | undefined;
        if (!item) return;
        item.style.color = SEAT_COLORS[index % SEAT_COLORS.length]!;
        item.textContent = `${seat.side.toUpperCase()} ${seat.score}${index === frame!.me ? ' (you)' : ''}`;
      });
    }
    if (status) {
      const mine = mySeat();
      const winner = frame.winner >= 0 ? frame.seats[frame.winner] : undefined;
      status.textContent = frame.phase === 'finished'
        ? winner ? `${winner.side.toUpperCase()} wall wins the rally. Longest streak ${frame.best}.` : `Rally over. Longest streak ${frame.best}.`
        : mine
          ? `You guard the ${mine.side} wall. ${mine.score} scored, ${mine.lost} conceded, first to ${frame.target}.`
          : `${frame.seats.length} of 4 walls defended. Take a wall to join the rally.`;
    }
  }

  function onSnapshot(snapshot: GameSnapshot): void {
    if (disposed || snapshot.gameInstanceId !== context?.gameInstanceId) return;
    const next = snapshot.state as Frame | null;
    if (!next || !Array.isArray(next.seats)) return;
    if (next.round !== lastRound) {
      trail = [];
      lastRound = next.round;
      sentPos = -1;
    }
    if (!next.ball) trail = [];
    frame = next;
    refresh();
  }

  function pointAt(event: PointerEvent): void {
    if (!canvas || !frame) return;
    const seat = mySeat();
    if (!seat) return;
    const bounds = canvas.getBoundingClientRect();
    desired = seat.side === 'left' || seat.side === 'right'
      ? clamp((event.clientY - bounds.top) / bounds.height)
      : clamp((event.clientX - bounds.left) / bounds.width);
    void sendPaddle();
  }

  function onKey(event: KeyboardEvent): void {
    const seat = mySeat();
    if (!seat) return;
    const vertical = seat.side === 'left' || seat.side === 'right';
    const back = vertical ? ['ArrowUp', 'w', 'W'] : ['ArrowLeft', 'a', 'A'];
    const forward = vertical ? ['ArrowDown', 's', 'S'] : ['ArrowRight', 'd', 'D'];
    if (!back.includes(event.key) && !forward.includes(event.key)) return;
    event.preventDefault();
    desired = clamp(desired + (event.shiftKey ? 0.015 : 0.05) * (forward.includes(event.key) ? 1 : -1));
    lastSent = 0;
    void sendPaddle();
  }

  function glow(color: string, blur: number): void {
    if (!painter) return;
    painter.shadowColor = color;
    painter.shadowBlur = blur;
  }

  function draw(): void {
    animation = requestAnimationFrame(draw);
    if (!painter || !canvas || !frame || disposed) return;
    const { width, height } = frame.field;
    const time = performance.now() / 1000;
    painter.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    painter.shadowBlur = 0;

    const sky = painter.createRadialGradient(width / 2, height / 2, 40, width / 2, height / 2, width * 0.72);
    sky.addColorStop(0, '#0b1526');
    sky.addColorStop(1, '#04050b');
    painter.fillStyle = sky;
    painter.fillRect(0, 0, width, height);

    painter.lineWidth = 1;
    painter.strokeStyle = 'rgba(56,243,255,0.08)';
    painter.beginPath();
    for (let x = 0; x <= width; x += 50) {
      painter.moveTo(x, 0);
      painter.lineTo(x, height);
    }
    for (let y = 0; y <= height; y += 50) {
      painter.moveTo(0, y);
      painter.lineTo(width, y);
    }
    painter.stroke();

    painter.strokeStyle = 'rgba(56,243,255,0.22)';
    painter.setLineDash([14, 12]);
    painter.beginPath();
    painter.moveTo(width / 2, 0);
    painter.lineTo(width / 2, height);
    painter.stroke();
    painter.setLineDash([]);

    for (const well of frame.wells) {
      const color = well.pull >= 0 ? '#38f3ff' : '#ff8a3c';
      glow(color, 26);
      for (let ring = 1; ring <= 4; ring += 1) {
        const pulse = 26 * ring + Math.sin(time * 1.6 - ring * 0.7) * 7;
        painter.strokeStyle = color;
        painter.globalAlpha = 0.42 / ring;
        painter.lineWidth = 2;
        painter.beginPath();
        painter.arc(well.x, well.y, Math.max(6, pulse), 0, Math.PI * 2);
        painter.stroke();
      }
      painter.globalAlpha = 1;
      painter.fillStyle = color;
      painter.beginPath();
      painter.arc(well.x, well.y, 6, 0, Math.PI * 2);
      painter.fill();
    }
    painter.shadowBlur = 0;

    frame.seats.forEach((seat, index) => {
      const color = SEAT_COLORS[index % SEAT_COLORS.length]!;
      const vertical = seat.side === 'left' || seat.side === 'right';
      const extent = vertical ? height : width;
      const span = frame!.paddle.span * extent;
      const center = seat.pos * extent;
      const plane = seat.side === 'left' ? frame!.paddle.inset
        : seat.side === 'right' ? width - frame!.paddle.inset
          : seat.side === 'top' ? frame!.paddle.inset : height - frame!.paddle.inset;
      glow(color, 24);
      painter!.fillStyle = color;
      painter!.beginPath();
      if (vertical) painter!.roundRect(plane - 7, center - span / 2, 14, span, 7);
      else painter!.roundRect(center - span / 2, plane - 7, span, 14, 7);
      painter!.fill();
      painter!.shadowBlur = 0;
      painter!.globalAlpha = frame!.conceded === seat.side ? 0.55 : 0.18;
      painter!.strokeStyle = frame!.conceded === seat.side ? '#ff5470' : color;
      painter!.lineWidth = 3;
      painter!.beginPath();
      if (seat.side === 'left') { painter!.moveTo(1, 0); painter!.lineTo(1, height); }
      else if (seat.side === 'right') { painter!.moveTo(width - 1, 0); painter!.lineTo(width - 1, height); }
      else if (seat.side === 'top') { painter!.moveTo(0, 1); painter!.lineTo(width, 1); }
      else { painter!.moveTo(0, height - 1); painter!.lineTo(width, height - 1); }
      painter!.stroke();
      painter!.globalAlpha = 1;
    });

    if (frame.ball) {
      trail.push({ x: frame.ball.x, y: frame.ball.y });
      if (trail.length > TRAIL_LENGTH) trail.shift();
      painter.lineCap = 'round';
      trail.forEach((point, index) => {
        const fade = index / trail.length;
        painter!.globalAlpha = fade * 0.5;
        painter!.fillStyle = '#9dff3c';
        painter!.beginPath();
        painter!.arc(point.x, point.y, 2 + fade * 7, 0, Math.PI * 2);
        painter!.fill();
      });
      painter.globalAlpha = 1;
      glow('#ffffff', 30);
      painter.fillStyle = '#f6ffff';
      painter.beginPath();
      painter.arc(frame.ball.x, frame.ball.y, frame.paddle.radius, 0, Math.PI * 2);
      painter.fill();
      painter.shadowBlur = 0;
    }

    painter.fillStyle = 'rgba(5,6,12,0.16)';
    for (let y = 0; y < height; y += 4) painter.fillRect(0, y, width, 1);

    painter.font = '600 30px "Courier New", ui-monospace, monospace';
    painter.textAlign = 'center';
    frame.seats.forEach((seat, index) => {
      painter!.fillStyle = SEAT_COLORS[index % SEAT_COLORS.length]!;
      painter!.globalAlpha = 0.75;
      const spot = seat.side === 'left' ? [86, 54] : seat.side === 'right' ? [width - 86, 54]
        : seat.side === 'top' ? [width / 2, 92] : [width / 2, height - 58];
      painter!.fillText(String(seat.score), spot[0]!, spot[1]!);
      painter!.globalAlpha = 1;
    });

    if (frame.phase !== 'rally') {
      painter.fillStyle = 'rgba(4,5,11,0.66)';
      painter.fillRect(0, height / 2 - 52, width, 104);
      painter.fillStyle = '#38f3ff';
      painter.font = '600 34px "Courier New", ui-monospace, monospace';
      painter.fillText(frame.phase === 'finished' ? 'RALLY OVER' : 'AWAITING RALLY', width / 2, height / 2 + 12);
    }
  }

  return {
    async initialize(next: GameContext): Promise<void> {
      context = next;
      const host = document.createElement('section');
      host.dataset['game'] = 'gravity-pong';
      host.style.cssText = 'width:100%;min-width:0;max-width:1100px;margin:auto;padding:12px;box-sizing:border-box;background:#05060c;color:#dbe6f2;border-radius:6px';
      const shadow = host.attachShadow({ mode: 'open' });
      const sheet = document.createElement('style');
      sheet.textContent = STYLE;
      const body = document.createElement('div');
      body.innerHTML = MARKUP;
      shadow.append(sheet, ...Array.from(body.childNodes));
      root = host;

      canvas = shadow.querySelector('canvas') ?? undefined;
      if (canvas) {
        canvas.setAttribute('aria-label', 'Gravity Pong field');
        painter = canvas.getContext('2d');
        canvas.onpointerdown = (event) => {
          if (!event.isPrimary) return;
          canvas!.setPointerCapture(event.pointerId);
          pointAt(event);
        };
        canvas.onpointermove = (event) => {
          if (event.isPrimary) pointAt(event);
        };
        canvas.onkeydown = onKey;
      }
      status = shadow.getElementById('status') ?? undefined;
      notice = shadow.getElementById('notice') ?? undefined;
      phaseLabel = shadow.getElementById('phase') ?? undefined;
      board = shadow.getElementById('board') ?? undefined;
      joinButton = (shadow.getElementById('join') as HTMLButtonElement | null) ?? undefined;
      leaveButton = (shadow.getElementById('leave') as HTMLButtonElement | null) ?? undefined;
      startButton = (shadow.getElementById('start') as HTMLButtonElement | null) ?? undefined;

      const command = async (type: string, payload: unknown): Promise<void> => {
        if (pending) return;
        pending = true;
        refresh();
        try {
          await submit(type, payload);
        } finally {
          pending = false;
          refresh();
        }
      };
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
      if (canvas) {
        canvas.onpointerdown = null;
        canvas.onpointermove = null;
        canvas.onkeydown = null;
      }
      root?.remove();
      root = undefined;
      canvas = undefined;
      painter = null;
      frame = undefined;
      trail = [];
      context = undefined;
    },
  };
}
