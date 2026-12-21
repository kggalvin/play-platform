// vendor/gamebrain/playtest/semantic-scene.mjs?v=5
var tones = {
  neutral: { hex: "#5762f4", ink: "#101343", line: "#d9ff84", hz: 110, notes: [0, 7, 14], mark: "\u25CC" },
  calm: { hex: "#069b93", ink: "#003942", line: "#a7fff0", hz: 98, notes: [0, 7, 12], mark: "\u2248" },
  joy: { hex: "#e78411", ink: "#683800", line: "#ffff80", hz: 146.83, notes: [0, 4, 7, 14], mark: "\u2733" },
  tension: { hex: "#f24722", ink: "#46122c", line: "#fed499", hz: 92.5, notes: [0, 1, 7, 13], mark: "\u224B" },
  wonder: { hex: "#af37ec", ink: "#371157", line: "#ffe8b5", hz: 130.81, notes: [0, 7, 11, 18], mark: "\u2727" },
  sorrow: { hex: "#1678ef", ink: "#031d4e", line: "#bdeaff", hz: 82.41, notes: [0, 3, 7, 14], mark: "\u263D" },
  anger: { hex: "#ee1147", ink: "#510428", line: "#ffefee", hz: 87.31, notes: [0, 6, 7], mark: "\u2573" },
  longing: { hex: "#c22f88", ink: "#47163f", line: "#ffd3ef", hz: 103.83, notes: [0, 3, 10, 17], mark: "\u223F" },
  doubt: { hex: "#695dba", ink: "#241e48", line: "#f1e5ff", hz: 116.54, notes: [0, 5, 6, 14], mark: "\u2234" },
  relief: { hex: "#00a17e", ink: "#063837", line: "#d3ffbf", hz: 123.47, notes: [0, 4, 9, 16], mark: "\u222A" },
  dread: { hex: "#75325e", ink: "#230f24", line: "#ffc09c", hz: 65.41, notes: [0, 1, 6, 11], mark: "\u25D0" },
  playful: { hex: "#bd499e", ink: "#481241", line: "#ffec6a", hz: 164.81, notes: [0, 4, 9, 14], mark: "\u2042" },
  tender: { hex: "#c45765", ink: "#531d30", line: "#ffe0b4", hz: 138.59, notes: [0, 5, 9, 12], mark: "\u25E1" },
  defiant: { hex: "#ab4b14", ink: "#3c1a0e", line: "#ffeb96", hz: 77.78, notes: [0, 7, 10, 19], mark: "\u21AF" },
  irony: { hex: "#60820c", ink: "#213008", line: "#eeffae", hz: 155.56, notes: [0, 4, 6, 11], mark: "\u2213" },
  resolve: { hex: "#1371a4", ink: "#082638", line: "#b5faff", hz: 73.42, notes: [0, 5, 7, 12], mark: "\u2191" },
  remorse: { hex: "#657492", ink: "#1a2338", line: "#ffddc3", hz: 69.3, notes: [0, 3, 8, 10], mark: "\u21B6" }
};
var intents = ["tell", "ask", "invite", "refuse", "promise", "warn", "confess", "bargain", "plead", "challenge", "comfort", "tease", "accuse", "apologize", "deflect", "command", "recall", "reassure"];
var stories = ["pause", "arrival", "conflict", "discovery", "loss", "reunion", "departure", "reversal", "choice", "pursuit", "memory", "reveal", "repair", "deal", "deadline", "escape", "waiting", "victory"];

// vendor/gamebrain/playtest/semantic-instruments.js
function rosette(canvas, index, cue) {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  if (!w || !h) return;
  const scale = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const c = canvas.getContext("2d");
  c.scale(scale, scale);
  c.translate(w / 2, h / 2);
  c.rotate(-0.32 + intents.indexOf(cue.intent) * 0.38 + index * 0.24);
  c.lineWidth = Math.min(w, h) < 220 ? 0.7 : 1.05;
  c.strokeStyle = tones[cue.tone].line;
  const radius = Math.min(w, h) * 0.395;
  const petals = 3 + (stories.indexOf(cue.story) + index) % 6;
  const rings = Math.min(110, Math.max(42, Math.round(radius * 0.64)));
  for (let i = 0; i < rings; i++) {
    const t = i / rings * Math.PI * 2;
    const bend = 0.07 * Math.sin(t * petals);
    const center = 0.33 * radius;
    c.beginPath();
    c.ellipse(
      center * Math.cos(t),
      center * Math.sin(t),
      radius * (0.67 + bend),
      radius * (0.33 + bend * 0.7),
      t * (1 - petals / 2) + 0.29,
      0,
      Math.PI * 2
    );
    c.stroke();
  }
}
var Atmosphere = class {
  enabled = false;
  make() {
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.voices = Array.from({ length: 4 }, (_, i) => {
      const oscillator = ctx.createOscillator(), gain = ctx.createGain();
      oscillator.type = i === 3 ? "triangle" : "sine";
      gain.gain.value = 0;
      oscillator.connect(gain).connect(this.master);
      const breath = ctx.createOscillator(), depth = ctx.createGain();
      breath.frequency.value = 0.056 + i * 0.024;
      depth.gain.value = 3.2;
      breath.connect(depth).connect(oscillator.detune);
      oscillator.start();
      breath.start();
      return { oscillator, gain };
    });
  }
  async toggle() {
    if (!this.ctx) this.make();
    if (!this.enabled) await this.ctx.resume();
    this.enabled = this.ctx?.state === "running" && !this.enabled;
    return this.enabled;
  }
  play(frame) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const { hz, notes } = tones[frame.cue.tone];
    const transpose = stories.indexOf(frame.cue.story) % 3;
    const sounding = this.enabled && frame.mode !== "blackout";
    this.master.gain.setTargetAtTime(sounding ? 0.084 : 0, now, sounding ? 0.18 : 0.015);
    this.voices.forEach(({ oscillator, gain }, i) => {
      const interval = notes[i];
      if (interval !== void 0) {
        const root = hz * 2 ** ((interval + (i ? transpose : 0)) / 12);
        oscillator.frequency.setTargetAtTime(root, now, 0.15 + i * 0.06);
      }
      gain.gain.setTargetAtTime(interval === void 0 ? 0 : 1 / (1.4 + i), now, 0.19);
    });
  }
  close() {
    this.enabled = false;
    this.ctx?.close();
    this.ctx = null;
  }
};
export {
  Atmosphere,
  rosette
};
