// Course viewer: ride the mountain, watch it ridden, or jump straight to any section.

import { clearView } from './world/chase';
import * as THREE from 'three';
import { CAST } from './art/cast';
import { buildCharacter } from './art/character';
import { RiderPoser } from './art/ride-pose';
import { pilot } from './course/pilot';
import { KEY_J, KEY_K, KEY_L } from './sim/tricks';
import { Input, NO_INPUT, Rider, createRider, forward, stepRider } from './sim/rider';
import { COURSES, RAILS, TERRAIN, height, loadCourse, normal } from './sim/terrain';
import { setRails } from './sim/rails';
import { buildWorld } from './world/world';
import { CrateField } from './race/crates';

// course.html?course=big-mountain rides another course than the first.
const wanted = COURSES[new URLSearchParams(location.search).get('course') ?? ''];
if (wanted) {
  loadCourse(wanted);
  setRails(RAILS);
}

const STEP = 1 / 120;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 1600);
const t0 = performance.now();
const world = buildWorld(scene, TERRAIN);
const crates = new CrateField(TERRAIN.crates);
world.crates(crates.open);
const buildMs = performance.now() - t0;

// The comic book look is on trial for one section. Hazmad turned it down, so it is off until asked for.
// C goes around: old, old on the left and new on the right, then new.
type LookMode = 'old' | 'new' | 'split';
const TRIAL = TERRAIN.course.sections.findIndex((s) => s.name === 'Air Mail');
const setComic = world.comic(TERRAIN.course.sections[TRIAL].z - 40, TERRAIN.course.sections[TRIAL + 1]?.z ?? TERRAIN.finishZ);
let lookMode: LookMode = 'old';

interface Racer {
  sim: Rider;
  root: THREE.Group;
  offset: number;
  poser: RiderPoser;
  input: Input;
}

const racers: Racer[] = CAST.map((c, i) => {
  const root = new THREE.Group();
  const ch = buildCharacter(c.look, c.ride);
  root.add(ch.root);
  root.visible = i === 0;
  scene.add(root);
  return { sim: createRider(), root, offset: 0, poser: new RiderPoser(ch), input: NO_INPUT };
});

let auto = false;
let crowd = false;
let checkpoint = -1;
let camReady = false;

/** Put the riders on the snow at z, already moving unless it is the start. */
function goTo(z: number): void {
  racers.forEach((r, i) => {
    r.sim = createRider();
    const lane = crowd || i > 0 ? (i - (racers.length - 1) / 2) * TERRAIN.course.slotSpacing : 0;
    const at = z <= 6 ? 6 : z;
    const x = TERRAIN.centerX(at) + lane;
    r.offset = lane * 0.35;
    r.sim.pos = { x, y: height(x, at), z: at };
    if (z > 6) {
      const s = TERRAIN.centerSlope(at);
      const k = 24 / Math.hypot(s, 1);
      r.sim.vel = { x: s * k, y: 0, z: k };
      r.sim.yaw = Math.atan2(s, 1);
    }
  });
  camReady = false;
}

