import social from './rules/social/index.mjs';
import atelier from './rules/atelier/index.mjs';
import signal from './rules/signal/index.mjs';
import { DECK_HELP } from './help.mjs';

export function createDeckClient(slug) {
  const game = [...social, ...atelier, ...signal].find(item => item.id === slug);
  let context, root, canvas, painter, frame, status, notice, join, start, count, clock, bots, tones;
  let active = false, pending = false, animation = 0, unsubscribe, offMedia, audio, sounded = -1;
  let sound = false, dirty = false, sending = false;
  let pointer = { x: .5, y: .5, tap: false, down: false, action: -1 };
  const videos = new Map();
  const buttons = [];
  const clamp = value => Math.max(0, Math.min(1, value));
  function media() {
    const tracks = active ? context?.media?.tracks().filter(item => item.track.kind === 'video') ?? [] : [];
    for (const [id, tile] of videos) {
      if (!tracks.some(item => item.participantId === id && item.track === tile.track)) {
        tile.video.pause(); tile.video.srcObject = null; videos.delete(id);
      }
    }
    for (const item of tracks) {
      if (videos.has(item.participantId)) continue;
      const video = document.createElement('video');
      video.autoplay = video.playsInline = video.muted = true;
      video.srcObject = new MediaStream([item.track]);
      void video.play().catch(() => {});
      videos.set(item.participantId, { video, track: item.track, local: item.local });
    }
    if (root) root.dataset.mediaTracks = String(tracks.length);
  }
  function video(index, left, top, width, height) {
    const tile = videos.get(frame.players[index]?.id);
    if (!tile || tile.video.readyState < 2) return false;
    painter.save(); painter.translate(left + width / 2, top + height / 2);
    if (tile.local) painter.scale(-1, 1);
    const size = Math.min(tile.video.videoWidth, tile.video.videoHeight);
    painter.drawImage(tile.video, (tile.video.videoWidth - size) / 2, (tile.video.videoHeight - size) / 2, size, size, -width / 2, -height / 2, width, height);
    painter.restore();
    root.dataset.videoDraws = String(Number(root.dataset.videoDraws ?? 0) + 1);
    return true;
  }
  function tone(frequency, duration, type = 'sine', volume = .06) {
    if (!sound || !audio || audio.state !== 'running' || frame.phase !== 'playing' || sounded === frame.tick) return;
    const oscillator = audio.createOscillator(), gain = audio.createGain(), time = audio.currentTime;
    oscillator.frequency.value = frequency; oscillator.type = type;
    oscillator.connect(gain); gain.connect(audio.destination);
    gain.gain.setValueAtTime(0, time); gain.gain.linearRampToValueAtTime(Math.min(volume, .1), time + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration + .02);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(time); oscillator.stop(time + duration + .03);
  }
  async function submit(type, payload) {
    if (!active || !context) return;
    try {
      const receipt = await context.submitAction({ actionId: crypto.randomUUID(), type, payload });
      if (notice) notice.textContent = receipt.status === 'rejected' ? receipt.error?.message ?? 'Action rejected' : '';
    } catch (error) { if (notice) notice.textContent = String(error); }
  }
  async function send() {
    if (!active || sending || !dirty || frame?.phase !== 'playing' || frame.me < 0) return;
    sending = true; dirty = false;
    const input = { ...pointer, round: frame.round };
    pointer.tap = false; pointer.action = -1;
    try { await submit('input', input); } finally { sending = false; }
  }
  function refresh() {
    if (!frame || !root) return;
    root.dataset.phase = frame.phase; root.dataset.tick = String(frame.tick);
    root.dataset.round = String(frame.round); root.dataset.seats = String(frame.members.length);
    const seated = frame.members.includes(context.participantId);
    join.hidden = seated || context.role === 'observer'; join.disabled = pending || !active;
    start.hidden = context.role !== 'host'; start.disabled = pending || !seated || !active;
    start.textContent = frame.phase === 'ready' ? 'Start round' : 'New round';
    bots.hidden = frame.members.length !== 1 || context.role !== 'host';
    count.textContent = `${frame.members.length} / 8 players`;
    clock.hidden = game.id === 'dead-air' && frame.phase === 'playing';
    clock.textContent = frame.phase === 'playing' ? `${Math.max(0, Math.ceil(game.duration - frame.tick / 20))} s` : frame.phase === 'finished' ? 'Round complete' : '';
    for (const button of buttons) button.disabled = !active || frame.phase !== 'playing' || frame.me < 0;
  }
  function receive(snapshot) {
    if (snapshot.gameInstanceId !== context?.gameInstanceId) return;
    const next = snapshot.state;
    if (next.round !== frame?.round) { pointer = { x: .5, y: .5, tap: false, down: false, action: -1 }; dirty = false; sounded = -1; }
    frame = next; refresh();
  }
  function draw() {
    if (!active) return;
    if (frame) {
      painter.save(); painter.fillStyle = game.paper; painter.fillRect(0, 0, 1000, 625); painter.beginPath();
      if (frame.state) {
        const env = { players: frame.players, dt: 1 / 20, t: frame.tick / 20, width: 1000, height: 625,
          me: Math.max(0, frame.me), seed: frame.seed, video, tone };
        game.draw(painter, frame.state, env);
        status.textContent = game.status(frame.state, env);
        sounded = frame.tick;
      } else {
        painter.fillStyle = game.ink; painter.font = '600 42px Georgia'; painter.textAlign = 'center';
        painter.fillText(game.title, 500, 300);
        status.textContent = frame.phase === 'ready' ? 'Waiting for the host' : 'Private round in progress';
      }
      painter.restore();
    }
    void send();
    animation = requestAnimationFrame(draw);
  }
  function stop() {
    active = false; cancelAnimationFrame(animation); media();
    void audio?.close().catch(() => {}); audio = undefined; sound = false;
    if (tones) { tones.textContent = 'Tones on'; tones.setAttribute('aria-pressed', 'false'); }
  }
  return {
    async initialize(next) {
      context = next;
      root = document.createElement('section'); root.dataset.game = slug;
      root.style.cssText = `width:100%;min-width:0;max-width:1100px;margin:auto;padding:12px;box-sizing:border-box;background:${game.paper};color:${game.ink}`;
      const shadow = root.attachShadow({ mode: 'open' });
      shadow.innerHTML = `<style>:host{display:block}*{box-sizing:border-box}header,.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}h2{font:600 24px Georgia;margin:0;flex:1}canvas{display:block;width:100%;aspect-ratio:8/5;touch-action:none}button,select{font:inherit;padding:8px 12px;border:1px solid currentColor;border-radius:4px;background:transparent;color:inherit;max-width:100%;white-space:normal}button{cursor:pointer}button:disabled{opacity:.5;cursor:default}p{margin:8px 0;line-height:1.4;font:14px Georgia}#status{min-height:20px}#notice{color:#b22222}[hidden]{display:none!important}</style><header><h2></h2><span id="count"></span><span id="clock"></span></header><canvas width="1000" height="625" tabindex="0"></canvas><p id="status" role="status"></p><div class="controls" id="actions"></div><div class="controls"><button id="join">Join table</button><button id="start">Start round</button><select id="bots" aria-label="Solo computer players"></select><button id="tones" aria-pressed="false">Tones on</button></div><p id="rules"></p><p id="notice" role="alert"></p>`;
      shadow.querySelector('h2').textContent = game.title; shadow.querySelector('#rules').textContent = game.rules;
      const help = DECK_HELP[slug];
      const disclosure = document.createElement('details');
      disclosure.dataset.gameHelp = slug;
      const summary = document.createElement('summary'); summary.textContent = 'How to play';
      summary.style.cssText = 'cursor:pointer;padding:8px 0;font-weight:600';
      const goal = document.createElement('p'); goal.textContent = help.goal;
      disclosure.append(summary, goal);
      for (const [title, lines, ordered] of [['Playing a round', help.steps, true], ['Controls', help.controls, false], ['Scoring and tips', help.tips, false]]) {
        const heading = document.createElement('h3'); heading.textContent = title;
        heading.style.cssText = 'font-size:16px;margin:12px 0 6px';
        const list = document.createElement(ordered ? 'ol' : 'ul');
        list.style.cssText = 'margin:0;padding-left:24px;line-height:1.5;overflow-wrap:anywhere';
        for (const line of lines) { const item = document.createElement('li'); item.textContent = line; list.append(item); }
        disclosure.append(heading, list);
      }
      shadow.querySelector('#rules').after(disclosure);
      const element = id => shadow.getElementById(id);
      [status, notice, join, start, count, clock, bots, tones] = ['status', 'notice', 'join', 'start', 'count', 'clock', 'bots', 'tones'].map(element);
      canvas = shadow.querySelector('canvas'); canvas.setAttribute('aria-label', game.how); painter = canvas.getContext('2d');
      for (let number = 1; number <= 7; number++) bots.add(new Option(`${number} ${number === 1 ? 'bot' : 'bots'}`, String(number)));
      bots.value = String(game.bots ?? 1);
      async function command(type) {
        if (pending) return; pending = true; refresh();
        try { await submit(type, type === 'start' ? { bots: Number(bots.value), round: frame.round } : {}); }
        finally { pending = false; refresh(); }
      }
      join.onclick = () => void command('ready'); start.onclick = () => void command('start');
      tones.hidden = !signal.includes(game);
      tones.onclick = async () => {
        sound = !sound;
        if (sound) { audio ??= new AudioContext(); await audio.resume(); } else await audio?.suspend();
        if (!active) { stop(); return; }
        tones.textContent = sound ? 'Tones off' : 'Tones on'; tones.setAttribute('aria-pressed', String(sound));
      };
      game.buttons.forEach((label, index) => {
        const button = document.createElement('button'); button.textContent = label;
        button.onclick = () => { pointer.action = index; dirty = true; void send(); };
        buttons.push(button); element('actions').append(button);
      });
      function point(event) {
        const bounds = canvas.getBoundingClientRect();
        pointer.x = clamp((event.clientX - bounds.left) / bounds.width);
        pointer.y = clamp((event.clientY - bounds.top) / bounds.height); dirty = true;
      }
      canvas.onpointerdown = event => {
        if (!event.isPrimary) return;
        canvas.setPointerCapture(event.pointerId); point(event); pointer.down = pointer.tap = true; void send();
      };
      canvas.onpointermove = event => { if (event.isPrimary) point(event); };
      canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = () => { pointer.down = false; dirty = true; void send(); };
      canvas.onkeydown = event => {
        if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Enter'].includes(event.key)) return;
        event.preventDefault(); const step = event.shiftKey ? .01 : .05;
        pointer.x = clamp(pointer.x + step * (Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')));
        pointer.y = clamp(pointer.y + step * (Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')));
        if ([' ', 'Enter'].includes(event.key)) { pointer.tap = !event.repeat; pointer.down = true; }
        dirty = true; void send();
      };
      canvas.onkeyup = canvas.onblur = () => { pointer.down = false; dirty = true; void send(); };
      next.mountElement.append(root); unsubscribe = next.onSnapshot(receive); receive(await next.getSnapshot());
      offMedia = next.media?.onChange(media);
    },
    async start() { active = true; media(); refresh(); draw(); },
    async pause() { stop(); refresh(); },
    async resume() { active = true; media(); refresh(); draw(); },
    async stop() { stop(); },
    async dispose() { stop(); unsubscribe?.(); offMedia?.(); root?.remove(); root = undefined; context = undefined; },
  };
}