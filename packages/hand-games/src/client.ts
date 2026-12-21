import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { Hand, HandState } from './index.js';
import { Puppet, figure } from './marionette.mjs';
import { names, drawCreature } from './menagerie.mjs';
import { Instrument, tension, inks } from './strings.mjs';
import { PuppetHands } from './puppet-hands.mjs';

export function createHandClient(slug: string, base: string): GamePlugin {
  const puppets = slug === 'marionettes';
  let context: GameContext | undefined, root: HTMLElement | undefined, canvas: HTMLCanvasElement | undefined;
  let state: HandState | undefined, unsubscribe: (() => void) | undefined, offMedia: (() => void) | undefined;
  let active = false, disposed = false, pending = false, dirty = false, tracking = false, generation = 0;
  let trackingStatus = '', frame = 0, previous = 0, lastSent = 0, message = '', lastPluck = 0, pulse = 0;
  let local: [Hand | null, Hand | null] = [null, null];
  let dragging: { hand: number; finger: number } | undefined;
  let stopTracking: (() => void) | undefined, video: HTMLVideoElement | undefined;
  let trackedTrack: MediaStreamTrack | undefined;
  const tracker = new PuppetHands();
  const models = new Map<string, InstanceType<typeof Puppet>>();
  const instrument = new Instrument();

  async function submit(type: string, payload: unknown = {}) {
    if (!context || !active || pending) return;
    pending = true;
    try {
      const receipt = await context.submitAction({ actionId: crypto.randomUUID(), type, payload });
      message = receipt.status === 'rejected' ? receipt.error?.message ?? 'Action rejected' : '';
    } catch (error) { message = String(error); }
    finally { pending = false; refresh(); }
  }
  function haltTracker() {
    generation++; stopTracking?.(); stopTracking = undefined; trackedTrack = undefined;
    if (video) { video.pause(); video.srcObject = null; video = undefined; }
  }
  async function syncTracker() {
    const camera = context?.media?.tracks().find(item => item.local && item.track.kind === 'video')?.track;
    if (!active || !tracking || !camera) { haltTracker(); trackingStatus = tracking && active ? 'Enable the session camera to track hands.' : ''; refresh(); return; }
    if (camera === trackedTrack) return;
    haltTracker(); trackedTrack = camera;
    const version = generation;
    const preview = video = document.createElement('video');
    preview.muted = true; preview.playsInline = true; preview.srcObject = new MediaStream([camera]);
    try {
      await preview.play();
      const moduleUrl = new URL('../../tracking/hands.js', base).href;
      const module = await import(/* @vite-ignore */ moduleUrl);
      if (disposed || version !== generation) return;
      stopTracking = module.trackHands(preview, (landmarks: unknown[], labels: string[]) => {
        tracker.read(landmarks, labels, performance.now());
        local = tracker.current(performance.now()) as [Hand | null, Hand | null];
        dirty = true; trackingStatus = local.some(Boolean) ? 'Hands tracked' : 'No hands detected';
      }, () => { trackingStatus = 'Hand tracker unavailable. Manual controls remain available.'; tracking = false; haltTracker(); refresh(); });
    } catch { trackingStatus = 'Hand tracking could not start.'; tracking = false; haltTracker(); }
    refresh();
  }
  function refresh() {
    if (!root || !context) return;
    const controls = root.querySelector<HTMLElement>('[data-controls]')!;
    controls.replaceChildren();
    const seated = state && Object.hasOwn(state.players, context.participantId ?? '');
    const button = (label: string, click: () => void, disabled = false) => {
      const element = document.createElement('button'); element.textContent = label; element.disabled = !active || pending || disabled; element.onclick = click; controls.append(element); return element;
    };
    if (!seated && context.role !== 'observer') button('Join stage', () => void submit('ready'));
    if (seated) {
      button(tracker.two ? 'One hand' : 'Two hands', () => {
        tracker.two = !tracker.two;
        if (!tracking) { local[1] = tracker.two ? local[0]?.map(([x,y]) => [1-x,y]) ?? null : null; dirty = true; }
        refresh();
      });
      const camera = button(tracking ? 'Manual controls' : 'Track hands', () => {
        tracking = !tracking;
        if (!tracking) {
          local[0] ??= [[.2,.5],[.35,.4],[.5,.35],[.65,.4],[.8,.5]];
          local[1] = tracker.two ? local[1] ?? local[0].map(([x,y]) => [1-x,y]) : null;
          dirty = true;
        }
        void syncTracker();
      }); camera.setAttribute('aria-pressed', String(tracking));
      if (puppets) {
        const select = document.createElement('select'); select.setAttribute('aria-label', 'Puppet costume');
        [...names, 'Bird mask', 'Moon surveyor'].forEach((name, index) => select.add(new Option(name, String(index))));
        select.value = String(state!.players[context.participantId!]!.costume);
        select.onchange = () => void submit('costume', { costume: Number(select.value) }); controls.append(select);
      } else {
        button(instrument.enabled ? 'Sound off' : 'Sound on', () => {
          if (instrument.enabled) { instrument.mute(); refresh(); }
          else void instrument.enable().then(() => { if (disposed) instrument.close(); else refresh(); });
        });
        const select = document.createElement('select'); select.setAttribute('aria-label', 'String voice');
        for (const name of ['glass', 'reed', 'wire']) select.add(new Option(name, name)); select.value = state!.voice;
        select.onchange = () => void submit('voice', { voice: select.value }); controls.append(select);
        for (let finger = 0; finger < 5; finger++) button(`Pluck ${finger + 1}`, () => void submit('pluck', { finger }));
      }
      button('Leave stage', () => { tracking = false; haltTracker(); void submit('leave'); });
    }
    root.querySelector<HTMLOutputElement>('[data-status]')!.value = message || trackingStatus || `${Object.keys(state?.players ?? {}).length} players on stage`;
  }
  function position(event: PointerEvent) {
    const box = canvas!.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width * 1000, (event.clientY - box.top) / box.height * (puppets ? 1200 : 700)];
  }
  function project(id: string, hand: Hand, handIndex: number) {
    const ids = Object.keys(state?.players ?? {});
    const seat = ids.indexOf(id);
    const width = 1000 / Math.max(1, ids.length);
    return hand.map(([x,y]) => [seat * width + width * (.08 + x * .84), y * (puppets ? 400 : 600) + handIndex * 20]);
  }
  function draw(now: number) {
    if (!active || !canvas || !context) return;
    const graphics = canvas.getContext('2d')!;
    const dt = Math.min(.08, (now - previous) / 1000 || .016); previous = now;
    graphics.fillStyle = '#101820'; graphics.fillRect(0, 0, canvas.width, canvas.height);
    const ids = Object.keys(state?.players ?? {});
    const hands: Array<{ points: number[][]; id: string; index: number; costume: number }> = [];
    for (const id of ids) state!.players[id]!.hands.forEach((hand, index) => {
      if (hand) hands.push({ points: project(id, id === context!.participantId ? local[index] ?? hand : hand, index), id, index, costume: state!.players[id]!.costume });
    });
    canvas.dataset.hands = String(hands.length);
    if (!puppets) {
      const routes = hands.length > 1 ? hands.length : 0;
      for (let route = 0; route < routes; route++) {
        const left = hands[route]!, right = hands[(route + 1) % hands.length]!;
        for (let finger = 0; finger < 5; finger++) {
          const first = left.points[finger]!, last = right.points[finger]!;
          graphics.strokeStyle = inks[finger]!; graphics.lineWidth = 3; graphics.beginPath(); graphics.moveTo(first[0]!, first[1]!); graphics.lineTo(last[0]!, last[1]!); graphics.stroke();
          const info = tension([first[0]! / 1000, first[1]! / 700], [last[0]! / 1000, last[1]! / 700], finger);
          instrument.play(route * 5 + finger, info, now < pulse && state?.pluck.finger === finger ? .8 : .02, state?.voice ?? 'glass', finger);
        }
      }
      for (let index = routes * 5; index < instrument.notes.length; index++) instrument.play(index, null, 0, state?.voice ?? 'glass');
    }
    for (const hand of hands) {
      if (puppets) {
        const key = `${hand.id}:${hand.index}`;
        const puppet = models.get(key) ?? new Puppet(hand.points[2]![0]); models.set(key, puppet);
        puppet.advance(dt, hand.points);
        const palette = ['#e94b63', '#2dd4a7', '#e6c44b', '#f4f4ee', '#101820'];
        for (let finger = 0; finger < 5; finger++) {
          const point = hand.points[finger]!, line = puppet.lines[finger], node = puppet.nodes[line.n];
          if (!node) continue;
          graphics.strokeStyle = '#e6c44b'; graphics.beginPath(); graphics.moveTo(point[0]!, point[1]!); graphics.lineTo(node.x,node.y); graphics.stroke();
        }
        if (hand.costume < names.length) drawCreature(graphics, puppet, hand.costume, palette);
        else figure(graphics, puppet, hand.costume - names.length, palette);
      }
      hand.points.forEach(([x,y], finger) => { graphics.fillStyle = inks[finger]!; graphics.beginPath(); graphics.arc(x!,y!,12,0,Math.PI*2); graphics.fill(); });
    }
    for (const key of models.keys()) if (!hands.some(hand => `${hand.id}:${hand.index}` === key)) models.delete(key);
    if (dirty && !pending && now - lastSent >= Math.max(110, ids.length * 30)) {
      dirty = false; lastSent = now; void submit('hands', { hands: local });
    }
    frame = requestAnimationFrame(draw);
  }
  function receive(snapshot: GameSnapshot) {
    if (snapshot.gameInstanceId !== context?.gameInstanceId || !snapshot.state) return;
    state = snapshot.state as HandState;
    if (root) root.dataset.revision = String(snapshot.revision);
    const mine = state.players[context.participantId ?? ''];
    if (mine && !dirty && !dragging && !tracking) local = structuredClone(mine.hands);
    if (state.pluck.seq !== lastPluck) { lastPluck = state.pluck.seq; pulse = performance.now() + 250; }
    refresh();
  }
  return {
    async initialize(next) {
      context = next; root = document.createElement('section'); root.dataset.game = slug;
      root.style.cssText = 'width:100%;max-width:900px;min-width:0;display:grid;gap:12px';
      const title = document.createElement('h2'); title.textContent = puppets ? 'Marionettes' : 'Sticky Fingers';
      const controls = document.createElement('div'); controls.dataset.controls = ''; controls.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px';
      canvas = document.createElement('canvas'); canvas.width = 1000; canvas.height = puppets ? 1200 : 700;
      canvas.style.cssText = `display:block;width:100%;height:auto;aspect-ratio:1000 / ${puppets ? 1200 : 700};touch-action:none`; canvas.setAttribute('aria-label', puppets ? 'Puppet stage' : 'Shared strings');
      canvas.onpointerdown = event => {
        if (tracking || !state?.players[context!.participantId!]) return;
        const [x,y] = position(event); let distance = Infinity;
        local.forEach((hand,index) => hand && project(context!.participantId!,hand,index).forEach((point,finger) => {
          const current = Math.hypot(point[0]!-x!,point[1]!-y!); if (current < distance) { distance = current; dragging = {hand:index,finger}; }
        }));
        canvas!.setPointerCapture(event.pointerId);
      };
      canvas.onpointermove = event => {
        if (!dragging) return;
        const [x,y] = position(event), ids = Object.keys(state!.players), width = 1000 / ids.length, seat = ids.indexOf(context!.participantId!);
        local[dragging.hand]![dragging.finger] = [Math.max(0, Math.min(1, ((x! - seat * width) / width - .08) / .84)), Math.max(0,Math.min(1,(y!-dragging.hand*20)/(puppets?400:600)))]; dirty = true;
      };
      canvas.onpointerup = canvas.onpointercancel = () => { dragging = undefined; };
      const status = document.createElement('output'); status.dataset.status = ''; root.append(title,controls,canvas,status); next.mountElement.append(root);
      unsubscribe = next.onSnapshot(receive); offMedia = next.media?.onChange(() => void syncTracker()); receive(await next.getSnapshot());
    },
    async start() { active = true; refresh(); frame = requestAnimationFrame(draw); },
    async pause() { active = false; cancelAnimationFrame(frame); haltTracker(); instrument.mute(); },
    async resume() { active = true; refresh(); frame = requestAnimationFrame(draw); void syncTracker(); },
    async stop() { active = false; cancelAnimationFrame(frame); haltTracker(); instrument.mute(); },
    async dispose() { disposed = true; active = false; cancelAnimationFrame(frame); haltTracker(); instrument.close(); unsubscribe?.(); offMedia?.(); root?.remove(); root = undefined; context = undefined; models.clear(); },
  };
}