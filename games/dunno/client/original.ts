import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { DunnoSnapshot } from '../src/index.js';

export function create(): GamePlugin {
  let context: GameContext | undefined;
  let root: HTMLElement | undefined;
  let shadow: ShadowRoot | undefined;
  let snapshot: DunnoSnapshot | undefined;
  let unsubscribe: (() => void) | undefined;
  let offMedia: (() => void) | undefined;
  let interval: ReturnType<typeof setInterval> | undefined;
  let active = false, disposed = false, pending = false, speechEnabled = false;
  let message = '', optionsStamp = '', spokenStamp = '';
  let serverOffset = 0;
  const figures = new Map<string, { figure: HTMLElement; video: HTMLVideoElement; caption: HTMLElement; track?: MediaStreamTrack }>();
  const assets = new URL('../../original-games/playtest/', import.meta.url);
  const element = <Element extends HTMLElement>(id: string) => shadow!.querySelector<Element>(`#${id}`)!;

  async function submit(type: string, payload: unknown = {}): Promise<void> {
    if (!active || pending || !context) return;
    pending = true; message = ''; render();
    try {
      const receipt = await context.submitAction({ actionId: crypto.randomUUID(), type, payload });
      if (receipt.status === 'rejected') message = receipt.error?.message ?? 'Action rejected';
    } catch (error) { message = String(error); }
    finally { pending = false; render(); }
  }
  function renderMedia(): void {
    if (!context || !shadow || disposed) return;
    const tracks = active ? context.media?.tracks() ?? [] : [];
    for (const [id, item] of figures) {
      const track = tracks.find(value => value.participantId === id && value.track.kind === 'video')?.track;
      if (track !== item.track) {
        item.video.pause(); item.track = track;
        item.video.srcObject = track ? new MediaStream([track]) : null;
        if (track) void item.video.play().catch(() => {});
      }
      item.figure.classList.toggle('live', !!track);
    }
  }
  function render(): void {
    if (!context || !snapshot || !shadow || disposed) return;
    const state = snapshot, me = context.participantId ?? '';
    const seated = Object.hasOwn(state.players, me), idle = state.phase === 'idle', ended = state.phase === 'reveal';
    root!.dataset.phase = state.phase;
    element('round').textContent = idle ? 'Trivia · 1–5 players' : `Question ${state.round} / 5`;
    element('prompt').textContent = state.prompt;
    element('rule').textContent = idle ? 'Play alone or invite friends. Pick one answer in 30 seconds.'
      : ended ? '' : `${state.players[me]?.answered ? 'Locked in · ' : 'Choose one · '}${Object.values(state.players).filter(player => player.answered).length} / ${Object.keys(state.players).length} answered`;
    element('count').textContent = `${Object.keys(state.players).length} / 5`;
    element('notice').textContent = message;
    const stamp = `${state.turn}-${state.phase}`;
    if (stamp !== optionsStamp) {
      optionsStamp = stamp; element('options').replaceChildren();
      state.options.forEach((option, choice) => {
        const button = document.createElement('button'); button.textContent = option;
        button.dataset.choice = String(choice); button.dataset.letter = 'ABCD'[choice];
        button.onclick = () => void submit('answer', { turn: state.turn, choice });
        element('options').append(button);
      });
    }
    for (const button of Array.from(element('options').querySelectorAll<HTMLButtonElement>('button'))) {
      const choice = Number(button.dataset.choice);
      button.disabled = pending || !active || !seated || state.phase !== 'playing' || state.players[me]?.answered === true;
      button.classList.toggle('correct', ended && state.correct === choice);
      button.setAttribute('aria-pressed', String(ended && state.picks?.[me] === choice));
    }
    element('result').textContent = ended ? `Answer: ${state.options[state.correct!]}` : seated && state.players[me]?.answered ? 'Answer locked' : '';
    const next = element<HTMLButtonElement>('next');
    next.textContent = idle ? 'Start quiz' : state.round === 5 ? 'Play again' : 'Next question';
    next.hidden = context.role !== 'host'; next.disabled = pending || !active || state.phase === 'playing' || !Object.keys(state.players).length;
    element('waiting').hidden = context.role === 'host' || state.phase === 'playing';
    const join = element<HTMLButtonElement>('take-seat');
    join.hidden = seated || context.role === 'observer'; join.disabled = pending || !active || state.phase === 'playing';
    const source = element<HTMLAnchorElement>('source'); source.hidden = !ended || !state.source;
    if (ended && state.source) source.href = state.source;
    element('complete').textContent = ended && state.round === 5 ? `Quiz complete | Top score ${Math.max(...Object.values(state.players).map(player => player.points))} / 5` : '';
    const ids = Object.keys(state.players);
    for (const [id, item] of figures) if (!ids.includes(id)) {
      item.video.pause(); item.video.srcObject = null; item.figure.remove(); figures.delete(id);
    }
    ids.forEach((id, index) => {
      let item = figures.get(id);
      if (!item) {
        const figure = document.createElement('figure'); figure.setAttribute('role', 'listitem');
        const video = document.createElement('video'); video.autoplay = video.playsInline = video.muted = true;
        const caption = document.createElement('figcaption'); figure.append(video, caption);
        item = { figure, video, caption }; figures.set(id, item); element('people').append(figure);
      }
      item.figure.dataset.seat = String(index + 1);
      item.caption.textContent = `${id === me ? 'You' : `Player ${index + 1}`} | ${state.players[id]!.points} points${state.phase === 'playing' && state.players[id]!.answered ? ' | Answered' : ''}`;
    });
    element('people').dataset.count = String(ids.length); renderMedia(); updateClock();
  }
  function updateClock(): void {
    if (!shadow || !snapshot || disposed) return;
    const remaining = Math.max(0, Math.ceil((snapshot.deadline - Date.now() - serverOffset) / 1000));
    element('timer').textContent = snapshot.phase === 'playing' ? `${remaining}s` : snapshot.phase === 'idle' ? '30s' : 'End';
    element('timer').classList.toggle('last', snapshot.phase === 'playing' && remaining <= 5);
  }
  function speak(): void {
    if (!speechEnabled || !snapshot || !active || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const text = snapshot.phase === 'playing' ? `${snapshot.prompt} ${snapshot.options.join('. ')}`
      : snapshot.phase === 'reveal' ? `The answer is ${snapshot.options[snapshot.correct!]}` : 'Five questions. One point each.';
    const utterance = new SpeechSynthesisUtterance(text); utterance.pitch = .84; utterance.rate = .97; speechSynthesis.speak(utterance);
  }
  function receive(next: GameSnapshot): void {
    if (next.gameInstanceId !== context?.gameInstanceId || !next.state || disposed) return;
    snapshot = next.state as DunnoSnapshot;
    const timestamp = Date.parse(next.serverTime); if (Number.isFinite(timestamp)) serverOffset = timestamp - Date.now();
    const stamp = `${snapshot.turn}-${snapshot.phase}`;
    if (stamp !== spokenStamp) { spokenStamp = stamp; speak(); }
    render();
  }
  return {
    async initialize(next) {
      context = next; root = document.createElement('section'); root.dataset.game = 'dunno'; root.style.cssText = 'display:block;width:100%;min-width:0';
      shadow = root.attachShadow({ mode: 'open' }); context.mountElement.append(root);
      const load = async (file: string) => {
        const response = await fetch(new URL(file, assets)); if (!response.ok) throw new Error(`Dunno interface asset failed: ${file}`); return response.text();
      };
      const [html, party, trivia] = await Promise.all([load('dunno.html'), load('party.css'), load('trivia.css')]);
      if (disposed) return;
      const parsed = new DOMParser().parseFromString(html, 'text/html');
      parsed.querySelectorAll('script,dialog').forEach(node => node.remove());
      for (const image of Array.from(parsed.querySelectorAll('img[src]'))) image.setAttribute('src', new URL(image.getAttribute('src')!, assets).href);
      parsed.querySelector('header')?.remove(); parsed.querySelector('footer')?.remove(); parsed.querySelector('.devices')?.remove();
      const style = document.createElement('style');
      style.textContent = (party + '\n' + trivia).replaceAll(':root', ':host').replace(/\bbody\b/g, '.original-root')
        .replace(/url\(([^)]+)\)/g, (_, path: string) => `url("${new URL(path.replace(/["']/g, ''), assets).href}")`)
        + '\n:host{display:block;container-type:inline-size;isolation:isolate}.original-root{padding:18px 0}main{width:93%}.host h1{font-size:88px;letter-spacing:0}.host img{position:static;z-index:auto}#people[role=list]{padding:0}#prompt{font-size:32px;letter-spacing:0}.host{position:relative}.line{margin-top:12px}@container(max-width:800px){.layout{grid-template-columns:1fr}.host h1{font-size:64px}}@container(max-width:480px){.host{grid-template-columns:65% 35%}.host>div{grid-column:auto}.host h1{font-size:44px}#prompt{font-size:23px}#options{grid-template-columns:1fr}#people{grid-template-columns:repeat(2,minmax(0,1fr))}}';
      const body = document.createElement('div'); body.className = 'original-root'; body.append(...Array.from(parsed.body.childNodes)); shadow.append(style, body);
      element('people').setAttribute('role', 'list'); element('people').setAttribute('aria-label', 'Quiz scores'); element('result').setAttribute('role', 'status');
      const count = document.createElement('span'); count.id = 'count'; element('round').after(count);
      const join = document.createElement('button'); join.id = 'take-seat'; join.textContent = 'Take a seat'; join.onclick = () => void submit('ready'); element('next').before(join);
      const complete = document.createElement('p'); complete.id = 'complete'; element('next').after(complete);
      element<HTMLButtonElement>('next').onclick = () => { if (snapshot) void submit('next', { turn: snapshot.turn }); };
      const voice = element<HTMLButtonElement>('speak'); voice.disabled = !('speechSynthesis' in window);
      voice.onclick = () => { speechEnabled = !speechEnabled; voice.textContent = speechEnabled ? 'Voice on' : 'Voice off'; voice.setAttribute('aria-pressed', String(speechEnabled)); if (!speechEnabled) speechSynthesis.cancel(); else speak(); };
      unsubscribe = context.onSnapshot(receive); offMedia = context.media?.onChange(renderMedia); receive(await context.getSnapshot());
    },
    async start() { active = true; interval = setInterval(updateClock, 200); render(); },
    async pause() { active = false; if (speechEnabled) speechSynthesis.cancel(); render(); },
    async resume() { active = true; render(); },
    async stop() { active = false; clearInterval(interval); if (speechEnabled) speechSynthesis.cancel(); renderMedia(); },
    async dispose() {
      disposed = true; active = false; clearInterval(interval); unsubscribe?.(); offMedia?.(); if (speechEnabled) speechSynthesis.cancel();
      for (const item of figures.values()) { item.video.pause(); item.video.srcObject = null; }
      figures.clear(); root?.remove(); root = undefined; shadow = undefined; context = undefined;
    },
  };
}