import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { SemanticState, Cue } from '../src/index.js';
import { tones, intents, stories } from '../src/scene.mjs';
import { Atmosphere, rosette } from './instruments.mjs';

export function create(): GamePlugin {
  let context: GameContext | undefined, root: HTMLElement | undefined;
  let state: SemanticState | undefined, unsubscribe: (() => void) | undefined;
  let active = false, pending = false, soundBusy = false;
  let text = '', message = '';
  const music = new Atmosphere();
  let resize: ResizeObserver | undefined;
  async function submit(type: string, payload: Record<string, unknown> = {}) {
    if (!context || !active || pending) return;
    pending = true; message = '';
    try {
      const result = await context.submitAction({ actionId: crypto.randomUUID(), type, payload });
      if (result.status === 'rejected') message = result.error?.message ?? 'Action rejected';
      else if (type === 'line') text = '';
    } catch (error) { message = String(error); }
    finally { pending = false; render(); }
  }
  function button(label: string, handler: () => void, disabled = false) {
    const element = document.createElement('button'); element.textContent = label;
    element.disabled = !active || pending || disabled; element.onclick = handler; return element;
  }
  function draw() {
    const canvas = root?.querySelector('canvas');
    if (!canvas || !state) return;
    canvas.style.background = state.score.mode === 'blackout' ? '#000' : tones[state.score.cue.tone as keyof typeof tones].ink;
    if (state.score.mode === 'blackout') canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    else rosette(canvas, 0, state.score.cue);
  }
  function render() {
    if (!root || !context || !state) return;
    const focused = root.querySelector('textarea') === document.activeElement;
    root.replaceChildren(); root.dataset.mode = state.score.mode;
    const heading = document.createElement('h2'); heading.textContent = 'Semantic Systems'; root.append(heading);
    const canvas = document.createElement('canvas'); canvas.setAttribute('aria-label', 'Shared semantic light pattern');
    canvas.style.cssText = 'width:100%;height:260px;display:block'; root.append(canvas); draw();
    const cue = document.createElement('p'); cue.dataset.cue = ''; cue.textContent = `${state.score.mode} | ${state.score.cue.tone} | ${state.score.cue.intent} | ${state.score.cue.story}`; root.append(cue);
    const sound = button(music.enabled ? 'Tones off' : 'Tones on', () => {
      if (soundBusy) return;
      soundBusy = true;
      void music.toggle().then(() => { if (!active) music.close(); else if (state) music.play(state.score); })
        .catch(() => { message = 'Could not start sound'; }).finally(() => { soundBusy = false; render(); });
    }, soundBusy); sound.setAttribute('aria-pressed', String(music.enabled)); root.append(sound);
    if (context.role !== 'observer') {
      const form = document.createElement('form'); form.style.cssText = 'display:grid;gap:8px';
      const input = document.createElement('textarea'); input.setAttribute('aria-label', 'Your line'); input.maxLength = 360; input.rows = 3; input.value = text;
      input.style.cssText = 'width:100%;box-sizing:border-box'; input.oninput = () => { text = input.value; };
      const send = button('Send line', () => {}); send.type = 'submit';
      form.onsubmit = event => { event.preventDefault(); void submit('line', { text, turn: crypto.randomUUID() }); };
      form.append(input, send); root.append(form);
    }
    if (context.role === 'host') {
      const modes = document.createElement('div'); modes.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
      for (const mode of ['live', 'hold', 'blackout']) {
        const control = button(mode[0]!.toUpperCase() + mode.slice(1), () => void submit('conduct', { mode }));
        control.setAttribute('aria-pressed', String(state.score.mode === mode)); modes.append(control);
      }
      modes.append(button('Clear lines', () => void submit('clear'))); root.append(modes);
    }
    if (state.score.last && state.score.last.who === context.participantId && state.score.last.canRefine) {
      const form = document.createElement('form'); form.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
      const selectors: Partial<Record<keyof Cue, HTMLSelectElement>> = {};
      for (const [key, values] of [['tone', Object.keys(tones)], ['intent', intents], ['story', stories]] as const) {
        const select = document.createElement('select'); select.setAttribute('aria-label', key);
        for (const value of values) select.add(new Option(value, value)); select.value = state.score.next[key];
        selectors[key] = select; form.append(select);
      }
      const refine = button('Refine cue', () => {}); refine.type = 'submit'; form.append(refine);
      form.onsubmit = event => { event.preventDefault(); void submit('refine', { turn: state!.score.last!.turn,
        cue: { tone: selectors.tone!.value, intent: selectors.intent!.value, story: selectors.story!.value } }); };
      root.append(form);
    }
    const history = document.createElement('ul'); history.setAttribute('aria-label', 'Shared lines');
    for (const line of state.lines) { const item = document.createElement('li'); item.textContent = `${line.actorId === context.participantId ? 'You' : 'Player'}: ${line.text}`; history.append(item); }
    root.append(history);
    const status = document.createElement('p'); status.setAttribute('role', 'status'); status.textContent = message; root.append(status);
    if (focused) root.querySelector('textarea')?.focus();
  }
  function receive(snapshot: GameSnapshot) {
    if (snapshot.gameInstanceId !== context?.gameInstanceId || !snapshot.state) return;
    state = snapshot.state as SemanticState; if (active) music.play(state.score); render();
  }
  return {
    async initialize(next) { context = next; root = document.createElement('section'); root.dataset.game = 'semantic';
      root.style.cssText = 'display:grid;gap:10px;width:100%;max-width:800px;min-width:0;padding:12px;overflow-wrap:anywhere';
      next.mountElement.append(root); resize = new ResizeObserver(draw); resize.observe(root);
      unsubscribe = next.onSnapshot(receive); receive(await next.getSnapshot()); },
    async start() { active = true; render(); }, async pause() { active = false; music.close(); render(); },
    async resume() { active = true; render(); }, async stop() { active = false; music.close(); },
    async dispose() { active = false; music.close(); resize?.disconnect(); unsubscribe?.(); root?.remove(); root = undefined; context = undefined; },
  };
}