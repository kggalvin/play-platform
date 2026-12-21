import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { StageView } from './index.js';
import * as renderer from './board.mjs';
import { Choir } from './choir.js';
import { JamMix } from './borrowed.js';

const board = renderer as unknown as {
  board(frame: Record<string, unknown>, stage: boolean): string;
  help(format?: string, nest?: boolean): string;
};
// Slug -> engine format, matching each game's createStageRuntime() call.
const SLUG_FORMAT: Record<string, string> = {
  'borrowed-voices': 'jam',
  chatbots: 'show',
  'over-your-shoulder': 'shoulder',
  'pirate-choir': 'radio',
  'sherlock-hmmms': 'murder',
};
export function createStageClient(title: string, slug: string, artwork: string): GamePlugin {
  let context: GameContext | undefined, root: HTMLElement | undefined;
  let state: StageView | undefined, unsubscribe: (() => void) | undefined;
  let active = false, pending = false;
  let message = '', draft = '';
  let helpOpen = false;
  let sound = false;
  let audioBusy = false;
  let lastCue = '';
  const choir = new Choir();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let mix: InstanceType<typeof JamMix> | undefined;
  let audio: AudioContext | undefined;
  let releaseAudio: (() => void) | undefined;
  let offMedia: (() => void) | undefined;
  function closeMix() {
    mix?.close(); mix = undefined;
    void audio?.close().catch(() => {}); audio = undefined;
    releaseAudio?.(); releaseAudio = undefined;
  }
  function syncMix() {
    if (!mix || !state?.frame) return;
    const frame = state.frame as Record<string, any>;
    if (!frame.show?.jam || frame.paused || frame.show.finished) { closeMix(); return; }
    mix.sync(frame);
    for (const player of frame.players) {
      const participantId = state.players.find(member => member.internalId === player.id)?.id;
      const track = context?.media?.tracks().find(item => item.participantId === participantId && item.track.kind === 'audio');
      const strip = frame.show.strips.find((item: { id: string }) => item.id === player.id);
      if (strip) mix.route(player, track ? new MediaStream([track.track]) : null, strip,
        { self: player.id === frame.me, monitor: false, roomAudio: true, agentAudio: true, volume: 1 });
    }
  }
  function hush() { for (const timer of timers) clearTimeout(timer); timers.clear(); choir.hush(); }
  function play() {
    if (!active || !sound || !state?.frame) return;
    hush();
    const show = state.frame.show as { musicCue?: number[]; pace?: number } | null;
    if (!show?.musicCue) return;
    show.musicCue.forEach((note, index) => {
      const timer = setTimeout(() => { timers.delete(timer); if (active && sound) choir.sing(note, index); }, index * (show.pace ?? 405));
      timers.add(timer);
    });
  }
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
    const heading = document.createElement('h2'); heading.textContent = title; header.append(image, heading);
    const helpToggle = document.createElement('button'); helpToggle.textContent = helpOpen ? 'Hide help' : 'How to play';
    helpToggle.style.marginLeft = 'auto'; helpToggle.setAttribute('aria-expanded', String(helpOpen));
    helpToggle.onclick = () => { helpOpen = !helpOpen; render(); };
    header.append(helpToggle); root.append(style, header);
    if (helpOpen) {
      const helpPanel = document.createElement('div');
      helpPanel.dataset.stageHelp = '';
      helpPanel.style.cssText = 'border:1px solid var(--line);border-radius:8px;padding:10px 14px;font-size:14px;line-height:1.45';
      // Per-format instructions from the engine; the frame format wins once a
      // show is running (it can differ from the slug default, e.g. murder sets).
      const format = typeof state.frame?.format === 'string' ? state.frame.format : SLUG_FORMAT[slug];
      helpPanel.innerHTML = board.help(format);
      root.append(helpPanel);
    }
    if (slug === 'borrowed-voices') {
      const toggle = document.createElement('button'); toggle.textContent = mix ? 'Disable mix' : 'Enable mix'; toggle.disabled = !active || audioBusy || !state.frame?.show;
      toggle.onclick = () => {
        if (mix) { closeMix(); render(); return; }
        if (audioBusy) return;
        audioBusy = true;
        const next = new AudioContext();
        void next.resume().then(() => {
          if (!active) { void next.close(); return; }
          audio = next; mix = new JamMix(next); syncMix();
          if (mix) releaseAudio = context?.media?.claimAudioPlayback?.();
        }).catch(() => { message = 'Audio unavailable'; void next.close(); }).finally(() => { audioBusy = false; render(); });
      };
      root.append(toggle);
    }
    if (slug === 'pirate-choir') {
      const toggle = document.createElement('button'); toggle.textContent = sound ? 'Sound off' : 'Sound on'; toggle.disabled = audioBusy || !active;
      toggle.setAttribute('aria-pressed', String(sound));
      toggle.onclick = () => {
        if (audioBusy) return;
        if (sound) { sound = false; hush(); render(); return; }
        audioBusy = true;
        void choir.unlock().then(enabled => { sound = enabled && active; if (sound) play(); else choir.hush(); })
          .finally(() => { audioBusy = false; render(); });
      };
      root.append(toggle);
    }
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
    if (show?.finished && (frame.format === 'show' || frame.format === 'radio' || frame.format === 'jam')) {
      for (const line of show.credits ?? []) { const text = document.createElement('p'); text.textContent = line; panel.append(text); }
      if (context.role === 'host') {
        const reset = document.createElement('button'); reset.textContent = 'Back to lobby'; reset.onclick = () => void submit('command', { op: 'reset' }); panel.append(reset);
      }
    } else panel.innerHTML = board.board(frame, false);
    if (frame.format === 'jam' && show && !show.finished) {
      const jam = show as unknown as { choices: string[]; canMix: boolean; canLevel: boolean; target: string; strips: Array<{ id: string; preset: number; wet: number }> };
      const strip = jam.strips.find(item => item.id === jam.target);
      const effect = document.createElement('select'); effect.setAttribute('aria-label', 'Voice effect');
      jam.choices.forEach((label, index) => effect.add(new Option(label, String(index))));
      effect.value = String(strip?.preset ?? 0); effect.disabled = !jam.canMix || pending;
      effect.onchange = () => void submit('command', { op: 'submit', choice: Number(effect.value) });
      const wet = document.createElement('input'); wet.type = 'range'; wet.min = '0'; wet.max = '100'; wet.value = String(strip?.wet ?? 0);
      wet.setAttribute('aria-label', 'Wet mix'); wet.disabled = !jam.canLevel || pending;
      wet.onchange = () => void submit('command', { op: 'submit', wet: Number(wet.value) });
      const test = document.createElement('button'); test.textContent = 'Test tone'; test.disabled = !mix;
      test.onclick = () => { const id = jam.target ?? jam.strips[0]?.id; if (id) mix?.test(id); };
      panel.append(effect, wet, test);
      const channels = document.createElement('ul'); channels.setAttribute('aria-label', 'Voice channels');
      for (const route of jam.strips) { const item = document.createElement('li'); item.textContent = `${jam.choices[route.preset]} | ${route.wet}%`; channels.append(item); }
      panel.append(channels);
    }
    for (const button of panel.querySelectorAll<HTMLButtonElement>('button[data-do]')) {
      const op = button.dataset.do!;
      if (op === 'roomSets' || op === 'credits') { button.remove(); continue; }
      button.disabled ||= pending || !active;
      button.onclick = () => {
        if (op === 'repeat') { play(); return; }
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
    state = snapshot.state as StageView;
    syncMix();
    const show = state.frame?.show as { musicCue?: number[] } | null;
    const cue = `${state.frame?.turn}:${JSON.stringify(show?.musicCue)}`;
    if (cue !== lastCue) { lastCue = cue; play(); }
    render();
  }
  return {
    async initialize(next) {
      context = next; root = document.createElement('section'); root.dataset.game = slug; root.dataset.stageGame = '';
      root.style.cssText = 'width:100%;max-width:900px;min-width:0;display:grid;gap:10px;padding:12px;overflow-wrap:anywhere';
      next.mountElement.append(root); unsubscribe = next.onSnapshot(receive); receive(await next.getSnapshot());
      offMedia = next.media?.onChange(syncMix);
    },
    async start() { active = true; render(); }, async pause() { active = false; hush(); closeMix(); render(); }, async resume() { active = true; render(); },
    async stop() { active = false; hush(); closeMix(); }, async dispose() { active = false; hush(); closeMix(); offMedia?.(); choir.close(); unsubscribe?.(); root?.remove(); root = undefined; context = undefined; },
  };
}