const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  const pick = /^Digit([1-9])$/.exec(e.code);
  const section = pick && TERRAIN.course.sections[Number(pick[1]) - 1];
  if (section) {
    checkpoint = Number(pick[1]) - 2;
    goTo(section.z);
  } else if (e.code === 'KeyR') goTo(checkpoint < 0 || racers[0].sim.finished ? 0 : TERRAIN.checkpoints[checkpoint].z);
  else if (e.code === 'KeyF') auto = !auto;
  else if (e.code === 'KeyC') lookMode = lookMode === 'new' ? 'old' : lookMode === 'old' ? 'split' : 'new';
  else if (e.code === 'KeyG') setCrowd(!crowd);
  else if (e.code === 'KeyH') {
    const h = document.getElementById('help')!;
    h.hidden = !h.hidden;
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

function setCrowd(on: boolean): void {
  crowd = on;
  racers.forEach((r, i) => (r.root.visible = i === 0 || on));
  goTo(racers[0].sim.pos.z);
}

function readInput(): Input {
  const on = (...c: string[]): boolean => c.some((k) => keys.has(k));
  return {
    steer: (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0),
    tuck: on('KeyW', 'ArrowUp'),
    brake: on('KeyS', 'ArrowDown'),
    jump: on('Space'),
    trick: (on('KeyJ') ? KEY_J : 0) | (on('KeyK') ? KEY_K : 0) | (on('KeyL') ? KEY_L : 0),
    super: false,
  };
}

function tick(): void {
  racers.forEach((r, i) => {
    if (i > 0 && !crowd) return;
    const input = i === 0 && !auto ? readInput() : pilot(r.sim, r.offset);
    if (r.sim.finished) Object.assign(input, { tuck: false, brake: true });
    r.input = input;
    stepRider(r.sim, input, STEP);
  });
  crates.step(racers.filter((r) => r.root.visible).map((r) => r.sim), STEP, () => true);
  const next = TERRAIN.checkpoints[checkpoint + 1];
  if (next && racers[0].sim.pos.z > next.z) checkpoint++;
}

const hud = document.getElementById('hud')!;
const fill = document.getElementById('fill')!;
const up = new THREE.Vector3();
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const basis = new THREE.Matrix4();
const look = new THREE.Vector3();
const want = new THREE.Vector3();
const camDir = new THREE.Vector3(0, 0, 1);
const camPos = new THREE.Vector3();
let still: { x: number; y: number; z: number; tx: number; ty: number; tz: number } | null = null;

function draw(dt: number): void {
  for (const r of racers) {
    if (!r.root.visible) continue;
    const s = r.sim;
    const n = s.grounded ? normal(s.pos.x, s.pos.z) : { x: 0, y: 1, z: 0 };
    up.set(n.x, n.y, n.z);
    const f = forward(s);
    fwd.set(f.x, f.y, f.z).addScaledVector(up, -(f.x * n.x + f.y * n.y + f.z * n.z)).normalize();
    right.crossVectors(up, fwd).normalize();
    r.root.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, fwd));
    r.root.position.set(s.pos.x, s.pos.y, s.pos.z);
    r.poser.update(s, r.input, dt);
  }

  const s = racers[0].sim;
  const speed = Math.hypot(s.vel.x, s.vel.z);
  if (speed > 2) want.set(s.vel.x, 0, s.vel.z).normalize();
  else want.set(Math.sin(s.yaw), 0, Math.cos(s.yaw));
  if (!camReady) camDir.copy(want);
  camDir.lerp(want, 1 - Math.exp(-4 * dt)).normalize();
  look.set(s.pos.x, s.pos.y + 1.2, s.pos.z);
  want.copy(look).addScaledVector(camDir, -(7.5 + speed * 0.06));
  want.y += 2.8;
  clearView(want, look, 1.4);
  if (camReady) camPos.lerp(want, 1 - Math.exp(-12 * dt));
  else camPos.copy(want);
  camReady = true;
  clearView(camPos, look, 0.8);
  camera.position.copy(camPos);
  camera.lookAt(look.addScaledVector(camDir, 6));
  const fov = 62 + Math.min(20, speed * 0.4);
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
  camera.updateProjectionMatrix();
  if (still) {
    camera.position.set(still.x, still.y, still.z);
    camera.lookAt(still.tx, still.ty, still.tz);
  }

  world.update(camera, dt);
  const name = TERRAIN.course.sections[TERRAIN.sectionAt(s.pos.z)].name;
  const line = document.createElement('small');
  line.textContent = s.finished ? `finished in ${s.time.toFixed(1)} s, R to ride again` : `${Math.round(Math.hypot(speed, s.vel.y) * 3.6)} km/h, ${s.time.toFixed(1)} s`;
  hud.replaceChildren(name, line);
  fill.style.width = `${Math.min(100, (s.pos.z / TERRAIN.finishZ) * 100)}%`;
  setComic(lookMode === 'new');
  renderer.render(scene, camera);
  if (lookMode !== 'split') return;
  // The old look is already drawn. Draw the new one again over the right half.
  const half = Math.floor(window.innerWidth / 2);
  setComic(true);
  renderer.setScissorTest(true);
  renderer.setScissor(half, 0, window.innerWidth - half, window.innerHeight);
  renderer.render(scene, camera);
  renderer.setScissorTest(false);
}

let last = performance.now();
let acc = 0;
let frames = 0;
let paused = false;
function frame(now: number): void {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  acc = paused ? 0 : acc + dt;
  while (acc >= STEP) {
    tick();
    acc -= STEP;
  }
  draw(dt);
  frames++;
  requestAnimationFrame(frame);
}
goTo(0);
requestAnimationFrame(frame);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

// For the automated checks.
const kdCourse = {
  frames: () => frames,
  ready: world.ready,
  rider: () => racers[0].sim,
  goTo,
  auto: (on: boolean) => void (auto = on),
  crowd: setCrowd,
  comic: (m: LookMode) => void (lookMode = m),
  solo: (on: boolean) => void (racers[0].root.visible = on),
  pause: (on: boolean) => void (paused = on),
  /** Look from a fixed place: height above the snow, aimed at another spot on the course. */
  look: (z: number, x: number, h: number, toZ: number, toX: number, toH = 2) => {
    const a = TERRAIN.centerX(z) + x;
    const b = TERRAIN.centerX(toZ) + toX;
    still = { x: a, y: height(a, z) + h, z, tx: b, ty: height(b, toZ) + toH, tz: toZ };
  },
  follow: () => void (still = null),
  /** Three riders on the podium, seen by its camera. */
  podium: () => {
    const p = TERRAIN.podium!;
    setCrowd(true);
    goTo(p.z - 90);
    paused = true;
    for (const s of p.steps) Object.assign(racers[s.place - 1].sim, { pos: { x: s.x, y: s.y, z: s.z }, vel: { x: 0, y: 0, z: 0 }, yaw: s.yaw });
    still = { ...p.camera, tx: p.look.x, ty: p.look.y, tz: p.look.z };
  },
  sections: () => TERRAIN.course.sections.map((s, i, all) => ({ ...s, end: all[i + 1]?.z ?? TERRAIN.course.length })),
  /** Milliseconds the graphics card needs for one frame from here, averaged over many. */
  cost: (m: 'old' | 'new', count = 60) => {
    const gl = renderer.getContext();
    const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    setComic(m === 'new');
    renderer.render(scene, camera);
    wait();
    const from = performance.now();
    for (let i = 0; i < count; i++) renderer.render(scene, camera);
    wait();
    return (performance.now() - from) / count;
  },
  /** Triangles on the way to the card right now, by the piece that holds them. */
  heavy: () => {
    const out: Record<string, number> = {};
    scene.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const g = o.geometry as THREE.BufferGeometry;
      const n = ((g.index ?? g.attributes.position).count / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1);
      const key = `${o instanceof THREE.InstancedMesh ? 'many' : 'one'} ${(g.index ?? g.attributes.position).count / 3}`;
      out[key] = (out[key] ?? 0) + n;
    });
    return Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, 12);
  },
  stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, buildMs: Math.round(buildMs) }),
};
declare global {
  interface Window {
    kdCourse: typeof kdCourse;
  }
}
window.kdCourse = kdCourse;
