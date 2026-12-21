import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { ImprovState } from '../src/index.js';
import { cards } from '../src/cards.mjs';

export function create(): GamePlugin {
  let context: GameContext | undefined;
  let root: HTMLElement | undefined;
  let state: ImprovState | undefined;
  let unsubscribe: (() => void) | undefined;
  let active = false;
  let pending = false;
  let message = '';
  let draft = '';
  let filter = '';
  let voice = false;
  let exerciseName = '', groupRule = '', soloRule = '';

  async function submit(type: string, values: Record<string, unknown> = {}): Promise<void> {
    if (!context || !state || !active || pending) return;
    pending = true; message = '';
    try {
      const receipt = await context.submitAction({ actionId: crypto.randomUUID(), type, payload: { scene: state.scene, beat: state.beat, ...values } });
      if (receipt.status === 'rejected') message = receipt.error?.message ?? 'Action rejected';
      else if (type === 'offer') draft = '';
    } catch (error) { message = String(error); }
    finally { pending = false; render(); }
  }
  function button(text: string, handler: () => void, disabled = false): HTMLButtonElement {
    const element = document.createElement('button'); element.textContent = text;
    element.disabled = disabled || pending || !active; element.onclick = handler; return element;
  }
  function field(label: string, value: string, change: (text: string) => void, maxLength: number): HTMLInputElement {
    const input = document.createElement('input'); input.setAttribute('aria-label', label); input.placeholder = label;
    input.value = value; input.maxLength = maxLength; input.oninput = () => change(input.value);
    input.style.cssText = 'width:100%;box-sizing:border-box;min-width:0'; return input;
  }
  function render(): void {
    if (!context || !root || !state) return;
    const focused = root.contains(document.activeElement) ? document.activeElement?.getAttribute('aria-label') : null;
    root.replaceChildren();
    const header = document.createElement('header'); header.style.cssText = 'display:flex;gap:16px;align-items:center';
    const art = document.createElement('img'); art.src = new URL('improv.svg', import.meta.url).href; art.alt = ''; art.width = art.height = 80;
    const title = document.createElement('h2'); title.textContent = 'Improv Studio'; header.append(art, title); root.append(header);
    const seated = state.players.includes(context.participantId ?? '');
    const controls = document.createElement('div'); controls.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
    if (context.role !== 'observer') controls.append(button(seated ? 'Leave cast' : 'Join cast', () => void submit(seated ? 'leave' : 'ready')));
    const voiceButton = button(voice ? 'Voice on' : 'Read aloud', () => {
      voice = !voice;
      if (voice) {
        const speech = new SpeechSynthesisUtterance(state!.players.length < state!.exercise.min ? state!.exercise.solo : state!.exercise.play);
        speechSynthesis.speak(speech);
      } else speechSynthesis.cancel();
      render();
    }, !('speechSynthesis' in window));
    voiceButton.setAttribute('aria-pressed', String(voice)); controls.append(voiceButton); root.append(controls);
    const name = document.createElement('h3'); name.textContent = state.exercise.name; name.dataset.exercise = ''; root.append(name);
    const rule = document.createElement('p'); rule.textContent = state.players.length < state.exercise.min ? state.exercise.solo : state.exercise.play; root.append(rule);
    const counter = document.createElement('p'); counter.textContent = `Scene ${state.scene} | Turn ${state.beat} | ${state.players.length} in cast`; root.append(counter);
    const offer = document.createElement('form'); offer.style.cssText = 'display:grid;gap:8px';
    offer.append(field('Your line', draft, value => { draft = value; }, 200));
    const send = button('Send offer', () => {}, !seated); send.type = 'submit'; offer.append(send);
    offer.onsubmit = event => { event.preventDefault(); void submit('offer', { text: draft }); };
    root.append(offer, button('Next turn', () => void submit('offer', { text: '' }), !seated));
    const history = document.createElement('ol'); history.setAttribute('aria-label', 'Scene offers');
    for (const entry of state.offers) {
      const item = document.createElement('li'); item.textContent = `${entry.actorId === context.participantId ? 'You' : `Player ${state.players.indexOf(entry.actorId) + 1}`}: ${entry.text || '(silent turn)'}`;
      history.append(item);
    }
    root.append(history);
    const search = field('Find exercises', filter, value => { filter = value; render(); }, 100); root.append(search);
    const select = document.createElement('select'); select.setAttribute('aria-label', 'Exercise'); select.style.cssText = 'max-width:100%;width:100%';
    cards.forEach((card, index) => {
      if (`${card.name} ${card.focus} ${card.tradition}`.toLowerCase().includes(filter.toLowerCase())) select.add(new Option(card.name!, String(index)));
    });
    root.append(select, button('Start exercise', () => void submit('select', { index: Number(select.value) }), !seated || !select.options.length));
    const custom = document.createElement('details'); const summary = document.createElement('summary'); summary.textContent = 'Write an exercise';
    const form = document.createElement('form'); form.style.cssText = 'display:grid;gap:8px';
    form.append(field('Exercise name', exerciseName, value => { exerciseName = value; }, 65),
      field('Group rule', groupRule, value => { groupRule = value; }, 360), field('Solo rule', soloRule, value => { soloRule = value; }, 360));
    const save = button('Share exercise', () => {}, !seated); save.type = 'submit'; form.append(save);
    form.onsubmit = event => { event.preventDefault(); void submit('custom', { card: {
      name: exerciseName, play: groupRule, solo: soloRule, focus: 'Custom', tradition: 'My exercises', min: 2,
    } }); };
    custom.append(summary, form); root.append(custom);
    const status = document.createElement('p'); status.setAttribute('role', 'status'); status.textContent = message; root.append(status);
    if (focused === 'Your line' || focused === 'Find exercises') root.querySelector<HTMLInputElement>(`input[aria-label="${focused}"]`)?.focus();
  }
  function receive(snapshot: GameSnapshot): void {
    if (snapshot.gameInstanceId !== context?.gameInstanceId || !snapshot.state) return;
    state = snapshot.state as ImprovState; render();
  }
  return {
    async initialize(next) {
      context = next; root = document.createElement('section'); root.dataset.game = 'improv';
      root.style.cssText = 'display:grid;gap:10px;width:100%;max-width:760px;min-width:0;padding:12px;overflow-wrap:anywhere';
      context.mountElement.append(root); unsubscribe = context.onSnapshot(receive); receive(await context.getSnapshot());
    },
    async start() { active = true; render(); },
    async pause() { active = false; if (voice) speechSynthesis.cancel(); render(); },
    async resume() { active = true; render(); },
    async stop() { active = false; if (voice) speechSynthesis.cancel(); },
    async dispose() { active = false; if (voice) speechSynthesis.cancel(); unsubscribe?.(); root?.remove(); root = undefined; context = undefined; },
  };
}