/**
 * Swords & Wizards 3D client (SDK-001 lifecycle, webgl rendering adapter).
 *
 * Visual design follows classic virtual-tabletop 3D scenes (Open-VTT's lit
 * dungeon maps and Three.js example scenes): an isometric torch-lit dungeon
 * with fog, stone floor tiles, raised wall blocks, glowing hero/monster
 * tokens with floating HP bars, and selection/move/attack highlight rings.
 *
 * Authoritative-ws only: every state change goes through the runtime; the
 * latest snapshot drives the scene. Three.js is bundled by esbuild.
 */
import type { GameContext, GamePlugin, GameSnapshot } from '@play-platform/contracts';
import * as THREE from 'three';
import type { GameSnapshotState, HeroClass, SnapshotCombatant } from '../src/index.js';

const CELL = 1;
const HERO_TINT: Record<HeroClass, number> = { swords: 0x2dd4a7, wizards: 0xa78bfa };
const MONSTER_TINTS = [0x84cc16, 0xf59e0b, 0xef4444, 0xb45309];

interface UnitVisual {
  group: THREE.Group;
  ring: THREE.Mesh;
  label: HTMLDivElement;
  pos: { x: number; y: number };
  down: boolean;
}

const styles = `
  :host { display:block; width:100%; min-width:0; font-family:ui-sans-serif,system-ui,sans-serif; color:#e7e5df; }
  .sw { position:relative; width:100%; aspect-ratio:16/10; max-height:78vh; background:#0b0a08; border-radius:10px; overflow:hidden; border:1px solid #292524; }
  canvas { display:block; width:100%!important; height:100%!important; }
  .hud { position:absolute; inset:0; pointer-events:none; }
  .topbar { position:absolute; top:10px; left:12px; right:12px; display:flex; justify-content:space-between; align-items:flex-start; gap:8px; }
  .banner { background:rgba(12,10,9,.82); border:1px solid #44403c; border-radius:8px; padding:6px 12px; font-size:13px; letter-spacing:.04em; }
  .banner b { color:#fbbf24; }
  .phase { text-transform:capitalize; }
  .panel { position:absolute; right:10px; top:56px; bottom:10px; width:min(300px,38%); display:flex; flex-direction:column; gap:8px; pointer-events:auto; }
  .log { flex:1; overflow-y:auto; background:rgba(12,10,9,.85); border:1px solid #44403c; border-radius:8px; padding:8px; font-size:12px; line-height:1.5; }
  .log p { margin:0 0 4px; color:#d6d3d1; }
  .log p .hit { color:#4ade80; } .log p .miss { color:#f87171; }
  .log p.rnd { color:#fbbf24; font-weight:600; margin-top:6px; }
  .controls { display:flex; flex-wrap:wrap; gap:6px; pointer-events:auto; }
  button { pointer-events:auto; background:#1c1917; color:#e7e5df; border:1px solid #57534e; border-radius:7px; padding:7px 12px; font-size:13px; cursor:pointer; }
  button:hover:not(:disabled) { background:#292524; border-color:#fbbf24; }
  button:disabled { opacity:.45; cursor:default; }
  button.primary { background:#78350f; border-color:#fbbf24; color:#fde68a; }
  button.classpick { display:flex; flex-direction:column; align-items:flex-start; gap:2px; min-width:130px; text-align:left; }
  button.classpick small { color:#a8a29e; font-size:11px; }
  button[aria-pressed="true"] { border-color:#fbbf24; background:#451a03; }
  .notice { position:absolute; left:12px; bottom:10px; max-width:60%; background:rgba(69,26,3,.9); border:1px solid #b45309; border-radius:8px; padding:6px 10px; font-size:12px; color:#fde68a; }
  .notice:empty { display:none; }
  .labels { position:absolute; inset:0; overflow:hidden; pointer-events:none; }
  .unit-label { position:absolute; transform:translate(-50%,-100%); font-size:11px; text-align:center; color:#fff; text-shadow:0 1px 3px #000; white-space:nowrap; pointer-events:none; }
  .unit-label .hpbar { width:44px; height:4px; background:#1c1917; border:1px solid #000; border-radius:2px; margin:2px auto 0; }
  .unit-label .hpbar i { display:block; height:100%; background:#4ade80; border-radius:1px; }
  .hint { position:absolute; left:12px; top:56px; background:rgba(12,10,9,.75); border:1px solid #44403c; border-radius:8px; padding:6px 10px; font-size:12px; color:#d6d3d1; max-width:280px; }
  .endcard { position:absolute; inset:0; display:grid; place-items:center; background:rgba(0,0,0,.55); pointer-events:none; }
  .endcard h2 { font-size:42px; margin:0; text-shadow:0 2px 12px #000; }
  .endcard.victory h2 { color:#fbbf24; } .endcard.defeat h2 { color:#ef4444; }
`;

