import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { MafiaView } from '../src/index.js';

export function create(): GamePlugin {
  let context: GameContext | undefined;
  let root: HTMLElement | undefined;
  let state: MafiaView | undefined;
  let unsubscribe: (() => void) | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let active = false;
  let pending = false;
  let message = '';
  let chat = '';
  let seats = 5;
  let offset = 0;
  const art = new URL('mafia.svg', import.meta.url).href;

  async function submit(type: string, payload: Record<string, unknown> = {}): Promise<void> {
    if (!context || !active || pending) return;
    pending = true; message = '';
    const table = state?.table;
    render();
    try {
      const receipt = await context.submitAction({ actionId: crypto.randomUUID(), type,
        payload: { game: table?.game, turn: table?.turn, ...payload } });
      if (receipt.status === 'rejected') message = receipt.error?.message ?? 'Action rejected';
      else if (type === 'chat') chat = '';
    } catch (error) { message = String(error); }
    finally { pending = false; render(); }
  }
  function button(label: string, handler: () => void, disabled = false): HTMLButtonElement {
    const element = document.createElement('button'); element.textContent = label;
    element.disabled = !active || pending || disabled; element.onclick = handler;
    return element;
  }
  function paragraph(text: string): HTMLParagraphElement {
    const element = document.createElement('p'); element.textContent = text; return element;
  }
  function updateClock(): void {
    const clock = root?.querySelector<HTMLOutputElement>('[data-clock]');
    const table = state?.publicTable;
    if (clock) clock.value = table?.deadline ? `${Math.max(0, Math.ceil((table.deadline - Date.now() - offset) / 1000))}s` : '';
  }
  function render(): void {
    if (!root || !context || !state) return;
    const focused = root.contains(document.activeElement) && document.activeElement?.getAttribute('aria-label') === 'Discussion message';
    root.replaceChildren();
    const header = document.createElement('header'); header.style.cssText = 'display:flex;gap:16px;align-items:center';
    const image = document.createElement('img'); image.src = art; image.alt = ''; image.width = image.height = 80;
    const title = document.createElement('h2'); title.textContent = 'Mafia'; header.append(image, title); root.append(header);
    const table = state.table;
    const publicTable = state.publicTable;
    const seated = state.players.includes(context.participantId ?? '');
    const controls = document.createElement('div'); controls.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center';
    if (context.role !== 'observer') controls.append(button(seated ? 'Leave seat' : 'Take a seat',
      () => void submit(seated ? 'leave' : 'ready'), !seated && !!publicTable && !publicTable.winner));
    if (context.role === 'host' && (!publicTable || publicTable.winner)) {
      const count = document.createElement('select'); count.setAttribute('aria-label', 'Table seats');
      for (const number of [5, 6, 7, 8]) count.add(new Option(`${number} seats`, String(number)));
      count.value = String(seats); count.onchange = () => { seats = Number(count.value); };
      controls.append(count, button('Deal roles', () => void submit('deal', { seats }), !state.players.length));
    }
    root.append(controls);
    const status = paragraph(message); status.setAttribute('role', 'status'); root.append(status);
    if (!publicTable) {
      const waiting = paragraph(`${state.players.length} players seated`); waiting.dataset.seated = '';
      root.append(waiting); return;
    }
    root.dataset.phase = publicTable.phase;
    root.dataset.turn = String(publicTable.turn);
    const phase = paragraph(`Day ${publicTable.day} | ${publicTable.phase}`); root.append(phase);
    const clock = document.createElement('output'); clock.dataset.clock = ''; root.append(clock); updateClock();
    const identity = paragraph(table ? `${table.people[table.me]!.name} | Your role: ${table.role}` : 'Spectating');
    identity.dataset.role = ''; root.append(identity);
    if (table?.notes.length) {
      const notes = document.createElement('ul'); notes.setAttribute('aria-label', 'Private investigation notes');
      for (const note of table.notes) { const item = document.createElement('li'); item.textContent = note; notes.append(item); }
      root.append(notes);
    }
    const players = document.createElement('ul'); players.setAttribute('aria-label', 'Mafia table');
    players.style.cssText = 'list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:10px';
    (table?.people ?? publicTable.people).forEach((person, index) => {
      const item = document.createElement('li'); item.style.cssText = 'padding:10px;border:1px solid var(--line);border-radius:6px';
      item.textContent = `${person.name}${person.id === context!.participantId ? ' (you)' : person.id ? '' : ' (bot)'} | ${person.alive ? 'Alive' : 'Out'}${person.role ? ` | ${person.role}` : ''}`;
      if (table && table.people[table.me]!.alive && !table.winner && table.choices.includes(index)) {
        if (table.phase !== 'discuss') {
          const action = button(`${table.phase === 'vote' ? 'Vote for' : 'Choose'} ${person.name}`, () => void submit('choose', { target: index }));
          action.dataset.mafiaChoice = String(index); item.append(action);
        } else if (table.accused === null) item.append(button(`Accuse ${person.name}`, () => void submit('accuse', { target: index })));
      }
      players.append(item);
    });
    root.append(players);
    if (table && !table.winner && table.people[table.me]!.alive && !table.chosen
      && (table.phase === 'discuss' || (table.phase === 'night' && table.role === 'Town'))) {
      const next = button(table.phase === 'night' ? 'Sleep' : 'Ready to vote', () => void submit('choose', { target: null }));
      next.dataset.mafiaChoice = 'null'; root.append(next);
    }
    if (table?.chosen && !table.winner) root.append(paragraph('Choice locked'));
    if (table?.phase === 'discuss' && table.people[table.me]!.alive && table.canChat) {
      const form = document.createElement('form'); form.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
      const input = document.createElement('input'); input.setAttribute('aria-label', 'Discussion message'); input.maxLength = 160; input.value = chat;
      input.style.cssText = 'min-width:0;flex:1'; input.oninput = () => { chat = input.value; };
      const send = button('Send message', () => {}); send.type = 'submit';
      form.onsubmit = event => { event.preventDefault(); void submit('chat', { text: chat }); };
      form.append(input, send); root.append(form);
    }
    const discussion = document.createElement('ul'); discussion.setAttribute('aria-label', 'Public discussion');
    for (const line of publicTable.discussion) { const item = document.createElement('li'); item.textContent = line; discussion.append(item); }
    const history = document.createElement('ol'); history.setAttribute('aria-label', 'Game events');
    for (const line of publicTable.log) { const item = document.createElement('li'); item.textContent = line; history.append(item); }
    root.append(discussion, history);
    if (publicTable.winner) { const winner = paragraph(`${publicTable.winner} wins`); winner.dataset.winner = ''; root.append(winner); }
    if (focused) root.querySelector<HTMLInputElement>('input[aria-label="Discussion message"]')?.focus();
  }
  function receive(snapshot: GameSnapshot): void {
    if (snapshot.gameInstanceId !== context?.gameInstanceId || !snapshot.state) return;
    state = snapshot.state as MafiaView; offset = Date.parse(snapshot.serverTime) - Date.now(); render();
  }
  return {
    async initialize(next) {
      context = next; root = document.createElement('section'); root.dataset.game = 'mafia';
      root.style.cssText = 'display:grid;gap:10px;width:100%;max-width:900px;min-width:0;padding:12px;overflow-wrap:anywhere';
      context.mountElement.append(root); unsubscribe = context.onSnapshot(receive); receive(await context.getSnapshot());
    },
    async start() { active = true; timer = setInterval(updateClock, 200); render(); },
    async pause() { active = false; render(); },
    async resume() { active = true; render(); },
    async stop() { active = false; clearInterval(timer); },
    async dispose() { active = false; clearInterval(timer); unsubscribe?.(); root?.remove(); root = undefined; context = undefined; },
  };
}