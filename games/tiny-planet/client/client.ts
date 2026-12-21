/**
 * Tiny Planet browser plugin (SDK-001 lifecycle, webgl rendering).
 *
 * Visual language: low-poly dusk. A flat-shaded icosphere is displaced by the
 * authoritative continent list, lit by a single sun whose angle comes from the
 * server clock, and dressed with faceted props that stand along the surface
 * normal. The renderer owns no game state: every walker, prop and sunrise is
 * read from a snapshot.
 */
import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import { elevation, type Continent, type TinyPlanetPlayerSnapshot } from '../src/index.js';

type Frame = TinyPlanetPlayerSnapshot;
type Vec3 = [number, number, number];

const STRIDE = 0.1;
const SKY_TOP: Vec3 = [0.05, 0.07, 0.16];
const SKY_LOW: Vec3 = [0.42, 0.24, 0.34];

const STYLE = `
:host{display:block}
*{box-sizing:border-box}
header{display:flex;flex-wrap:wrap;gap:10px;align-items:baseline;margin:0 0 10px}
h2{margin:0;flex:1 1 200px;font:500 24px/1.1 "Avenir Next","Futura",system-ui,sans-serif;letter-spacing:0;color:#ffe9c7}
#phase{font:500 12px/1 "Avenir Next",system-ui,sans-serif;color:#c9a6d8;text-transform:uppercase}
canvas{display:block;width:100%;aspect-ratio:16/10;background:#0a0b18;border-radius:12px;touch-action:none;cursor:grab}
canvas:active{cursor:grabbing}
canvas:focus-visible{outline:2px solid #ffc978;outline-offset:3px}
.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
button{font:500 13px/1 "Avenir Next",system-ui,sans-serif;padding:10px 15px;border:0;border-radius:999px;background:#2b2546;color:#ffe9c7;cursor:pointer}
button:hover:enabled{background:#3b3260}
button:disabled{opacity:.42;cursor:default}
button.seed{background:#4a3a2c;color:#ffd9a0}
button.seed:hover:enabled{background:#5d4835}
p{margin:8px 0;font:14px/1.55 "Avenir Next",system-ui,sans-serif;color:#d9d2ec}
#status{min-height:20px}
#notice{color:#ff9d8a;min-height:18px;font-size:13px}
#log{margin:8px 0;padding-left:20px;font:12px/1.65 "Avenir Next",system-ui,sans-serif;color:#aba3c6;max-height:104px;overflow:auto}
#fallback{padding:18px;border-radius:12px;background:#1a1730;color:#ffe9c7;font:15px/1.6 "Avenir Next",system-ui,sans-serif}
h3{margin:12px 0 6px;font:600 14px "Avenir Next",system-ui,sans-serif;color:#c9a6d8}
ol,ul{margin:0;padding-left:22px;line-height:1.55}
summary{cursor:pointer;padding:8px 0;font:600 13px "Avenir Next",system-ui,sans-serif;color:#c9a6d8}
[hidden]{display:none!important}
`;

const MARKUP = `<header><h2>Tiny Planet</h2><span id="phase"></span></header>
<canvas width="1024" height="640" tabindex="0"></canvas>
<p id="fallback" hidden>This browser did not provide a WebGL2 context, so the planet cannot be drawn here. The world keeps running for everyone else in the session.</p>
<p id="status" role="status"></p>
<div class="controls" id="satchel" role="group" aria-label="Seed satchel"></div>
<div class="controls"><button id="join">Land on the planet</button><button id="leave">Leave the planet</button><button id="reset">Reseed the terrain</button></div>
<p id="notice" role="alert"></p>
<ol id="log" aria-label="Planet log"></ol>
<details><summary>How to play</summary>
<p>A small shared world. Walk the surface, plant what is in your satchel and watch the day turn.</p>
<h3>Visiting</h3>
<ol><li>Land on the planet to place your walker.</li><li>Walk with the arrow keys or WASD while the globe is focused.</li><li>Plant a seed packet where you stand; the packet is replaced from your satchel.</li><li>Drag the globe to look around. The sun angle comes from the session clock.</li></ol>
<h3>Notes</h3>
<ul><li>Your three seed packets are yours alone until a prop is planted.</li><li>The planet keeps its last 120 props; the oldest is composted beyond that.</li></ul>
</details>`;

