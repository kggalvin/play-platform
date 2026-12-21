import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { CharadesView } from '../src/index.js';

export function create(): GamePlugin {
  let context: GameContext | undefined;
  let root: HTMLElement | undefined;
  let state: CharadesView | undefined;
  let unsubscribe: (() => void) | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let active = false;
  let pending = false;
  let message = '';
  let guessText = '';
  let customText = '';
  let offset = 0;
  const imageUrl = new URL('charades.svg', import.meta.url).href;

  async function submit(type: string, fields: Record<string, unknown> = {}): Promise<void> {
    if (!context || !active || pending || !state) return;
    pending = true; message = ''; render();
    try {
      const result = await context.submitAction({ actionId: crypto.randomUUID(), type, payload: { turn: state.turn, ...fields } });
      if (result.status === 'rejected') message = result.error?.message ?? 'Action rejected';
      else if (type === 'guess') guessText = '';
      else if (type === 'deck') message = 'Prompt deck saved';
    } catch (error) { message = String(error); }
    finally { pending = false; render(); }
  }
  function button(text: string, onClick: () => void, disabled = false): HTMLButtonElement {
    const element = document.createElement('button');
    element.textContent = text;
    element.disabled = disabled || pending || !active;
    element.onclick = onClick;
    return element;
  }
  function clock(): void {
    const output = root?.querySelector<HTMLOutputElement>('[data-clock]');
    if (output && state) output.value = state.phase === 'playing'
      ? `${Math.max(0, Math.ceil((state.deadline - Date.now() - offset) / 1000))}s` : '';
  }
  function render(): void {
    if (!root || !context || !state) return;
    const focused = root.contains(document.activeElement) ? (document.activeElement as HTMLElement).getAttribute('aria-label') : null;
    const selection = document.activeElement instanceof HTMLInputElement ? document.activeElement.selectionStart : null;
    root.replaceChildren();
    const image = document.createElement('img');
    image.src = imageUrl; image.alt = ''; image.width = image.height = 80;
    const title = document.createElement('h2'); title.textContent = 'Charades'; title.style.margin = '0';
    const header = document.createElement('header'); header.style.cssText = 'display:flex;align-items:center;gap:16px'; header.append(image, title);
    root.append(header);
    const round = document.createElement('p'); round.textContent = `Round ${state.turn} | ${state.phase}`; root.append(round);
    const output = document.createElement('output'); output.dataset.clock = ''; root.append(output); clock();
    const me = context.participantId ?? '';
    const seated = state.players.some(player => player.id === me);
    const isActor = state.actor === me;
    const prompt = document.createElement('h3');
    prompt.dataset.prompt = '';
    prompt.style.cssText = 'font-size:22px;line-height:1.4;overflow-wrap:anywhere';
    prompt.textContent = state.prompt ?? (state.phase === 'playing' ? 'Guess the performance' : 'Ready for the next actor');
    root.append(prompt);
    const actions = document.createElement('div'); actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px';
    if (!seated && context.role !== 'observer') actions.append(button('Take a seat', () => void submit('ready'), state.phase === 'playing'));
    if (context.role === 'host') actions.append(button('Draw prompt', () => void submit('next'), state.phase === 'playing' || state.players.length === 0));
    if (state.phase === 'playing' && isActor) actions.append(button('Pass', () => void submit('pass')));
    if (seated) actions.append(button('Leave seat', () => void submit('leave')));
    root.append(actions);
    if (state.phase === 'playing' && seated && !isActor) {
      const form = document.createElement('form'); form.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
      const input = document.createElement('input'); input.setAttribute('aria-label', 'Your guess'); input.maxLength = 100; input.value = guessText;
      input.style.cssText = 'min-width:0;flex:1'; input.oninput = () => { guessText = input.value; };
      const send = button('Guess', () => {}, false); send.type = 'submit';
      form.onsubmit = event => { event.preventDefault(); void submit('guess', { text: guessText }); };
      form.append(input, send); root.append(form);
    }
    const guesses = document.createElement('ul'); guesses.setAttribute('aria-label', 'Guesses');
    for (const [id, text] of Object.entries(state.guesses)) {
      const item = document.createElement('li'); item.textContent = `${id === me ? 'You' : `Player ${state.players.findIndex(player => player.id === id) + 1}`}: ${text}`;
      if (isActor && state.phase === 'playing') item.append(button('Award point', () => void submit('award', { playerId: id })));
      guesses.append(item);
    }
    root.append(guesses);
    if (isActor && state.players.length === 1 && state.phase === 'playing') root.append(button('Got it', () => void submit('award', { playerId: me })));
    const scores = document.createElement('ul'); scores.setAttribute('aria-label', 'Charades scores');
    state.players.forEach((player, index) => {
      const item = document.createElement('li');
      item.textContent = `${player.id === me ? 'You' : `Player ${index + 1}`} | ${player.points} points${player.id === state!.actor ? ' | Actor' : ''}`;
      scores.append(item);
    });
    root.append(scores);
    const status = document.createElement('p'); status.setAttribute('role', 'status'); status.textContent = message || state.reason; root.append(status);
    if (context.role === 'host' && state.phase !== 'playing') {
      const details = document.createElement('details');
      const summary = document.createElement('summary'); summary.textContent = 'Custom prompts';
      const text = document.createElement('textarea'); text.setAttribute('aria-label', 'Custom prompts'); text.rows = 4; text.value = customText;
      text.style.cssText = 'display:block;width:100%;box-sizing:border-box;margin:8px 0'; text.oninput = () => { customText = text.value; };
      details.append(summary, text, button('Save prompts', () => void submit('deck', { prompts: customText.split(/\r?\n/).map(prompt => prompt.trim()).filter(Boolean) })));
      root.append(details);
    }
    if (focused === 'Your guess') {
      const input = root.querySelector<HTMLInputElement>('input[aria-label="Your guess"]');
      input?.focus(); if (selection !== null) input?.setSelectionRange(selection, selection);
    }
  }
  function receive(snapshot: GameSnapshot): void {
    if (snapshot.gameInstanceId !== context?.gameInstanceId || !snapshot.state) return;
    state = snapshot.state as CharadesView;
    offset = Date.parse(snapshot.serverTime) - Date.now();
    render();
  }
  return {
    async initialize(next) {
      context = next;
      root = document.createElement('section'); root.dataset.game = 'charades';
      root.style.cssText = 'width:100%;max-width:760px;min-width:0;display:grid;gap:10px;padding:12px';
      context.mountElement.append(root);
      unsubscribe = context.onSnapshot(receive); receive(await context.getSnapshot());
    },
    async start() { active = true; timer = setInterval(clock, 200); render(); },
    async pause() { active = false; render(); },
    async resume() { active = true; render(); },
    async stop() { active = false; clearInterval(timer); },
    async dispose() { active = false; clearInterval(timer); unsubscribe?.(); root?.remove(); root = undefined; context = undefined; },
  };
}