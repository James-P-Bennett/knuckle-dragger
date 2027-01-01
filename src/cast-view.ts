// The cast viewer: meet each rider, flip through every pose, move and face.
// Hazmad's page for judging the riders without the rest of the game.

import * as THREE from 'three';
import { CAST } from './art/cast';
import { Character, Expression, MAX_DAMAGE, MoveName, PoseName, RideState, buildCharacter } from './art/character';
import { EXPRESSIONS } from './art/face';
import { MOVES, POSES } from './art/poses';
import { toon } from './art/toon';

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd0ff);
const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 200);
scene.add(new THREE.HemisphereLight(0xffffff, 0xa8b8e0, 1.15));
const sun = new THREE.DirectionalLight(0xfff2d8, 1.7);
sun.position.set(-0.7, 1, 0.9);
scene.add(sun);
const snow = toon(0xffffff).clone();
snow.emissive.set(0x8fa6c8);
const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), snow);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const SPACING = 1.55;
const spot = (i: number) => (i - (CAST.length - 1) / 2) * SPACING;
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x8ba5cf, transparent: true, opacity: 0.55, depthWrite: false });
const shadows: THREE.Mesh[] = [];
const quality = new URLSearchParams(location.search).get('quality') === 'race' ? 'race' : 'close';
const riders: Character[] = CAST.map((c, i) => {
  const ch = buildCharacter(c.look, c.ride, quality);
  ch.root.position.x = spot(i);
  scene.add(ch.root);
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.52 * c.look.height, 24), shadowMat);
  sh.rotation.x = -Math.PI / 2;
  sh.position.set(spot(i), 0.004, 0);
  sh.scale.y = 1.3;
  scene.add(sh);
  shadows.push(sh);
  return ch;
});

const POSE_LIST: PoseName[] = ['gate', ...(Object.keys(POSES) as PoseName[]).filter((p) => p !== 'gate')];
const FACES: (Expression | null)[] = [null, ...(Object.keys(EXPRESSIONS) as Expression[])];

let selected = 0;
let damage = 0;
let view: 'lineup' | 'full' | 'face' = 'lineup';
let rage = false;
let pose = 0;
let move = -1;
let face = 0;
let everyone = true;
let paused = false;
let spin: number | null = null; // fixed heading for screenshots
const state: RideState = {};