const VERTEX = `#version 300 es
precision highp float;
in vec3 aPosition;
in vec3 aNormal;
uniform mat4 uProjection;
uniform mat4 uView;
uniform mat4 uModel;
out vec3 vNormal;
out vec3 vWorld;
void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  gl_Position = uProjection * uView * world;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vWorld;
uniform vec3 uColor;
uniform vec3 uSun;
uniform vec3 uEye;
out vec4 outColor;
void main() {
  vec3 normal = normalize(vNormal);
  float key = max(dot(normal, normalize(uSun)), 0.0);
  float sky = 0.5 + 0.5 * normal.y;
  vec3 view = normalize(uEye - vWorld);
  float rim = pow(1.0 - max(dot(normal, view), 0.0), 3.0);
  vec3 lit = uColor * (0.22 + 0.95 * key) + vec3(0.16, 0.19, 0.34) * sky * 0.5;
  outColor = vec4(lit + vec3(1.0, 0.76, 0.52) * rim * 0.35, 1.0);
}`;

const SKY_VERTEX = `#version 300 es
precision highp float;
in vec2 aCorner;
out vec2 vUv;
void main() {
  vUv = aCorner * 0.5 + 0.5;
  gl_Position = vec4(aCorner, 0.0, 1.0);
}`;

const SKY_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uTop;
uniform vec3 uLow;
uniform vec2 uSunUv;
out vec4 outColor;
void main() {
  vec3 base = mix(uLow, uTop, pow(vUv.y, 0.8));
  float halo = exp(-distance(vUv, uSunUv) * 5.0);
  outColor = vec4(base + vec3(1.0, 0.72, 0.42) * halo * 0.55, 1.0);
}`;

function identity(): Float32Array {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function perspective(fov: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fov / 2);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function lookAt(eye: Vec3, centre: Vec3): Float32Array {
  const forward = normalize([centre[0] - eye[0], centre[1] - eye[1], centre[2] - eye[2]]);
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  return new Float32Array([
    right[0], up[0], -forward[0], 0,
    right[1], up[1], -forward[1], 0,
    right[2], up[2], -forward[2], 0,
    -(right[0] * eye[0] + right[1] * eye[1] + right[2] * eye[2]),
    -(up[0] * eye[0] + up[1] * eye[1] + up[2] * eye[2]),
    forward[0] * eye[0] + forward[1] * eye[1] + forward[2] * eye[2],
    1,
  ]);
}

/** Model matrix that stands a prop on the surface with its own up vector. */
function standing(position: Vec3, scale: number, height: number): Float32Array {
  const up = normalize(position);
  const seed: Vec3 = Math.abs(up[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0];
  const right = normalize(cross(seed, up));
  const ahead = cross(up, right);
  return new Float32Array([
    right[0] * scale, right[1] * scale, right[2] * scale, 0,
    up[0] * height, up[1] * height, up[2] * height, 0,
    ahead[0] * scale, ahead[1] * scale, ahead[2] * scale, 0,
    position[0], position[1], position[2], 1,
  ]);
}

function surface(lat: number, lon: number, radius: number): Vec3 {
  return [Math.cos(lat) * Math.cos(lon) * radius, Math.sin(lat) * radius, Math.cos(lat) * Math.sin(lon) * radius];
}

function hueToRgb(hue: number, saturation: number, lightness: number): Vec3 {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const section = ((hue % 360) + 360) % 360 / 60;
  const second = chroma * (1 - Math.abs((section % 2) - 1));
  const base = lightness - chroma / 2;
  const table: Vec3[] = [
    [chroma, second, 0], [second, chroma, 0], [0, chroma, second],
    [0, second, chroma], [second, 0, chroma], [chroma, 0, second],
  ];
  const picked = table[Math.floor(section) % 6]!;
  return [picked[0] + base, picked[1] + base, picked[2] + base];
}

interface Mesh {
  positions: number[];
  normals: number[];
}

function faceted(triangles: Array<[Vec3, Vec3, Vec3]>): Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  for (const [a, b, c] of triangles) {
    const normal = normalize(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
    for (const point of [a, b, c]) {
      positions.push(point[0], point[1], point[2]);
      normals.push(normal[0], normal[1], normal[2]);
    }
  }
  return { positions, normals };
}

/** Subdivided icosahedron, displaced by the authoritative continents. */
function planetMesh(land: readonly Continent[], subdivisions: number): Mesh {
  const t = (1 + Math.sqrt(5)) / 2;
  const base: Vec3[] = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ];
  const faces: Array<[number, number, number]> = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  let triangles: Array<[Vec3, Vec3, Vec3]> = faces.map(([a, b, c]) => [
    normalize(base[a]!), normalize(base[b]!), normalize(base[c]!),
  ]);
  for (let pass = 0; pass < subdivisions; pass += 1) {
    const split: Array<[Vec3, Vec3, Vec3]> = [];
    for (const [a, b, c] of triangles) {
      const ab = normalize([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
      const bc = normalize([b[0] + c[0], b[1] + c[1], b[2] + c[2]]);
      const ca = normalize([c[0] + a[0], c[1] + a[1], c[2] + a[2]]);
      split.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
    }
    triangles = split;
  }
  const lift = (point: Vec3): Vec3 => {
    const lat = Math.asin(Math.max(-1, Math.min(1, point[1])));
    const lon = Math.atan2(point[2], point[0]);
    const radius = 1 + elevation(land, lat, lon);
    return [point[0] * radius, point[1] * radius, point[2] * radius];
  };
  return faceted(triangles.map(([a, b, c]) => [lift(a), lift(b), lift(c)] as [Vec3, Vec3, Vec3]));
}

function coneMesh(sides: number): Mesh {
  const triangles: Array<[Vec3, Vec3, Vec3]> = [];
  for (let index = 0; index < sides; index += 1) {
    const a = (index / sides) * Math.PI * 2;
    const b = ((index + 1) / sides) * Math.PI * 2;
    const p1: Vec3 = [Math.cos(a), 0, Math.sin(a)];
    const p2: Vec3 = [Math.cos(b), 0, Math.sin(b)];
    triangles.push([p1, p2, [0, 1, 0]], [[0, 0, 0], p2, p1]);
  }
  return faceted(triangles);
}

function boxMesh(): Mesh {
  const corners: Vec3[] = [
    [-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1],
    [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1],
  ];
  const quads: Array<[number, number, number, number]> = [
    [4, 5, 6, 7], [1, 0, 3, 2], [0, 1, 5, 4], [2, 3, 7, 6], [3, 0, 4, 7], [1, 2, 6, 5],
  ];
  const triangles: Array<[Vec3, Vec3, Vec3]> = [];
  for (const [a, b, c, d] of quads) {
    triangles.push([corners[a]!, corners[b]!, corners[c]!], [corners[a]!, corners[c]!, corners[d]!]);
  }
  return faceted(triangles);
}

function octaMesh(): Mesh {
  const points: Vec3[] = [[0, 1, 0], [0, 0, 0], [1, 0.5, 0], [-1, 0.5, 0], [0, 0.5, 1], [0, 0.5, -1]];
  const triangles: Array<[Vec3, Vec3, Vec3]> = [
    [points[0]!, points[2]!, points[4]!], [points[0]!, points[4]!, points[3]!],
    [points[0]!, points[3]!, points[5]!], [points[0]!, points[5]!, points[2]!],
    [points[1]!, points[4]!, points[2]!], [points[1]!, points[3]!, points[4]!],
    [points[1]!, points[5]!, points[3]!], [points[1]!, points[2]!, points[5]!],
  ];
  return faceted(triangles);
}

/** Per-kind appearance: mesh, footprint, height and colour. */
const PROPS: Array<{ mesh: 'cone' | 'box' | 'octa'; scale: number; height: number; tint: Vec3 }> = [
  { mesh: 'cone', scale: 0.035, height: 0.13, tint: [0.16, 0.45, 0.3] },
  { mesh: 'box', scale: 0.034, height: 0.05, tint: [0.44, 0.42, 0.46] },
  { mesh: 'octa', scale: 0.03, height: 0.06, tint: [0.86, 0.46, 0.6] },
  { mesh: 'cone', scale: 0.022, height: 0.2, tint: [0.98, 0.78, 0.36] },
  { mesh: 'box', scale: 0.052, height: 0.11, tint: [0.72, 0.6, 0.45] },
  { mesh: 'octa', scale: 0.055, height: 0.012, tint: [0.3, 0.6, 0.78] },
];

export function create(): GamePlugin {
  let context: GameContext | undefined;
  let root: HTMLElement | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let gl: WebGL2RenderingContext | null = null;
  let status: HTMLElement | undefined;
  let notice: HTMLElement | undefined;
  let phaseLabel: HTMLElement | undefined;
  let logList: HTMLElement | undefined;
  let satchelBar: HTMLElement | undefined;
  let fallback: HTMLElement | undefined;
  let joinButton: HTMLButtonElement | undefined;
  let leaveButton: HTMLButtonElement | undefined;
  let resetButton: HTMLButtonElement | undefined;

  let frame: Frame | undefined;
  let unsubscribe: (() => void) | undefined;
  let animation = 0;
  let active = false;
  let disposed = false;
  let pending = false;
  let yaw = 0.6;
  let pitch = 0.35;
  let dragging = -1;
  let dragFrom: [number, number] = [0, 0];
  let dragStart: [number, number] = [0, 0];
  let terrainKey = '';

  let solid: WebGLProgram | null = null;
  let sky: WebGLProgram | null = null;
  let skyBuffer: WebGLBuffer | null = null;
  let skyArray: WebGLVertexArrayObject | null = null;
  const buffers = new Map<string, { array: WebGLVertexArrayObject; position: WebGLBuffer; normal: WebGLBuffer; count: number }>();

  function compile(vertex: string, fragment: string): WebGLProgram | null {
    if (!gl) return null;
    const program = gl.createProgram();
    if (!program) return null;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    return program;
  }

  function upload(name: string, mesh: Mesh): void {
    if (!gl || !solid) return;
    release(name);
    const array = gl.createVertexArray();
    const position = gl.createBuffer();
    const normal = gl.createBuffer();
    if (!array || !position || !normal) return;
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, position);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.positions), gl.STATIC_DRAW);
    const positionSlot = gl.getAttribLocation(solid, 'aPosition');
    gl.enableVertexAttribArray(positionSlot);
    gl.vertexAttribPointer(positionSlot, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, normal);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.normals), gl.STATIC_DRAW);
    const normalSlot = gl.getAttribLocation(solid, 'aNormal');
    gl.enableVertexAttribArray(normalSlot);
    gl.vertexAttribPointer(normalSlot, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    buffers.set(name, { array, position, normal, count: mesh.positions.length / 3 });
  }

  function release(name: string): void {
    const entry = buffers.get(name);
    if (!entry || !gl) return;
    gl.deleteVertexArray(entry.array);
    gl.deleteBuffer(entry.position);
    gl.deleteBuffer(entry.normal);
    buffers.delete(name);
  }

  function setup(): boolean {
    if (!canvas) return false;
    gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
    if (!gl) return false;
    solid = compile(VERTEX, FRAGMENT);
    sky = compile(SKY_VERTEX, SKY_FRAGMENT);
    if (!solid || !sky) return false;
    skyArray = gl.createVertexArray();
    skyBuffer = gl.createBuffer();
    gl.bindVertexArray(skyArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(sky, 'aCorner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    upload('cone', coneMesh(7));
    upload('box', boxMesh());
    upload('octa', octaMesh());
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    return true;
  }

  async function submit(type: string, payload: unknown): Promise<void> {
    if (!active || disposed || !context) return;
    try {
      const receipt = await context.submitAction({ actionId: crypto.randomUUID(), type, payload });
      if (notice && !disposed) notice.textContent = receipt.status === 'rejected' ? receipt.error?.message ?? 'Action rejected' : '';
    } catch (error) {
      if (notice && !disposed) notice.textContent = String(error);
    }
  }

  async function command(type: string, payload: unknown): Promise<void> {
    if (pending) return;
    pending = true;
    refresh();
    try {
      await submit(type, payload);
    } finally {
      pending = false;
      refresh();
    }
  }

  function onKey(event: KeyboardEvent): void {
    if (!frame || frame.me < 0) return;
    const moves: Record<string, [number, number]> = {
      ArrowUp: [STRIDE, 0], ArrowDown: [-STRIDE, 0], ArrowLeft: [0, -STRIDE], ArrowRight: [0, STRIDE],
      w: [STRIDE, 0], s: [-STRIDE, 0], a: [0, -STRIDE], d: [0, STRIDE],
      W: [STRIDE, 0], S: [-STRIDE, 0], A: [0, -STRIDE], D: [0, STRIDE],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    void submit('walk', { dlat: move[0], dlon: move[1] });
  }

  function refresh(): void {
    if (!frame || !root || disposed) return;
    root.dataset['phase'] = frame.phase;
    root.dataset['tick'] = String(frame.tick);
    root.dataset['round'] = String(frame.round);
    root.dataset['walkers'] = String(frame.walkers.length);
    root.dataset['props'] = String(frame.props.length);
    root.dataset['me'] = String(frame.me);

    const landed = frame.me >= 0;
    const isHost = context?.role === 'host';
    const canAct = context?.role !== 'observer';
    if (joinButton) {
      joinButton.hidden = !canAct || landed;
      joinButton.disabled = pending || frame.walkers.length >= 8;
    }
    if (leaveButton) {
      leaveButton.hidden = !canAct || !landed;
      leaveButton.disabled = pending;
    }
    if (resetButton) {
      resetButton.hidden = !isHost;
      resetButton.disabled = pending;
    }
    if (satchelBar) {
      const packets = frame.satchel ?? [];
      satchelBar.hidden = !landed || packets.length === 0;
      if (satchelBar.childElementCount !== packets.length) {
        satchelBar.replaceChildren(...packets.map((_, slot) => {
          const button = document.createElement('button');
          button.className = 'seed';
          button.dataset['slot'] = String(slot);
          button.onclick = () => void command('plant', { slot });
          return button;
        }));
      }
      packets.forEach((kind, slot) => {
        const button = satchelBar!.children[slot] as HTMLButtonElement | undefined;
        if (!button) return;
        const label = `Plant ${frame!.kinds[kind] ?? 'seed'}`;
        if (button.textContent !== label) button.textContent = label;
        button.disabled = pending;
      });
    }
    if (phaseLabel) {
      const hour = Math.round((frame.sun / (Math.PI * 2)) * 24) % 24;
      phaseLabel.textContent = frame.phase === 'live'
        ? `world ${frame.round + 1} | ${String(hour).padStart(2, '0')}:00 | ${frame.props.length}/${frame.capacity} props`
        : 'planet asleep';
    }
    if (status) {
      const mine = frame.me >= 0 ? frame.walkers[frame.me] : undefined;
      status.textContent = mine
        ? `You have planted ${mine.planted} ${mine.planted === 1 ? 'prop' : 'props'}. ${frame.walkers.length} ${frame.walkers.length === 1 ? 'walker' : 'walkers'} are on the surface.`
        : frame.walkers.length > 0
          ? `${frame.walkers.length} ${frame.walkers.length === 1 ? 'walker is' : 'walkers are'} exploring. Land on the planet to join them.`
          : 'Nobody is on the planet yet. Land to wake the day cycle.';
    }
    if (logList) {
      if (logList.childElementCount !== frame.log.length) {
        logList.replaceChildren(...frame.log.map(() => document.createElement('li')));
      }
      frame.log.forEach((line, index) => {
        const item = logList!.children[index] as HTMLElement | undefined;
        if (item && item.textContent !== line) item.textContent = line;
      });
    }
  }

  function onSnapshot(snapshot: GameSnapshot): void {
    if (disposed || snapshot.gameInstanceId !== context?.gameInstanceId) return;
    const next = snapshot.state as Frame | null;
    if (!next || !Array.isArray(next.walkers)) return;
    frame = next;
    const key = JSON.stringify(next.continents);
    if (key !== terrainKey && gl) {
      terrainKey = key;
      upload('planet', planetMesh(next.continents, 3));
    }
    refresh();
  }

  function paint(name: string, model: Float32Array, color: Vec3): void {
    if (!gl || !solid) return;
    const entry = buffers.get(name);
    if (!entry) return;
    gl.uniformMatrix4fv(gl.getUniformLocation(solid, 'uModel'), false, model);
    gl.uniform3f(gl.getUniformLocation(solid, 'uColor'), color[0], color[1], color[2]);
    gl.bindVertexArray(entry.array);
    gl.drawArrays(gl.TRIANGLES, 0, entry.count);
  }

  function draw(): void {
    animation = requestAnimationFrame(draw);
    if (!gl || !solid || !sky || !canvas || !frame || disposed) return;
    const width = canvas.clientWidth || canvas.width;
    const height = canvas.clientHeight || canvas.height;
    const pixels = Math.min(window.devicePixelRatio || 1, 2);
    const targetWidth = Math.max(1, Math.round(width * pixels));
    const targetHeight = Math.max(1, Math.round(height * pixels));
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);

    const sunDirection: Vec3 = normalize([Math.cos(frame.sun), 0.42, Math.sin(frame.sun)]);
    const daylight = Math.max(0.08, sunDirection[0] * 0.5 + 0.6);

    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(sky);
    gl.uniform3f(gl.getUniformLocation(sky, 'uTop'), SKY_TOP[0], SKY_TOP[1], SKY_TOP[2] * daylight + 0.06);
    gl.uniform3f(gl.getUniformLocation(sky, 'uLow'), SKY_LOW[0] * daylight, SKY_LOW[1] * daylight, SKY_LOW[2] * daylight);
    gl.uniform2f(gl.getUniformLocation(sky, 'uSunUv'), 0.5 + Math.cos(frame.sun) * 0.42, 0.56);
    gl.bindVertexArray(skyArray);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    const distance = 3.1;
    const eye: Vec3 = [
      Math.cos(pitch) * Math.cos(yaw) * distance,
      Math.sin(pitch) * distance,
      Math.cos(pitch) * Math.sin(yaw) * distance,
    ];
    gl.useProgram(solid);
    gl.uniformMatrix4fv(gl.getUniformLocation(solid, 'uProjection'), false,
      perspective(0.82, canvas.width / canvas.height, 0.1, 40));
    gl.uniformMatrix4fv(gl.getUniformLocation(solid, 'uView'), false, lookAt(eye, [0, 0, 0]));
    gl.uniform3f(gl.getUniformLocation(solid, 'uSun'), sunDirection[0], sunDirection[1], sunDirection[2]);
    gl.uniform3f(gl.getUniformLocation(solid, 'uEye'), eye[0], eye[1], eye[2]);

    paint('planet', identity(), [0.26, 0.42, 0.3]);

    for (const prop of frame.props) {
      const look = PROPS[prop.kind % PROPS.length]!;
      const radius = 1 + elevation(frame.continents, prop.lat, prop.lon);
      const tint = hueToRgb(prop.hue, 0.35, 0.52);
      const color: Vec3 = [
        look.tint[0] * 0.72 + tint[0] * 0.28,
        look.tint[1] * 0.72 + tint[1] * 0.28,
        look.tint[2] * 0.72 + tint[2] * 0.28,
      ];
      paint(look.mesh, standing(surface(prop.lat, prop.lon, radius), look.scale, look.height), color);
    }

    const bob = 1 + Math.sin(performance.now() / 500) * 0.012;
    frame.walkers.forEach((walker, index) => {
      const radius = (1 + elevation(frame!.continents, walker.lat, walker.lon)) * bob;
      const colour = hueToRgb(walker.hue, 0.72, index === frame!.me ? 0.68 : 0.5);
      paint('octa', standing(surface(walker.lat, walker.lon, radius), 0.045, 0.12), colour);
      paint('cone', standing(surface(walker.lat, walker.lon, radius + 0.1), 0.016, 0.06), [1, 0.86, 0.6]);
    });
  }

  return {
    async initialize(next: GameContext): Promise<void> {
      context = next;
      const host = document.createElement('section');
      host.dataset['game'] = 'tiny-planet';
      host.style.cssText = 'width:100%;min-width:0;max-width:1100px;margin:auto;padding:12px;box-sizing:border-box;background:#120f22;color:#ffe9c7;border-radius:14px';
      const shadow = host.attachShadow({ mode: 'open' });
      const sheet = document.createElement('style');
      sheet.textContent = STYLE;
      const body = document.createElement('div');
      body.innerHTML = MARKUP;
      shadow.append(sheet, ...Array.from(body.childNodes));
      root = host;

      canvas = shadow.querySelector('canvas') ?? undefined;
      status = shadow.getElementById('status') ?? undefined;
      notice = shadow.getElementById('notice') ?? undefined;
      phaseLabel = shadow.getElementById('phase') ?? undefined;
      logList = shadow.getElementById('log') ?? undefined;
      satchelBar = shadow.getElementById('satchel') ?? undefined;
      fallback = shadow.getElementById('fallback') ?? undefined;
      joinButton = (shadow.getElementById('join') as HTMLButtonElement | null) ?? undefined;
      leaveButton = (shadow.getElementById('leave') as HTMLButtonElement | null) ?? undefined;
      resetButton = (shadow.getElementById('reset') as HTMLButtonElement | null) ?? undefined;

      if (canvas) {
        canvas.setAttribute('aria-label', 'Tiny Planet globe');
        canvas.onkeydown = onKey;
        canvas.onpointerdown = (event) => {
          if (!event.isPrimary || !canvas) return;
          canvas.setPointerCapture(event.pointerId);
          dragging = event.pointerId;
          dragFrom = [event.clientX, event.clientY];
          dragStart = [yaw, pitch];
        };
        canvas.onpointermove = (event) => {
          if (event.pointerId !== dragging) return;
          yaw = dragStart[0] - (event.clientX - dragFrom[0]) * 0.008;
          pitch = Math.max(-1.3, Math.min(1.3, dragStart[1] + (event.clientY - dragFrom[1]) * 0.006));
        };
        canvas.onpointerup = canvas.onpointercancel = () => {
          dragging = -1;
        };
      }
      const ready = setup();
      if (!ready) {
        if (canvas) canvas.hidden = true;
        if (fallback) fallback.hidden = false;
      }

      if (joinButton) joinButton.onclick = () => void command('join', {});
      if (leaveButton) leaveButton.onclick = () => void command('leave', {});
      if (resetButton) resetButton.onclick = () => void command('reset', { round: frame?.round ?? 0 });

      next.mountElement.appendChild(host);
      unsubscribe = next.onSnapshot(onSnapshot);
      onSnapshot(await next.getSnapshot());
    },

    async start(): Promise<void> {
      active = true;
      if (!animation && gl) animation = requestAnimationFrame(draw);
      refresh();
    },

    async pause(): Promise<void> {
      active = false;
      cancelAnimationFrame(animation);
      animation = 0;
    },

    async resume(): Promise<void> {
      active = true;
      if (!animation && gl) animation = requestAnimationFrame(draw);
    },

    async stop(): Promise<void> {
      active = false;
      cancelAnimationFrame(animation);
      animation = 0;
    },

    async dispose(): Promise<void> {
      if (disposed) return;
      disposed = true;
      active = false;
      cancelAnimationFrame(animation);
      animation = 0;
      unsubscribe?.();
      unsubscribe = undefined;
      if (canvas) {
        canvas.onkeydown = null;
        canvas.onpointerdown = null;
        canvas.onpointermove = null;
        canvas.onpointerup = null;
        canvas.onpointercancel = null;
      }
      if (gl) {
        for (const name of [...buffers.keys()]) release(name);
        if (skyArray) gl.deleteVertexArray(skyArray);
        if (skyBuffer) gl.deleteBuffer(skyBuffer);
        if (solid) gl.deleteProgram(solid);
        if (sky) gl.deleteProgram(sky);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
      skyArray = null;
      skyBuffer = null;
      solid = null;
      sky = null;
      gl = null;
      root?.remove();
      root = undefined;
      canvas = undefined;
      frame = undefined;
      context = undefined;
    },
  };
}