export function create(): GamePlugin {
  let context: GameContext | undefined;
  let root: HTMLElement | undefined;
  let shadow: ShadowRoot | undefined;
  let renderer: THREE.WebGLRenderer | undefined;
  let scene: THREE.Scene | undefined;
  let camera: THREE.PerspectiveCamera | undefined;
  let raycaster: THREE.Raycaster | undefined;
  let unsubscribe: (() => void) | undefined;
  let resizeObserver: ResizeObserver | undefined;
  let frameHandle = 0;
  let disposed = false;
  let pending = false;
  let message = '';
  let snapshot: GameSnapshotState | undefined;
  let chosenClass: HeroClass = 'swords';

  const units = new Map<string, UnitVisual>();
  const cellMeshes: THREE.Mesh[][] = [];
  const highlightMeshes: THREE.Mesh[] = [];
  let boardGroup: THREE.Group | undefined;
  let labelLayer: HTMLDivElement | undefined;
  const pointer = new THREE.Vector2();

  const el = <T extends HTMLElement>(selector: string) => shadow!.querySelector<T>(selector)!;

  function gridToWorld(x: number, y: number): THREE.Vector3 {
    const w = snapshot?.grid.width ?? 12;
    const h = snapshot?.grid.height ?? 12;
    return new THREE.Vector3((x - (w - 1) / 2) * CELL, 0, (y - (h - 1) / 2) * CELL);
  }

  function disposeGroup(group: THREE.Object3D): void {
    group.traverse(node => {
      if (node instanceof THREE.Mesh || node instanceof THREE.Sprite) {
        (node as THREE.Mesh).geometry?.dispose();
        const mats = Array.isArray((node as THREE.Mesh).material) ? (node as THREE.Mesh).material as THREE.Material[] : [(node as THREE.Mesh).material as THREE.Material];
        for (const mat of mats) mat?.dispose();
      }
    });
  }

  function buildBoard(state: GameSnapshotState): void {
    if (!scene) return;
    if (boardGroup) { scene.remove(boardGroup); disposeGroup(boardGroup); }
    cellMeshes.length = 0;
    boardGroup = new THREE.Group();

    const floorGeo = new THREE.BoxGeometry(CELL * 0.98, 0.08, CELL * 0.98);
    const wallGeo = new THREE.BoxGeometry(CELL * 0.96, 0.9, CELL * 0.96);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x35302a, roughness: 0.95, metalness: 0.02 });
    const floorAlt = new THREE.MeshStandardMaterial({ color: 0x2e2a24, roughness: 0.95, metalness: 0.02 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.85, metalness: 0.08 });

    const walls = new Set(state.grid.walls.map(wall => `${wall.x},${wall.y}`));
    for (let y = 0; y < state.grid.height; y++) {
      const row: THREE.Mesh[] = [];
      for (let x = 0; x < state.grid.width; x++) {
        const isWall = walls.has(`${x},${y}`);
        const mesh = new THREE.Mesh(isWall ? wallGeo : floorGeo, isWall ? wallMat : ((x + y) % 2 ? floorAlt : floorMat));
        const pos = gridToWorld(x, y);
        mesh.position.set(pos.x, isWall ? 0.45 : -0.04, pos.z);
        mesh.userData = { cell: { x, y }, wall: isWall };
        mesh.receiveShadow = true;
        if (isWall) mesh.castShadow = true;
        boardGroup.add(mesh);
        row.push(mesh);
      }
      cellMeshes.push(row);
    }

    // Stone table rim + torch lights at the corners (VTT lighting).
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(state.grid.width * CELL + 1.4, 0.5, state.grid.height * CELL + 1.4),
      new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 1 }),
    );
    rim.position.y = -0.34;
    boardGroup.add(rim);
    const torchColor = 0xffb661;
    for (const [cx, cy] of [[0, 0], [state.grid.width - 1, 0], [0, state.grid.height - 1], [state.grid.width - 1, state.grid.height - 1]] as const) {
      const pos = gridToWorld(cx, cy);
      const light = new THREE.PointLight(torchColor, 6, 9, 1.8);
      light.position.set(pos.x, 1.6, pos.z);
      boardGroup.add(light);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
      flame.position.set(pos.x, 1.5, pos.z);
      boardGroup.add(flame);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.4, 8), new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.9 }));
      post.position.set(pos.x, 0.75, pos.z);
      boardGroup.add(post);
    }
    scene.add(boardGroup);
  }

  function makeToken(unit: SnapshotCombatant): THREE.Group {
    const group = new THREE.Group();
    const isHero = unit.kind === 'hero';
    const tint = isHero ? HERO_TINT[unit.cls ?? 'swords'] : MONSTER_TINTS[Number(unit.id.split('_')[1] ?? 0) % MONSTER_TINTS.length]!;
    const bodyMat = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.5, metalness: 0.25, emissive: tint, emissiveIntensity: 0.18 });
    if (isHero && unit.cls === 'wizards') {
      const robe = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.9, 18), bodyMat);
      robe.position.y = 0.45; robe.castShadow = true;
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 14), new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.7 }));
      hat.position.y = 1.05; hat.castShadow = true;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), new THREE.MeshBasicMaterial({ color: 0xc4b5fd }));
      orb.position.set(0.3, 0.95, 0);
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
      staff.position.set(0.3, 0.55, 0);
      const glow = new THREE.PointLight(0xa78bfa, 2.4, 3, 2);
      glow.position.copy(orb.position);
      group.add(robe, hat, staff, orb, glow);
    } else if (isHero) {
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.5, 6, 12), bodyMat);
      torso.position.y = 0.55; torso.castShadow = true;
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), new THREE.MeshStandardMaterial({ color: 0xd6d3d1, metalness: 0.7, roughness: 0.3 }));
      helm.position.y = 1.02; helm.castShadow = true;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.75, 0.12), new THREE.MeshStandardMaterial({ color: 0xe7e5df, metalness: 0.9, roughness: 0.15 }));
      blade.position.set(0.34, 0.75, 0); blade.rotation.z = -0.35;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.18), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.6, roughness: 0.4 }));
      guard.position.set(0.28, 0.45, 0);
      group.add(torso, helm, blade, guard);
    } else {
      const bulk = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12), bodyMat);
      bulk.position.y = 0.42; bulk.scale.y = 1.25; bulk.castShadow = true;
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe4e6 });
      for (const side of [-0.11, 0.11]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
        eye.position.set(side, 0.55, 0.24);
        group.add(eye);
      }
      const club = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.6, 8), new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.95 }));
      club.position.set(0.32, 0.5, 0); club.rotation.z = -0.5;
      const menace = new THREE.PointLight(tint, 1.6, 2.6, 2);
      menace.position.y = 0.6;
      group.add(bulk, club, menace);
    }
    // Base ring.
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.34, 0.42, 28),
      new THREE.MeshBasicMaterial({ color: isHero ? 0x4ade80 : 0xef4444, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    group.add(ring);
    group.userData = { unitId: unit.id };
    return group;
  }

  function makeLabel(unit: SnapshotCombatant): HTMLDivElement {
    const label = document.createElement('div');
    label.className = 'unit-label';
    label.innerHTML = `<span></span><div class="hpbar"><i></i></div>`;
    labelLayer!.append(label);
    return label;
  }

  function syncUnits(state: GameSnapshotState): void {
    const all = [...Object.values(state.heroes), ...Object.values(state.monsters)];
    const ids = new Set(all.map(unit => unit.id));
    for (const [id, visual] of units) {
      if (!ids.has(id)) {
        scene?.remove(visual.group);
        visual.label.remove();
        disposeGroup(visual.group);
        units.delete(id);
      }
    }
    for (const unit of all) {
      let visual = units.get(unit.id);
      if (!visual) {
        const group = makeToken(unit);
        const label = makeLabel(unit);
        scene!.add(group);
        const ring = group.children.at(-1) as THREE.Mesh;
        visual = { group, ring, label, pos: unit.pos, down: unit.down };
        units.set(unit.id, visual);
      }
      const world = gridToWorld(unit.pos.x, unit.pos.y);
      visual.group.position.set(world.x, unit.down ? 0.02 : 0, world.z);
      visual.group.rotation.z = unit.down ? Math.PI / 2 : 0;
      const me = context?.participantId ?? '';
      const isMe = unit.id === me;
      const mat = visual.ring.material as THREE.MeshBasicMaterial;
      mat.color.set(isMe ? 0xfbbf24 : unit.kind === 'hero' ? 0x4ade80 : 0xef4444);
      mat.opacity = isMe ? 1 : 0.7;
      visual.ring.scale.setScalar(isMe ? 1.25 : 1);
      const span = visual.label.querySelector('span')!;
      span.textContent = unit.kind === 'hero' ? (isMe ? `${unit.name} (you)` : unit.name) : unit.name;
      span.style.color = unit.kind === 'hero' ? '#a7f3d0' : '#fecaca';
      const fill = visual.label.querySelector('i') as HTMLElement;
      fill.style.width = `${Math.round((unit.hp / unit.maxHp) * 100)}%`;
      fill.style.background = unit.hp / unit.maxHp > 0.5 ? '#4ade80' : unit.hp / unit.maxHp > 0.25 ? '#fbbf24' : '#ef4444';
      visual.label.style.opacity = unit.down ? '0.45' : '1';
      visual.pos = unit.pos;
      visual.down = unit.down;
    }
  }

  function updateLabels(): void {
    if (!camera || !renderer || !labelLayer) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const world = new THREE.Vector3();
    for (const visual of units.values()) {
      world.copy(visual.group.position);
      world.y += 1.45;
      world.project(camera);
      const sx = (world.x * 0.5 + 0.5) * rect.width;
      const sy = (-world.y * 0.5 + 0.5) * rect.height;
      visual.label.style.left = `${sx}px`;
      visual.label.style.top = `${sy}px`;
      visual.label.style.display = world.z < 1 ? '' : 'none';
    }
  }

  function clearHighlights(): void {
    for (const mesh of highlightMeshes) { boardGroup?.remove(mesh); mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }
    highlightMeshes.length = 0;
  }

  /** BFS over walkable cells, mirroring the runtime's movement rule. */
  function reachableCells(me: SnapshotCombatant, state: GameSnapshotState): { x: number; y: number }[] {
    const occupied = new Set([...Object.values(state.heroes), ...Object.values(state.monsters)]
      .filter(unit => !unit.down).map(unit => `${unit.pos.x},${unit.pos.y}`));
    const walls = new Set(state.grid.walls.map(wall => `${wall.x},${wall.y}`));
    const speed = me.cls === 'swords' ? 5 : 4;
    const seen = new Set([`${me.pos.x},${me.pos.y}`]);
    const found: { x: number; y: number }[] = [];
    let frontier = [me.pos];
    for (let steps = 1; steps <= speed; steps++) {
      const next: { x: number; y: number }[] = [];
      for (const cell of frontier) {
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          if (dx === 0 && dy === 0) continue;
          const probe = { x: cell.x + dx, y: cell.y + dy };
          const key = `${probe.x},${probe.y}`;
          if (probe.x < 0 || probe.x >= state.grid.width || probe.y < 0 || probe.y >= state.grid.height) continue;
          if (seen.has(key) || walls.has(key) || occupied.has(key)) continue;
          seen.add(key);
          found.push(probe);
          next.push(probe);
        }
      }
      frontier = next;
    }
    return found;
  }

  function inRangeTargets(me: SnapshotCombatant, state: GameSnapshotState): SnapshotCombatant[] {
    const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    return Object.values(state.monsters).filter(monster => !monster.down && distance(me.pos, monster.pos) <= me.range);
  }

  function showMoveHints(): void {
    if (!snapshot || !boardGroup) return;
    const me = snapshot.heroes[context?.participantId ?? ''];
    if (!me || me.down || me.moved || snapshot.phase !== 'delve') return;
    for (const cell of reachableCells(me, snapshot)) {
      const mark = new THREE.Mesh(
        new THREE.RingGeometry(0.3, 0.4, 4),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
      );
      const world = gridToWorld(cell.x, cell.y);
      mark.position.set(world.x, 0.03, world.z);
      mark.rotation.x = -Math.PI / 2;
      mark.rotation.z = Math.PI / 4;
      mark.userData = { cell, wall: false };
      boardGroup.add(mark);
      highlightMeshes.push(mark);
    }
  }

  function submit(type: string, payload: unknown = {}): void {
    if (!context || pending) return;
    pending = true;
    message = '';
    renderHud();
    void context.submitAction({ actionId: crypto.randomUUID(), type, payload })
      .then(receipt => { if (receipt.status === 'rejected') message = receipt.error?.message ?? 'Action rejected'; })
      .catch(error => { message = String(error); })
      .finally(() => { pending = false; renderHud(); });
  }

  function onPointerDown(event: PointerEvent): void {
    if (!snapshot || !renderer || !camera || snapshot.phase !== 'delve') return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster!.setFromCamera(pointer, camera);
    const me = snapshot.heroes[context?.participantId ?? ''];
    if (!me || me.down) return;

    // Token click: attack a monster when in range; clicking yourself shows moves.
    const tokenHits = raycaster!.intersectObjects([...units.values()].map(visual => visual.group), true);
    for (const hit of tokenHits) {
      let node: THREE.Object3D | null = hit.object;
      while (node && !node.userData['unitId']) node = node.parent;
      if (!node) continue;
      const id = node.userData['unitId'] as string;
      if (snapshot.monsters[id] && !snapshot.monsters[id]!.down) {
        if (!me.acted) submit('attack', { target: id });
        else { message = 'You have already acted this round.'; renderHud(); }
        return;
      }
      if (id === me.id) {
        clearHighlights();
        if (!me.moved) showMoveHints();
        renderHud();
        return;
      }
    }
    // Cell click: move (only when not already moved).
    const cellHits = raycaster!.intersectObjects([...cellMeshes.flat(), ...highlightMeshes], false);
    for (const hit of cellHits) {
      const cell = hit.object.userData['cell'] as { x: number; y: number } | undefined;
      if (!cell || (hit.object.userData['wall'] as boolean)) continue;
      if (!me.moved) submit('move', { to: cell });
      else { message = 'You have already moved this round.'; renderHud(); }
      return;
    }
    clearHighlights();
    renderHud();
  }

  function renderHud(): void {
    if (!shadow || !snapshot) return;
    const me = snapshot.heroes[context?.participantId ?? ''];
    el<HTMLElement>('.phase').textContent = snapshot.phase === 'muster' ? 'Muster' : snapshot.phase === 'delve' ? `Round ${snapshot.round}` : snapshot.phase;
    el<HTMLElement>('.seats').textContent = `${Object.keys(snapshot.heroes).length} / ${snapshot.seats} heroes`;
    el<HTMLElement>('.notice').textContent = message;

    el<HTMLElement>('.muster-controls').style.display = snapshot.phase === 'muster' ? '' : 'none';
    el<HTMLElement>('.delve-controls').style.display = snapshot.phase === 'delve' ? '' : 'none';

    const begin = el<HTMLButtonElement>('.begin');
    begin.style.display = context?.role === 'host' ? '' : 'none';
    begin.disabled = pending || !Object.keys(snapshot.heroes).length;

    for (const pick of Array.from(shadow.querySelectorAll<HTMLButtonElement>('.classpick'))) {
      pick.setAttribute('aria-pressed', String(pick.dataset['cls'] === chosenClass));
    }
    const sit = el<HTMLButtonElement>('.sit');
    sit.disabled = pending || !!me;
    sit.textContent = me ? `Seated: ${me.name}` : `Take a seat as ${chosenClass === 'swords' ? 'Swordfighter' : 'Wizard'}`;

    const hint = el<HTMLElement>('.hint');
    if (snapshot.phase === 'delve' && me && !me.down) {
      const bits = [me.moved ? '✓ moved' : 'click a highlighted square to move', me.acted ? '✓ acted' : 'click a monster in range to attack'];
      hint.textContent = `${me.name} — ${bits.join(' · ')}`;
      hint.style.display = '';
    } else hint.style.display = 'none';

    // DOM action bar: the same moves/attacks the 3D board offers, as buttons
    // (mobile play and automated tests cannot reliably click 3D tokens).
    const delveControls = el<HTMLElement>('.delve-controls');
    delveControls.replaceChildren();
    if (snapshot.phase === 'delve' && me && !me.down) {
      if (!me.moved) {
        for (const cell of reachableCells(me, snapshot).slice(0, 6)) {
          const button = document.createElement('button');
          button.dataset['moveTo'] = `${cell.x},${cell.y}`;
          button.textContent = `Move to ${cell.x},${cell.y}`;
          button.disabled = pending;
          button.onclick = () => submit('move', { to: cell });
          delveControls.append(button);
        }
      }
      if (!me.acted) {
        for (const target of inRangeTargets(me, snapshot)) {
          const button = document.createElement('button');
          button.dataset['attackTarget'] = target.id;
          button.textContent = `⚔ ${target.name} (${target.hp}/${target.maxHp})`;
          button.disabled = pending;
          button.onclick = () => submit('attack', { target: target.id });
          delveControls.append(button);
        }
        const hold = document.createElement('button');
        hold.dataset['waitAction'] = '1';
        hold.textContent = 'Hold (defend)';
        hold.disabled = pending;
        hold.onclick = () => submit('wait');
        delveControls.append(hold);
      }
      if (!delveControls.children.length) {
        const done = document.createElement('div');
        done.style.cssText = 'font-size:12px;color:#a8a29e;padding:4px 2px';
        done.textContent = 'Turn complete — waiting for the rest of the party.';
        delveControls.append(done);
      }
    }

    const end = el<HTMLElement>('.endcard');
    end.className = `endcard ${snapshot.phase}`;
    end.style.display = snapshot.phase === 'victory' || snapshot.phase === 'defeat' ? '' : 'none';
    end.querySelector('h2')!.textContent = snapshot.phase === 'victory' ? '⚔ Victory!' : '☠ The party has fallen…';

    // Battle log.
    const log = el<HTMLElement>('.log');
    const atBottom = log.scrollTop + log.clientHeight >= log.scrollHeight - 30;
    log.replaceChildren(...snapshot.log.slice(-40).map(entry => {
      const p = document.createElement('p');
      if (entry.roll) {
        const span = document.createElement('span');
        span.className = entry.roll.hit ? 'hit' : 'miss';
        span.textContent = entry.text;
        p.append(span);
      } else {
        p.textContent = entry.text;
        if (/^Round \d+ begins/.test(entry.text)) p.className = 'rnd';
      }
      return p;
    }));
    if (atBottom) log.scrollTop = log.scrollHeight;
  }

  function receive(next: GameSnapshot): void {
    if (next.gameInstanceId !== context?.gameInstanceId || !next.state || disposed) return;
    const state = next.state as GameSnapshotState;
    const boardChanged = !snapshot || snapshot.grid.width !== state.grid.width || snapshot.grid.height !== state.grid.height;
    snapshot = state;
    if (boardChanged && scene) buildBoard(state);
    syncUnits(state);
    clearHighlights();
    renderHud();
  }

  function animate(): void {
    if (disposed) return;
    frameHandle = requestAnimationFrame(animate);
    const time = performance.now() * 0.001;
    // Torch flicker + idle bobbing bring the tabletop to life.
    boardGroup?.traverse(node => {
      if (node instanceof THREE.PointLight && node.color.getHex() === 0xffb661) {
        node.intensity = 5.4 + Math.sin(time * 9 + node.position.x * 3) * 0.9 + Math.sin(time * 23) * 0.35;
      }
    });
    for (const visual of units.values()) {
      if (!visual.down) visual.group.position.y = 0.02 + Math.sin(time * 2 + visual.group.position.x) * 0.02;
    }
    if (renderer && scene && camera) renderer.render(scene, camera);
    updateLabels();
  }

  function resize(): void {
    if (!renderer || !camera || !shadow) return;
    const host = shadow.querySelector('.sw') as HTMLElement | null;
    if (!host) return;
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  return {
    async initialize(ctx: GameContext) {
      context = ctx;
      root = document.createElement('section');
      root.dataset['game'] = 'swords-and-wizards';
      shadow = root.attachShadow({ mode: 'open' });
      ctx.mountElement.append(root);
      const style = document.createElement('style');
      style.textContent = styles;
      const stage = document.createElement('div');
      stage.className = 'sw';
      stage.innerHTML = `
        <div class="hud">
          <div class="topbar">
            <div class="banner"><b>Swords &amp; Wizards</b> · <span class="phase">Muster</span></div>
            <div class="banner"><span class="seats">0 / 4 heroes</span></div>
          </div>
          <div class="hint" style="display:none"></div>
          <div class="panel">
            <div class="controls muster-controls">
              <button class="classpick" data-cls="swords" aria-pressed="true"><b>⚔ Swordfighter</b><small>HP 24 · AC 16 · d8+3 melee</small></button>
              <button class="classpick" data-cls="wizards" aria-pressed="false"><b>✦ Wizard</b><small>HP 14 · AC 12 · d6+2 bolt (range 5)</small></button>
              <button class="sit primary">Take a seat</button>
              <button class="begin">Begin the delve</button>
            </div>
            <div class="controls delve-controls" style="display:none"></div>
            <div class="log" part="log"></div>
          </div>
          <div class="notice"></div>
          <div class="endcard" style="display:none"><h2></h2></div>
          <div class="labels"></div>
        </div>`;
      shadow.append(style, stage);
      labelLayer = stage.querySelector<HTMLDivElement>('.labels')!;

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0b0a08);
      scene.fog = new THREE.FogExp2(0x0b0a08, 0.055);
      camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.1, 100);
      camera.position.set(7.6, 10.5, 7.6);
      camera.lookAt(0, 0, 0);
      scene.add(new THREE.AmbientLight(0x3f3a34, 1.1));
      const moon = new THREE.DirectionalLight(0x9db4d4, 0.55);
      moon.position.set(-6, 12, -4);
      moon.castShadow = true;
      scene.add(moon);

      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      stage.prepend(renderer.domElement);
      raycaster = new THREE.Raycaster();
      renderer.domElement.addEventListener('pointerdown', onPointerDown);

      stage.querySelectorAll<HTMLButtonElement>('.classpick').forEach(button => {
        button.onclick = () => { chosenClass = button.dataset['cls'] as HeroClass; renderHud(); };
      });
      stage.querySelector<HTMLButtonElement>('.sit')!.onclick = () => submit('sit', { cls: chosenClass });
      stage.querySelector<HTMLButtonElement>('.begin')!.onclick = () => submit('begin');

      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(stage);
      resize();

      unsubscribe = ctx.onSnapshot(receive);
      const initial = await ctx.getSnapshot();
      if (initial) receive(initial);
      animate();
    },

    async start() {},
    async pause() {},
    async resume() {},
    async stop() {},

    /** Idempotent: releases the renderer, board, labels and subscriptions. */
    async dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frameHandle);
      unsubscribe?.();
      resizeObserver?.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      if (boardGroup && scene) { scene.remove(boardGroup); disposeGroup(boardGroup); }
      for (const visual of units.values()) { disposeGroup(visual.group); visual.label.remove(); }
      units.clear();
      clearHighlights();
      renderer?.dispose();
      renderer?.domElement.remove();
      root?.remove();
    },
  };
}