import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import type { Hand, HandState } from './index.js';
import { Puppet, figure } from './marionette.mjs';
import { names, drawCreature } from './menagerie.mjs';
import { Instrument, tension, inks } from './strings.mjs';
import { PuppetHands } from './puppet-hands.mjs';
import { radius, seatFrame, drawSeat, label } from './sticky-stage.mjs';
import { dyes, handStyles } from './presentation.js';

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
  let paletteIndex = 0;
  const tracker = new PuppetHands();
  const models = new Map<string, InstanceType<typeof Puppet>>();
  const instrument = new Instrument();
  /** Persistent control nodes, keyed so refresh() can update them in place. */
  const nodes = new Map<string, HTMLElement>();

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
    const seated = state && Object.hasOwn(state.players, context.participantId ?? '');

    // Controls are reconciled by key, never rebuilt. refresh() runs on every
    // snapshot and every action receipt, so recreating these nodes (the old
    // behaviour) destroyed the element under the user's cursor several times a
    // second: clicks landed on a replaced node or on its neighbour, and hover,
    // focus and pressed styling were lost between frames.
    const order: string[] = [];
    const section = (key: string, text: string) => {
      order.push(key);
      if (!nodes.has(key)) {
        const heading = document.createElement('h3'); heading.className = 'hand-section'; heading.textContent = text; nodes.set(key, heading);
      }
    };
    const button = (key: string, label: string, click: () => void, options: { pressed?: boolean; disabled?: boolean; local?: boolean } = {}) => {
      order.push(key);
      let element = nodes.get(key) as HTMLButtonElement | undefined;
      if (!element) {
        element = document.createElement('button');
        element.type = 'button';
        nodes.set(key, element);
      }
      if (element.textContent !== label) element.textContent = label;
      element.dataset.control = key;
      if (key.startsWith('pluck')) element.style.setProperty('--note', inks[Number(key.slice(5))]!);
      // Local toggles do not wait on the server, so an in-flight action must
      // not disable them; only server-backed actions honour `pending`.
      const blocked = !active || (options.local ? false : pending) || options.disabled === true;
      if (element.disabled !== blocked) element.disabled = blocked;
      if (options.pressed === undefined) element.removeAttribute('aria-pressed');
      else element.setAttribute('aria-pressed', String(options.pressed));
      element.onclick = click;
      return element;
    };

    if (!seated && context.role !== 'observer') button('join', 'Join stage', () => void submit('ready'));
    if (seated) {
      section('input-heading', 'Hands');
      button('hands', tracker.two ? 'One hand' : 'Two hands', () => {
        tracker.two = !tracker.two;
        if (!tracking) { local[1] = tracker.two ? local[0]?.map(([x,y]) => [1-x,y]) ?? null : null; dirty = true; }
        refresh();
      }, { pressed: tracker.two, local: true });
      button('tracking', tracking ? 'Manual controls' : 'Track hands', () => {
        tracking = !tracking;
        if (!tracking) {
          local[0] ??= [[.2,.5],[.35,.4],[.5,.35],[.65,.4],[.8,.5]];
          local[1] = tracker.two ? local[1] ?? local[0].map(([x,y]) => [1-x,y]) : null;
          dirty = true;
        }
        void syncTracker();
      }, { pressed: tracking, local: true });
      if (puppets) {
        section('cast-heading', 'Cast');
        order.push('costume');
        let select = nodes.get('costume') as HTMLSelectElement | undefined;
        if (!select) {
          select = document.createElement('select');
          select.setAttribute('aria-label', 'Puppet costume');
          [...names, 'Bird mask', 'Moon surveyor'].forEach((name, index) => select!.add(new Option(name, String(index))));
          select.onchange = () => void submit('costume', { costume: Number(select!.value) });
          nodes.set('costume', select);
        }
        const costume = String(state!.players[context.participantId!]!.costume);
        if (select.value !== costume) select.value = costume;
        order.push('palette');
        let palette = nodes.get('palette') as HTMLSelectElement | undefined;
        if (!palette) {
          palette = document.createElement('select'); palette.setAttribute('aria-label', 'Stage colors');
          ['Pop', 'Copper', 'Ultraviolet', 'Ink'].forEach((name, index) => palette!.add(new Option(name, String(index))));
          palette.onchange = () => {
            paletteIndex = Number(palette!.value);
            ['a','b','c','p','k'].forEach((name,index) => root!.style.setProperty(`--${name}`, dyes[paletteIndex]![index]!));
          };
          nodes.set('palette', palette);
        }
        palette.value = String(paletteIndex);
      } else {
        section('sound-heading', 'Instrument');
        button('sound', instrument.enabled ? 'Sound off' : 'Sound on', () => {
          if (instrument.enabled) { instrument.mute(); refresh(); }
          else void instrument.enable().then(() => { if (disposed) instrument.close(); else refresh(); });
        }, { pressed: instrument.enabled, local: true });
        order.push('voice');
        let select = nodes.get('voice') as HTMLSelectElement | undefined;
        if (!select) {
          select = document.createElement('select');
          select.setAttribute('aria-label', 'String voice');
          for (const name of ['glass', 'reed', 'wire']) select.add(new Option(name, name));
          select.onchange = () => void submit('voice', { voice: select!.value });
          nodes.set('voice', select);
        }
        // Do not fight the user while the menu is open.
        if (select.value !== state!.voice && document.activeElement !== select) select.value = state!.voice;
        section('pluck-heading', 'Pluck');
        for (let finger = 0; finger < 5; finger++) button(`pluck${finger}`, `Pluck ${finger + 1}`, () => void submit('pluck', { finger }));
      }
      button('leave', 'Leave stage', () => { tracking = false; haltTracker(); void submit('leave'); });
    }

    // Reconcile: move existing nodes into place, drop the ones no longer used.
    order.forEach((key, index) => {
      const node = nodes.get(key)!;
      if (controls.children[index] !== node) controls.insertBefore(node, controls.children[index] ?? null);
    });
    while (controls.children.length > order.length) controls.lastElementChild!.remove();
    for (const [key, node] of nodes) if (!order.includes(key)) { node.remove(); nodes.delete(key); }

    root.querySelector<HTMLOutputElement>('[data-status]')!.value = message || trackingStatus || `${Object.keys(state?.players ?? {}).length} players on stage`;
  }
  function position(event: PointerEvent) {
    const box = canvas!.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width * 1000, (event.clientY - box.top) / box.height * (puppets ? 1200 : 1000)];
  }
  function project(id: string, hand: Hand, handIndex: number) {
    const ids = Object.keys(state?.players ?? {});
    const seat = ids.indexOf(id);
    if (!puppets) return hand.map(point => seatFrame(seat, Math.max(2, ids.length)).project(point));
    const width = 1000 / Math.max(1, ids.length);
    return hand.map(([x,y]) => [seat * width + width * (.08 + x * .84), y * (puppets ? 400 : 600) + handIndex * 20]);
  }
  function draw(now: number) {
    if (!active || !canvas || !context) return;
    const graphics = canvas.getContext('2d')!;
    const dt = Math.min(.08, (now - previous) / 1000 || .016); previous = now;
    const palette = dyes[paletteIndex]!;
    graphics.fillStyle = puppets ? palette[3]! : '#190c40'; graphics.fillRect(0, 0, canvas.width, canvas.height);
    const ids = Object.keys(state?.players ?? {});
    const hands: Array<{ points: number[][]; id: string; index: number; costume: number }> = [];
    for (const id of ids) state!.players[id]!.hands.forEach((hand, index) => {
      if (hand) hands.push({ points: project(id, id === context!.participantId ? local[index] ?? hand : hand, index), id, index, costume: state!.players[id]!.costume });
    });
    canvas.dataset.hands = String(hands.length);
    canvas.dataset.points = JSON.stringify(hands.filter(hand => hand.id === context!.participantId).map(hand => hand.points));
    if (puppets) {
      graphics.fillStyle = palette[2]!; graphics.fillRect(0,425,1000,775);
      graphics.fillStyle = palette[4]!; graphics.fillRect(0,1120,1000,3);
    }
    if (!puppets) {
      graphics.strokeStyle = '#7863a9'; graphics.lineWidth = 2; graphics.beginPath(); graphics.arc(500,500,radius,0,Math.PI*2); graphics.stroke();
      ids.forEach((id, seat) => {
        const frame = seatFrame(seat, Math.max(2, ids.length));
        const tips = state!.players[id]!.hands.map((hand,index) => id === context!.participantId ? local[index] ?? hand : hand);
        drawSeat(graphics, frame, seat, tips, true, null, false);
        label(graphics, frame, seat, id === context!.participantId, tips, false);
      });
      const routes = hands.length > 1 ? hands.length : 0;
      for (let route = 0; route < routes; route++) {
        const left = hands[route]!, right = hands[(route + 1) % hands.length]!;
        for (let finger = 0; finger < 5; finger++) {
          const first = left.points[finger]!, last = right.points[finger]!;
          graphics.strokeStyle = inks[finger]!; graphics.lineWidth = 3; graphics.beginPath(); graphics.moveTo(first[0]!, first[1]!); graphics.lineTo(last[0]!, last[1]!); graphics.stroke();
          const info = tension([first[0]! / 1000, first[1]! / 1000], [last[0]! / 1000, last[1]! / 1000], finger);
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
        for (let finger = 0; finger < 5; finger++) {
          const point = hand.points[finger]!, line = puppet.lines[finger], node = puppet.nodes[line.n];
          if (!node) continue;
          graphics.strokeStyle = palette[4]!; graphics.beginPath(); graphics.moveTo(point[0]!, point[1]!); graphics.lineTo(node.x,node.y); graphics.stroke();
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
      root.className = 'hand-game';
      const style = document.createElement('style'); style.textContent = handStyles(new URL('../../tracking/fonts/dm-sans.woff2', base).href);
      const layout = document.createElement('div'); layout.className = 'hand-layout';
      const heading = document.createElement('header'); heading.className = 'hand-heading';
      const title = document.createElement('h2'); title.className = 'hand-title'; title.setAttribute('aria-label', puppets ? 'Marionettes' : 'Sticky Fingers');
      if (puppets) {
        const first = document.createElement('span'); first.textContent = 'Mari';
        const middle = document.createElement('i'); middle.textContent = 'o';
        const last = document.createElement('b'); last.textContent = 'nettes';
        title.append(first,middle,document.createElement('br'),last);
      } else title.append('Sticky', document.createElement('br'), 'Fingers');
      const controls = document.createElement('div'); controls.dataset.controls = ''; controls.className = 'hand-controls';
      const tools = document.createElement('div'); tools.className = 'hand-tools'; tools.append(controls);
      const stage = document.createElement('div'); stage.className = 'hand-stage';
      canvas = document.createElement('canvas'); canvas.width = 1000; canvas.height = puppets ? 1200 : 1000;
      canvas.setAttribute('aria-label', puppets ? 'Puppet stage' : 'Shared strings');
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
        const point = puppets ? [((x! - seat * width) / width - .08) / .84, (y!-dragging.hand*20)/400]
          : seatFrame(seat, Math.max(2, ids.length)).inverse([x!, y!]);
        local[dragging.hand]![dragging.finger] = [Math.max(0,Math.min(1,point[0]!)),Math.max(0,Math.min(1,point[1]!))]; dirty = true;
      };
      canvas.onpointerup = canvas.onpointercancel = () => { dragging = undefined; };
      const status = document.createElement('output'); status.dataset.status = '';
      const helpBox = document.createElement('details'); helpBox.className = 'hand-help';
      const helpSummary = document.createElement('summary'); helpSummary.textContent = 'How to play';
      const helpBody = document.createElement('div'); helpBody.className = 'hand-help-body';
      const list = (label: string, items: string[]) => {
        const p = document.createElement('p'); p.className = 'hand-help-label'; p.textContent = label;
        const ul = document.createElement('ul');
        for (const item of items) { const li = document.createElement('li'); li.textContent = item; ul.append(li); }
        helpBody.append(p, ul);
      };
      const goal = document.createElement('p');
      goal.textContent = puppets
        ? 'Pull five strings per hand to animate a shared puppet cast. Drag your fingertips on the stage, or opt into hand tracking from the session camera.'
        : 'Stretch and pluck shared strings with up to two hands per player. Everyone shares one seat ring; sound starts only when enabled.';
      helpBody.append(goal);
      list('Steps', puppets ? [
        'Press Join stage to take a seat on the puppet stage.',
        'Drag your fingertips on the canvas, or press Track hands to drive them from the session camera.',
        'Five strings per hand map to the puppet’s limbs; small pulls give tiny movements.',
        'Pick a costume and a stage palette from the dropdowns.',
      ] : [
        'Press Join stage; everyone shares the same seat ring.',
        'Drag your fingertips on the strings, or press Track hands for camera tracking.',
        'Pluck a string (buttons 1-5) to sound it.',
        'Pick an instrument voice: glass, reed, or wire.',
      ]);
      list('Controls', [
        'One hand / Two hands toggles the second hand.',
        'Track hands / Manual controls switches input mode (tracking is opt-in and local).',
        ...(puppets
          ? ['Puppet costume and Stage colors dropdowns.']
          : ['Sound on / Sound off — audio starts only when enabled.', 'Instrument dropdown and Pluck 1-5 buttons.']),
      ]);
      helpBox.append(helpSummary, helpBody);
      heading.append(title, status, helpBox);
      stage.append(canvas); layout.append(heading,stage,tools); root.append(style,layout); next.mountElement.append(root);
      unsubscribe = next.onSnapshot(receive); offMedia = next.media?.onChange(() => void syncTracker()); receive(await next.getSnapshot());
    },
    async start() { active = true; refresh(); frame = requestAnimationFrame(draw); },
    async pause() { active = false; cancelAnimationFrame(frame); haltTracker(); instrument.mute(); },
    async resume() { active = true; refresh(); frame = requestAnimationFrame(draw); void syncTracker(); },
    async stop() { active = false; cancelAnimationFrame(frame); haltTracker(); instrument.mute(); },
    async dispose() { disposed = true; active = false; cancelAnimationFrame(frame); haltTracker(); instrument.close(); unsubscribe?.(); offMedia?.(); root?.remove(); root = undefined; context = undefined; models.clear(); nodes.clear(); },
  };
}