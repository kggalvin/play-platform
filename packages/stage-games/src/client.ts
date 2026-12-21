import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { StageView } from './index.js';
import * as renderer from './board.mjs';

const board = renderer as unknown as { board(frame: Record<string, unknown>, stage: boolean): string };
export function createStageClient(title: string, slug: string, artwork: string): GamePlugin {
  let context: GameContext | undefined, root: HTMLElement | undefined;
  let state: StageView | undefined, unsubscribe: (() => void) | undefined;
  let active = false, pending = false;
  let message = '', draft = '';
  async function submit(type: string, payload: Record<string, unknown> = {}) {
    if (!context || !active || pending) return;
    const turn = state?.frame?.turn;
    pending = true; message = ''; render();
    try {
      const receipt = await context.submitAction({ actionId: crypto.randomUUID(), type, payload: { turn, ...payload } });
      if (receipt.status === 'rejected') message = receipt.error?.message ?? 'Action rejected';
      else draft = '';
    } catch (error) { message = String(error); }
    finally { pending = false; render(); }
  }
  function render() {
    if (!root || !context || !state) return;
    const focus = root.querySelector('input') === document.activeElement;
    root.replaceChildren(); root.dataset.pending = String(pending);
    root.dataset.phase = String(state.frame?.phase ?? 'lobby'); root.dataset.cue = String(state.frame?.turn ?? '');
    const style = document.createElement('style');
    style.textContent = `[data-stage-game] .line{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}[data-stage-game] button{white-space:normal;max-width:100%;overflow-wrap:anywhere}[data-stage-game] .candidate{display:inline-flex;flex-direction:column;margin:4px;padding:12px;gap:6px}[data-stage-game] .suspects{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr))}[data-stage-game] .stageProp{width:44px;height:44px}[data-stage-game] input{max-width:100%;box-sizing:border-box}[data-stage-game] .mono{font-size:13px;color:var(--muted);margin:8px 0}`;
    const header = document.createElement('header'); header.style.cssText = 'display:flex;gap:16px;align-items:center';
    const image = document.createElement('img'); image.src = artwork; image.alt = ''; image.width = image.height = 80;
    const heading = document.createElement('h2'); heading.textContent = title; header.append(image, heading); root.append(style, header);
    const seated = state.players.some(player => player.id === context!.participantId);
    if (!seated && context.role !== 'observer') {
      const join = document.createElement('button'); join.textContent = context.role === 'host' ? 'Open cast' : 'Join cast';
      join.disabled = pending || !active; join.onclick = () => void submit('ready'); root.append(join);
    }
    const count = document.createElement('p'); count.textContent = `${state.players.length} people in cast`; root.append(count);
    const status = document.createElement('p'); status.setAttribute('role', 'status'); status.textContent = message; root.append(status);
    if (!state.frame) return;
    const frame = state.frame;
    const show = frame.show as { finished?: boolean; credits?: string[] } | null;
    const panel = document.createElement('div'); panel.dataset.stageBoard = '';
    if (show?.finished && frame.format === 'show') {
      for (const line of show.credits ?? []) { const text = document.createElement('p'); text.textContent = line; panel.append(text); }
      if (context.role === 'host') {
        const reset = document.createElement('button'); reset.textContent = 'Back to lobby'; reset.onclick = () => void submit('command', { op: 'reset' }); panel.append(reset);
      }
    } else panel.innerHTML = board.board(frame, false);
    for (const button of panel.querySelectorAll<HTMLButtonElement>('button[data-do]')) {
      const op = button.dataset.do!;
      if (op === 'roomSets' || op === 'credits') { button.remove(); continue; }
      button.disabled ||= pending || !active;
      button.onclick = () => {
        const value = button.dataset.val ?? '';
        const payload: Record<string, unknown> = { op: op === 'post' ? 'submit' : op };
        if (op === 'submit') payload.choice = Number(value);
        if (op === 'post') payload.line = draft;
        if (op === 'remove') payload.id = value;
        if (op === 'start') payload.fill = true;
        void submit('command', payload);
      };
    }
    const input = panel.querySelector<HTMLInputElement>('input');
    if (input) { input.value = draft; input.oninput = () => { draft = input.value; }; }
    root.append(panel);
    if (focus) input?.focus();
  }
  function receive(snapshot: GameSnapshot) {
    if (snapshot.gameInstanceId !== context?.gameInstanceId || !snapshot.state) return;
    state = snapshot.state as StageView; render();
  }
  return {
    async initialize(next) {
      context = next; root = document.createElement('section'); root.dataset.game = slug; root.dataset.stageGame = '';
      root.style.cssText = 'width:100%;max-width:900px;min-width:0;display:grid;gap:10px;padding:12px;overflow-wrap:anywhere';
      next.mountElement.append(root); unsubscribe = next.onSnapshot(receive); receive(await next.getSnapshot());
    },
    async start() { active = true; render(); }, async pause() { active = false; render(); }, async resume() { active = true; render(); },
    async stop() { active = false; }, async dispose() { active = false; unsubscribe?.(); root?.remove(); root = undefined; context = undefined; },
  };
}