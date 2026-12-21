import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { DunnoSnapshot } from '../src/index.js';

export function create(): GamePlugin {
  let context: GameContext | undefined;
  let root: HTMLElement | undefined;
  let snapshot: DunnoSnapshot | undefined;
  let unsubscribe: (() => void) | undefined;
  let interval: ReturnType<typeof setInterval> | undefined;
  let active = false;
  let pending = false;
  let message = '';
  let serverOffset = 0;
  let speechEnabled = false;
  let spokenTurn = -1;
  const gameUrl = new URL(import.meta.url);
  const artUrl = new URL('trivia.svg', gameUrl).href;

  async function submit(type: string, payload: unknown = {}): Promise<void> {
    if (!active || pending || !context) return;
    pending = true;
    message = '';
    render();
    try {
      const receipt = await context.submitAction({ actionId: crypto.randomUUID(), type, payload });
      if (receipt.status === 'rejected') message = receipt.error?.message ?? 'Action rejected';
    } catch (error) { message = String(error); }
    finally { pending = false; render(); }
  }

  function button(label: string, action: () => void, disabled = false): HTMLButtonElement {
    const element = document.createElement('button');
    element.textContent = label;
    element.disabled = disabled || pending || !active;
    element.onclick = action;
    return element;
  }

  function render(): void {
    if (!root || !context) return;
    root.replaceChildren();
    const header = document.createElement('header');
    header.style.cssText = 'display:flex;align-items:center;gap:18px;flex-wrap:wrap';
    const art = document.createElement('img');
    art.src = artUrl;
    art.alt = 'Alec Tribeck from Neptune';
    art.width = 88;
    art.height = 88;
    const heading = document.createElement('div');
    const title = document.createElement('h2');
    title.textContent = 'Dunno';
    title.style.cssText = 'font-size:28px;margin:0';
    const subtitle = document.createElement('p');
    subtitle.textContent = 'Alec Tribeck from Neptune';
    subtitle.style.cssText = 'margin:6px 0;color:var(--muted)';
    heading.append(title, subtitle);
    header.append(art, heading);
    root.append(header);
    if (!snapshot) return;
    const state = snapshot;
    const me = context.participantId ?? '';
    const seated = Object.hasOwn(state.players, me);
    const phase = document.createElement('p');
    phase.textContent = state.phase === 'idle' ? 'Five questions | 30 seconds each' : `Question ${state.round} / 5`;
    root.append(phase);
    const clock = document.createElement('output');
    clock.dataset.quizClock = '';
    root.append(clock);
    updateClock();
    const prompt = document.createElement('h3');
    prompt.textContent = state.prompt;
    prompt.style.cssText = 'font-size:22px;line-height:1.4;margin:8px 0;overflow-wrap:anywhere';
    root.append(prompt);
    const options = document.createElement('div');
    options.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px';
    state.options.forEach((option, choice) => {
      const answer = button(option, () => void submit('answer', { turn: state.turn, choice }),
        !seated || state.phase !== 'playing' || state.players[me]?.answered === true);
      answer.dataset.choice = String(choice);
      answer.style.cssText = 'min-height:54px;white-space:normal;overflow-wrap:anywhere;text-align:left';
      if (state.phase === 'reveal' && state.correct === choice) answer.style.borderColor = '#2dd4a7';
      options.append(answer);
    });
    root.append(options);
    const result = document.createElement('p');
    result.setAttribute('role', 'status');
    result.textContent = message || (state.phase === 'reveal'
      ? `Answer: ${state.options[state.correct!]}`
      : seated && state.players[me]?.answered ? 'Answer locked' : '');
    root.append(result);
    const controls = document.createElement('div');
    controls.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap';
    if (!seated && context.role !== 'observer') controls.append(button('Take a seat', () => void submit('ready'), state.phase === 'playing'));
    if (context.role === 'host') controls.append(button(state.phase === 'idle' ? 'Start quiz' : state.round === 5 ? 'Play again' : 'Next question',
      () => void submit('next', { turn: state.turn }), state.phase === 'playing' || !Object.keys(state.players).length));
    const voice = button(speechEnabled ? 'Voice on' : 'Voice off', () => {
      speechEnabled = !speechEnabled;
      if (!speechEnabled) speechSynthesis.cancel();
      else speak();
      render();
    }, !('speechSynthesis' in window));
    voice.setAttribute('aria-pressed', String(speechEnabled));
    controls.append(voice);
    root.append(controls);
    const scores = document.createElement('ul');
    scores.setAttribute('aria-label', 'Quiz scores');
    scores.style.cssText = 'list-style:none;padding:0;display:grid;gap:8px';
    Object.entries(state.players).forEach(([id, player], index) => {
      const row = document.createElement('li');
      row.textContent = `${id === me ? 'You' : `Player ${index + 1}`} | ${player.points} points${state.phase === 'playing' && player.answered ? ' | Answered' : ''}`;
      scores.append(row);
    });
    root.append(scores);
    if (state.phase === 'reveal' && state.round === 5) {
      const highest = Math.max(...Object.values(state.players).map(player => player.points));
      const final = document.createElement('p');
      final.textContent = `Quiz complete | Top score ${highest} / 5`;
      root.append(final);
    }
  }
  function updateClock(): void {
    const clock = root?.querySelector<HTMLOutputElement>('[data-quiz-clock]');
    if (clock && snapshot) clock.value = snapshot.phase === 'playing'
      ? `${Math.max(0, Math.ceil((snapshot.deadline - (Date.now() + serverOffset)) / 1000))}s` : '';
  }
  function speak(): void {
    if (!speechEnabled || !snapshot || !active || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const text = snapshot.phase === 'playing' ? `${snapshot.prompt} ${snapshot.options.join('. ')}`
      : snapshot.phase === 'reveal' ? `The answer is ${snapshot.options[snapshot.correct!]}` : 'Five questions. One point each.';
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.pitch = 0.84;
    utterance.rate = 0.97;
    speechSynthesis.speak(utterance);
  }
  function receive(next: GameSnapshot): void {
    if (next.gameInstanceId !== context?.gameInstanceId || !next.state) return;
    const previousPhase = snapshot?.phase;
    snapshot = next.state as DunnoSnapshot;
    const timestamp = Date.parse(next.serverTime);
    if (Number.isFinite(timestamp)) serverOffset = timestamp - Date.now();
    if (spokenTurn !== snapshot.turn || previousPhase !== snapshot.phase) {
      spokenTurn = snapshot.turn;
      speak();
    }
    render();
  }
  return {
    async initialize(next) {
      context = next;
      root = document.createElement('section');
      root.dataset.game = 'dunno';
      root.style.cssText = 'width:100%;max-width:760px;min-width:0;display:grid;gap:8px;padding:12px';
      context.mountElement.append(root);
      unsubscribe = context.onSnapshot(receive);
      receive(await context.getSnapshot());
    },
    async start() { active = true; interval = setInterval(updateClock, 200); render(); },
    async pause() { active = false; if (speechEnabled) speechSynthesis.cancel(); render(); },
    async resume() { active = true; render(); },
    async stop() { active = false; clearInterval(interval); if (speechEnabled) speechSynthesis.cancel(); },
    async dispose() {
      active = false;
      clearInterval(interval);
      if (speechEnabled) speechSynthesis.cancel();
      unsubscribe?.();
      root?.remove();
      root = undefined; context = undefined;
    },
  };
}