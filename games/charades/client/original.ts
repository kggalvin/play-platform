import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { CharadesView } from '../src/index.js';

export function create(): GamePlugin {
  let context: GameContext | undefined, root: HTMLElement | undefined, shadow: ShadowRoot | undefined;
  let state: CharadesView | undefined, offSnapshot: (() => void) | undefined, offMedia: (() => void) | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let active = false, disposed = false, pending = false, offset = 0, message = '';
  const figures = new Map<string, { element: HTMLElement; video: HTMLVideoElement; caption: HTMLElement; track?: MediaStreamTrack }>();
  const assets = new URL('../../original-games/playtest/', import.meta.url);
  const element = <Element extends HTMLElement>(id: string) => shadow!.querySelector<Element>(`#${id}`)!;

  async function submit(type: string, fields: Record<string, unknown> = {}): Promise<void> {
    if (!context || !state || !active || pending) return;
    pending = true; message = ''; render();
    try {
      const result = await context.submitAction({ actionId: crypto.randomUUID(), type, payload: { turn: state.turn, ...fields } });
      if (result.status === 'rejected') message = result.error?.message ?? 'Action rejected';
      else if (type === 'guess') element<HTMLInputElement>('guess').value = '';
      else if (type === 'deck') { message = 'Prompt deck saved'; element<HTMLDialogElement>('editor').close(); }
    } catch (error) { message = String(error); }
    finally { pending = false; render(); }
  }
  function clock(): void {
    if (shadow && state && !disposed) element('timer').textContent = state.phase === 'playing'
      ? `${Math.max(0, Math.ceil((state.deadline - Date.now() - offset) / 1000))}s` : state.phase === 'idle' ? '60s' : 'End';
  }
  function media(): void {
    if (!context) return;
    const tracks = active ? context.media?.tracks() ?? [] : [];
    for (const [id, figure] of figures) {
      const track = tracks.find(item => item.participantId === id && item.track.kind === 'video')?.track;
      if (figure.track !== track) {
        figure.video.pause(); figure.track = track; figure.video.srcObject = track ? new MediaStream([track]) : null;
        if (track) void figure.video.play().catch(() => {});
      }
      figure.element.classList.toggle('live', !!track);
    }
  }
  function render(): void {
    if (!state || !context || !shadow || disposed) return;
    const me = context.participantId ?? '';
    const seated = state.players.some(player => player.id === me), actor = state.actor === me, playing = state.phase === 'playing';
    root!.dataset.phase = state.phase;
    element('round').textContent = `Round ${state.turn} | ${state.phase}`;
    element('count').textContent = `${state.players.length} / 5`;
    element('prompt').textContent = state.prompt ?? (playing ? 'Guess the performance' : 'Ready for the next actor');
    element('rule').textContent = playing ? actor ? 'Your prompt' : 'Who can guess it?' : '';
    element('notice').textContent = message || state.reason;
    const blocked = pending || !active;
    for (const id of ['take-seat', 'leave-seat', 'next', 'pass', 'save-deck', 'guess-send', 'solo-award']) element<HTMLButtonElement>(id).disabled = blocked;
    element('take-seat').hidden = seated || context.role === 'observer'; element<HTMLButtonElement>('take-seat').disabled ||= playing;
    element('leave-seat').hidden = !seated;
    element('next').hidden = context.role !== 'host'; element<HTMLButtonElement>('next').disabled ||= playing || state.players.length === 0;
    element('waiting').hidden = context.role === 'host' || playing;
    element('pass').hidden = !actor || !playing;
    element('solo-award').hidden = !actor || !playing || state.players.length !== 1;
    element('guesser').hidden = !playing || !seated || actor;
    element('edit').hidden = context.role !== 'host' || playing;
    const guesses = element('guesses'); guesses.replaceChildren();
    for (const [id, text] of Object.entries(state.guesses)) {
      const row = document.createElement('div'); row.textContent = `${id === me ? 'You' : `Player ${state.players.findIndex(player => player.id === id) + 1}`}: ${text}`;
      if (actor && playing) {
        const award = document.createElement('button'); award.textContent = 'Award point'; award.disabled = blocked;
        award.onclick = () => void submit('award', { playerId: id }); row.append(award);
      }
      guesses.append(row);
    }
    for (const [id, figure] of figures) if (!state.players.some(player => player.id === id)) {
      figure.video.pause(); figure.video.srcObject = null; figure.element.remove(); figures.delete(id);
    }
    state.players.forEach((player, index) => {
      let figure = figures.get(player.id);
      if (!figure) {
        const node = document.createElement('figure'); node.setAttribute('role', 'listitem');
        const video = document.createElement('video'); video.muted = video.autoplay = video.playsInline = true;
        const caption = document.createElement('figcaption'); node.append(video, caption); element('people').append(node);
        figure = { element: node, video, caption }; figures.set(player.id, figure);
      }
      figure.element.classList.toggle('actor', player.id === state!.actor);
      figure.caption.textContent = `${player.id === me ? 'You' : `Player ${index + 1}`} | ${player.points} points${player.id === state!.actor ? ' | Actor' : ''}`;
    });
    element('people').dataset.count = String(state.players.length); media(); clock();
  }
  function receive(snapshot: GameSnapshot): void {
    if (snapshot.gameInstanceId !== context?.gameInstanceId || !snapshot.state || disposed) return;
    state = snapshot.state as CharadesView;
    const timestamp = Date.parse(snapshot.serverTime); if (Number.isFinite(timestamp)) offset = timestamp - Date.now();
    render();
  }
  return {
    async initialize(next) {
      context = next; root = document.createElement('section'); root.dataset.game = 'charades'; root.style.cssText = 'display:block;width:100%;min-width:0';
      shadow = root.attachShadow({ mode: 'open' }); context.mountElement.append(root);
      const load = async (file: string) => { const response = await fetch(new URL(file, assets)); if (!response.ok) throw new Error(`Charades interface asset failed: ${file}`); return response.text(); };
      const [html, common, css] = await Promise.all([load('charades.html'), load('party.css'), load('charades.css')]);
      if (disposed) return;
      const parsed = new DOMParser().parseFromString(html, 'text/html');
      parsed.querySelectorAll('script,#door,header,footer,.devices').forEach(node => node.remove());
      const style = document.createElement('style');
      style.textContent = (common + '\n' + css).replaceAll(':root', ':host').replace(/\bbody\b/g, '.original-root')
        .replace(/url\(([^)]+)\)/g, (_, path: string) => `url("${new URL(path.replace(/["']/g, ''), assets).href}")`)
        + '\n:host{display:block;container-type:inline-size}.original-root{padding:16px 0}main{width:93%}h1{font-size:96px;letter-spacing:0}#prompt{font-size:40px;letter-spacing:0}.layout{gap:24px}#next{max-width:100%}@container(max-width:800px){.layout{grid-template-columns:1fr}h1{font-size:72px}}@container(max-width:480px){h1{font-size:52px}#prompt{font-size:28px}#people{grid-template-columns:repeat(2,minmax(0,1fr))}}';
      const body = document.createElement('div'); body.className = 'original-root'; body.append(...Array.from(parsed.body.childNodes)); shadow.append(style, body);
      element('people').setAttribute('role', 'list'); element('people').setAttribute('aria-label', 'Charades scores'); element('prompt').dataset.prompt = '';
      element('guesses').setAttribute('aria-label', 'Guesses');
      const count = document.createElement('span'); count.id = 'count'; element('round').after(count);
      const addButton = (id: string, text: string, type: string) => { const button = document.createElement('button'); button.id = id; button.textContent = text; button.onclick = () => void submit(type); element('next').before(button); };
      addButton('take-seat', 'Take a seat', 'ready'); addButton('leave-seat', 'Leave seat', 'leave'); addButton('solo-award', 'Got it', 'award');
      element<HTMLButtonElement>('solo-award').onclick = () => void submit('award', { playerId: context?.participantId });
      element('next').textContent = 'Draw prompt'; element<HTMLButtonElement>('next').onclick = () => void submit('next');
      element<HTMLButtonElement>('pass').onclick = () => void submit('pass');
      const send = element('guesser').querySelector<HTMLButtonElement>('button')!; send.id = 'guess-send'; send.textContent = 'Guess';
      element<HTMLFormElement>('guesser').onsubmit = event => { event.preventDefault(); void submit('guess', { text: element<HTMLInputElement>('guess').value }); };
      element('edit').textContent = 'Custom prompts'; element<HTMLButtonElement>('edit').onclick = () => element<HTMLDialogElement>('editor').showModal();
      element('deck').setAttribute('aria-label', 'Custom prompts');
      element('custom').querySelector('label.line')?.remove();
      const save = element('custom').querySelector<HTMLButtonElement>('button.primary')!; save.id = 'save-deck'; save.textContent = 'Save prompts';
      element('custom').querySelector('p')!.textContent = 'One prompt per line. Shared with the actor during their turn and with everyone at reveal.';
      element<HTMLFormElement>('custom').onsubmit = event => { event.preventDefault(); void submit('deck', { prompts: element<HTMLTextAreaElement>('deck').value.split(/\r?\n/).map(prompt => prompt.trim()).filter(Boolean) }); };
      element<HTMLButtonElement>('discard').onclick = () => element<HTMLDialogElement>('editor').close();
      offSnapshot = context.onSnapshot(receive); offMedia = context.media?.onChange(media); receive(await context.getSnapshot());
    },
    async start() { active = true; timer = setInterval(clock, 200); render(); },
    async pause() { active = false; media(); render(); },
    async resume() { active = true; render(); },
    async stop() { active = false; clearInterval(timer); media(); },
    async dispose() {
      disposed = true; active = false; clearInterval(timer); offSnapshot?.(); offMedia?.();
      for (const figure of figures.values()) { figure.video.pause(); figure.video.srcObject = null; }
      figures.clear(); root?.remove(); root = undefined; shadow = undefined; context = undefined;
    },
  };
}