const card = document.getElementById('card')!;
const now = document.getElementById('now')!;
function el(tag: string, text: string, cls?: string): HTMLElement {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function showCard(): void {
  const c = CAST[selected];
  card.replaceChildren(
    el('h1', c.name),
    el('h2', `${c.nick} \u00b7 ${c.ride === 'board' ? 'Snowboard' : 'Skis'} \u00b7 Age ${c.age}`),
    el('p', `\u201c${c.line}\u201d`, 'line'),
    el('p', c.bio),
    el('p', `Perk: ${c.perk}`),
    el('p', `Flaw: ${c.flaw}`),
  );
  for (const [label, n] of [['Speed', c.speed], ['Tricks', c.tricks], ['Fight', c.fight]] as const) {
    const row = el('div', '', 'stat');
    row.append(el('span', label));
    for (let i = 1; i <= 5; i++) row.append(el('div', '', i <= n ? 'pip on' : 'pip'));
    card.append(row);
  }
}
function showNow(): void {
  now.replaceChildren(el('b', `Pose: ${POSE_LIST[pose]}`), el('b', `Move: ${move < 0 ? 'none' : MOVES[move]}`), el('b', `Face: ${FACES[face] ?? 'automatic'}`), el('b', everyone ? 'Everyone' : 'Only this rider'));
}
const targets = () => (everyone ? riders : [riders[selected]]);

function select(i: number): void {
  riders[selected].setRage(false);
  rage = false;
  selected = (i + CAST.length) % CAST.length;
  showCard();
}
function setDamage(n: number): void {
  damage = ((n % (MAX_DAMAGE + 1)) + MAX_DAMAGE + 1) % (MAX_DAMAGE + 1);
  for (const r of riders) r.setDamage(damage);
}
function setPose(name: PoseName, instant = false): void {
  pose = POSE_LIST.indexOf(name);
  move = -1;
  for (const r of targets()) {
    r.stop();
    r.hold(name === 'ride' ? null : name, instant);
    if (name === 'gate') r.play('idle');
  }
  showNow();
}
function setMove(name: MoveName): void {
  move = MOVES.indexOf(name);
  for (const r of targets()) {
    if (name === 'getUp') r.hold(null);
    r.play(name);
  }
  showNow();
}
function setFace(e: Expression | null): void {
  face = FACES.indexOf(e);
  for (const r of targets()) r.express(e);
  showNow();
}

window.addEventListener('keydown', (e) => {
  const back = e.shiftKey ? -1 : 1;
  const wrap = (i: number, n: number) => ((i % n) + n) % n;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') select(selected - 1);
  else if (e.code === 'KeyD' || e.code === 'ArrowRight') select(selected + 1);
  else if (e.code === 'KeyF') setDamage(damage + 1);
  else if (e.code === 'KeyZ') view = view === 'lineup' ? 'full' : view === 'full' ? 'face' : 'lineup';
  else if (e.code === 'KeyQ') setPose(POSE_LIST[wrap(pose + back, POSE_LIST.length)]);
  else if (e.code === 'KeyE') setMove(MOVES[wrap(move + back, MOVES.length)]);
  else if (e.code === 'KeyR') setFace(FACES[wrap(face + back, FACES.length)]);
  else if (e.code === 'KeyT') {
    everyone = !everyone;
    showNow();
  } else if (e.code === 'KeyG') {
    rage = !rage;
    riders[selected].setRage(rage);
  }
});
window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

const camPos = new THREE.Vector3(0, 1.5, 14.5);
const camLook = new THREE.Vector3(0, 0.95, 0);
const wantPos = new THREE.Vector3();
const wantLook = new THREE.Vector3();
let frames = 0;
let last = performance.now();
let cpu = 0;

function place(dt: number, t: number): void {
  const rate = (r: number) => 1 - Math.exp(-r * dt);
  riders.forEach((r, i) => {
    const on = i === selected;
    const boarder = CAST[i].ride === 'board';
    const rest = boarder ? 0.5 : 0.2;
    const yaw = spin ?? (on && view !== 'face' ? rest + Math.sin(t * 0.9) * 0.8 : view === 'face' ? 0.1 : rest);
    r.root.rotation.y += (yaw - r.root.rotation.y) * rate(8);
    r.root.position.z += ((on && view === 'lineup' ? 1.2 : 0) - r.root.position.z) * rate(8);
    r.root.visible = view === 'lineup' || on;
    shadows[i].visible = r.root.visible;
    shadows[i].position.z = r.root.position.z;
    r.update(dt, state);
  });
  const sx = spot(selected);
  const h = CAST[selected].look.height;
  if (view === 'face') {
    const head = riders[selected].head.getWorldPosition(new THREE.Vector3());
    wantPos.set(sx + 0.1, head.y + 0.05, 2.1);
    wantLook.copy(head);
  } else if (view === 'full') {
    wantPos.set(sx, 1.0 * h + 0.25, 4.6);
    wantLook.set(sx, 0.92 * h, 0);
  } else {
    wantPos.set(sx * 0.2, 1.7, 14.6);
    wantLook.set(sx * 0.2, 0.85, 0);
  }
  camPos.lerp(wantPos, rate(6));
  camLook.lerp(wantLook, rate(6));
  camera.position.copy(camPos);
  camera.lookAt(camLook);
}

function frame(t: number): void {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (!paused) {
    const a = performance.now();
    place(dt, t / 1000);
    cpu += (performance.now() - a - cpu) * 0.05;
    renderer.render(scene, camera);
  }
  frames++;
  requestAnimationFrame(frame);
}

select(0);
setDamage(0);
setPose('gate', true);
requestAnimationFrame(frame);

// For the automated checks: drive everything without a keyboard, one exact step at a time.
const api = {
  count: CAST.length,
  poses: POSE_LIST,
  moves: MOVES,
  expressions: Object.keys(EXPRESSIONS) as Expression[],
  riders,
  state,
  select,
  damage: setDamage,
  pose: setPose,
  move: setMove,
  express: setFace,
  rage: (on: boolean) => riders[selected].setRage(on),
  talk: (x: number) => riders.forEach((r) => r.talk(x)),
  view(v: typeof view) { view = v; },
  turn(y: number | null) { spin = y; },
  hud(on: boolean) { for (const id of ['title', 'card', 'help', 'now']) document.getElementById(id)!.style.display = on ? '' : 'none'; },
  frames: () => frames,
  pause(p: boolean) { paused = p; },
  // Runs this many seconds in small steps, then draws one frame.
  step(seconds: number) {
    for (let t = 0; t < seconds; t += 1 / 60) place(1 / 60, 0);
    camPos.copy(wantPos);
    camLook.copy(wantLook);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    renderer.render(scene, camera);
  },
  camera(p: [number, number, number], l: [number, number, number]) {
    camera.position.set(...p);
    camera.lookAt(...l);
    renderer.render(scene, camera);
  },
  stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, cpu, each: riders.map((r) => r.triangles) }),
};
declare global {
  interface Window { kdCast: typeof api }
}
window.kdCast = api;
