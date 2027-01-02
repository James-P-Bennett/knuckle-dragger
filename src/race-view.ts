// Race demo: pick a rider, race seven rivals down course one, and read the results.

import { clearView } from './world/chase';
import * as THREE from 'three';
import { CAST } from './art/cast';
import { pilot } from './course/pilot';
import { Figure } from './race/figure';
import { Act, Mode, Race } from './race/race';
import type { Dir } from './sim/fight';
import type { ItemKind } from './sim/items';
import type { Input } from './sim/rider';
import { COURSES, RAILS, TERRAIN, height, loadCourse } from './sim/terrain';
import { setRails } from './sim/rails';
import { KEY_J, KEY_K, KEY_L } from './sim/tricks';
import { buildWorld } from './world/world';

const STEP = 1 / 120;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 1600);
// race.html?course=big-mountain races on another course than the first.
const wanted = COURSES[new URLSearchParams(location.search).get('course') ?? ''];
if (wanted) {
  loadCourse(wanted);
  setRails(RAILS);
}
const world = buildWorld(scene, TERRAIN);

const el = (id: string): HTMLElement => document.getElementById(id)!;
function make(tag: string, text = '', cls = ''): HTMLElement {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = cls;
  return e;
}

// ---------- choices ----------
const LEVELS = [
  { name: 'Easy', skill: 0.15 },
  { name: 'Medium', skill: 0.45 },
  { name: 'Hard', skill: 0.75 },
  { name: 'Brutal', skill: 1 },
];
let who = 0;
let level = 1;
let mode: Mode = 'race';
let inMenu = true;
let race: Race;
let figures: Figure[] = [];
let seed = 1;
let watching = false; // the player rides itself, for the automated check
let camReady = false;
let noteTime = 0;
let bigTime = 0;

function build(): void {
  for (const f of figures) {
    f.dispose();
  }
  race = new Race({ entrants: CAST, player: who, mode, skill: LEVELS[level].skill, closeness: 0.6, seed: seed++ });
  figures = race.racers.map((r) => new Figure(scene, r));
  camReady = false;
}

function showMenu(): void {
  const row = (label: string, value: string, keys: string): HTMLElement => {
    const p = make('p', `${label}: `);
    p.append(make('b', value), ` ${keys}`);
    return p;
  };
  el('menu').replaceChildren(
    make('h1', 'Race day'),
    row('Rider', CAST[who].name, '(A and D)'),
    row('Rivals', LEVELS[level].name, '(W and S)'),
    row('Event', mode === 'race' ? 'Race, first one down wins' : 'Tricks, highest score wins', '(M)'),
    make('p', 'Press Enter to start'),
    make('p', 'A D steer and spin. W tuck and front flip. S brake and backflip. Space jump. J K L tricks. I super move. E uses an item. Steer into somebody to grab them, then W A S D to hit or block and Shift to let go. R back to the menu.', 'keys'),
  );
  el('menu').hidden = !inMenu;
  el('board').hidden = inMenu;
}

function openMenu(): void {
  inMenu = true;
  el('results').hidden = true;
  for (const id of ['big', 'note', 'place', 'info']) el(id).textContent = '';
  build();
  showMenu();
}

function start(): void {
  build();
  inMenu = false;
  for (const id of ['big', 'note']) el(id).textContent = '';
  el('results').hidden = true;
  showMenu();
}

const clock = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const ordinal = (n: number): string => ['', 'st', 'nd', 'rd'][n] ?? 'th';

function showResults(): void {
  const table = make('table');
  table.id = 'table';
  const head = make('tr');
  for (const h of ['', 'Rider', 'Time', 'Score', 'Crashes']) head.append(make('th', h));
  table.append(head);
  for (const r of race.results()) {
    const tr = make('tr', '', r.isPlayer ? 'me' : '');
    for (const c of [String(r.place), r.member.name, r.time === null ? 'Did not finish' : clock(r.time), r.score.toLocaleString('en-US'), String(r.crashes)]) tr.append(make('td', c));
    table.append(tr);
  }
  el('results').replaceChildren(make('h1', race.player!.place === 1 ? 'You win!' : `You came ${race.player!.place}${ordinal(race.player!.place)}`), table, make('p', 'Enter to race again, R for the menu'));
  el('results').hidden = false;
}

function note(text: string, seconds = 1.6): void {
  el('note').textContent = text;
  noteTime = seconds;
}
function big(text: string, seconds: number): void {
  el('big').textContent = text;
  bigTime = seconds;
}

// ---------- input ----------
const keys = new Set<string>();
const tapped = new Set<string>(); // pressed since the last step, so a very quick tap is not missed
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (!e.repeat) tapped.add(e.code);
  keys.add(e.code);
  if (e.repeat) return;
  if (inMenu) {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') who = (who + CAST.length - 1) % CAST.length;
    else if (e.code === 'KeyD' || e.code === 'ArrowRight') who = (who + 1) % CAST.length;
    else if (e.code === 'KeyW' || e.code === 'ArrowUp') level = Math.min(LEVELS.length - 1, level + 1);
    else if (e.code === 'KeyS' || e.code === 'ArrowDown') level = Math.max(0, level - 1);
    else if (e.code === 'KeyM') mode = mode === 'race' ? 'tricks' : 'race';
    else if (e.code === 'Enter') return start();
    else return;
    build();
    showMenu();
  } else if (e.code === 'KeyR') openMenu();
  else if (e.code === 'Enter') {
    if (!el('results').hidden) start();
    else if (race.player!.finishTime !== null) skip();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

/** Finish the event without waiting for the last riders. */
function skip(): void {
  race.settle();
  showResults();
}

function readInput(): Input {
  const on = (...c: string[]): boolean => c.some((k) => keys.has(k) || tapped.has(k));
  const input = {
    steer: (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0),
    tuck: on('KeyW', 'ArrowUp'),
    brake: on('KeyS', 'ArrowDown'),
    jump: on('Space'),
    trick: (on('KeyJ') ? KEY_J : 0) | (on('KeyK') ? KEY_K : 0) | (on('KeyL') ? KEY_L : 0),
    super: on('KeyI'),
  };
  return input;
}

const FISTS: Record<string, Dir> = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
/** Items and fists go by fresh presses, never by a key that is still down. */
function readAct(): Act {
  const hit = [...tapped].find((k) => k in FISTS);
  return { item: tapped.has('KeyE'), fist: { press: hit ? FISTS[hit] : null, bail: tapped.has('ShiftLeft') || tapped.has('ShiftRight') } };
}
const ITEM_NAMES: Record<ItemKind, string> = { wax: 'Rocket Wax', snowball: 'Snowball', airbag: 'Airbag', rope: 'Tow Rope' };

// ---------- one step ----------
function tick(): void {
  if (inMenu || race.phase === 'done') {
    tapped.clear();
    return;
  }
  const me = race.player!;
  race.step(watching ? pilot(me.sim) : readInput(), STEP, watching ? undefined : readAct());
  tapped.clear();
  for (const e of race.events) {
    if (e.type === 'count') big(String(e.left), 1);
    else if (e.type === 'go') big('GO!', 0.9);
    else if (e.type === 'checkpoint' && e.who === me.index) note(TERRAIN.checkpoints[e.index].name);
    else if (e.type === 'finish' && e.who === me.index) {
      big(mode === 'race' ? `${e.place}${ordinal(e.place)}!` : 'Finish!', 2.5);
      note('Enter to skip to the results', 60);
    } else if (e.type === 'bump' && (e.a === me.index || e.b === me.index) && e.force > 2) {
      note(`Bumped ${race.racers[e.a === me.index ? e.b : e.a].member.name.split(' ')[0]}!`, 1);
    } else if (e.type === 'crate' && e.who === me.index) note(`${ITEM_NAMES[e.item]}! Press E`, 2);
    else if (e.type === 'item' && e.kind === 'splat' && e.target === me.index) note('Snowball in the face!');
    else if (e.type === 'fight' && e.a === me.index) note(`Fight: ${e.events[e.events.length - 1]}`, 1);
    else if (e.type === 'done') showResults();
  }
  for (const e of me.sim.events) {
    if (e === 'trick' && me.sim.score.last) note(`${me.sim.score.last.name}  ${me.sim.score.last.points}`, 1.8);
    else if (e === 'crash') note('Wipeout!');
  }
}

// ---------- drawing ----------
const look = new THREE.Vector3();
const want = new THREE.Vector3();
const camDir = new THREE.Vector3(0, 0, 1);
const camPos = new THREE.Vector3();
let boardWait = 0;

function drawHud(dt: number): void {
  if (noteTime > 0 && (noteTime -= dt) <= 0) el('note').textContent = '';
  if (bigTime > 0 && (bigTime -= dt) <= 0) el('big').textContent = '';
  if (inMenu) return;
  const me = race.player!;
  const s = me.sim;
  boardWait -= dt;
  if (boardWait > 0) return;
  boardWait = 0.1;
  el('place').replaceChildren(String(me.place), make('small', `${ordinal(me.place)} of ${race.racers.length}`));
  const speed = Math.round(Math.hypot(s.vel.x, s.vel.y, s.vel.z) * 3.6);
  el('info').replaceChildren(make('div', `${speed} km/h`), make('div', clock(me.finishTime ?? race.time)), make('div', `${s.score.total.toLocaleString('en-US')} points${s.score.mult > 0 ? ` and ${s.score.pot} x ${s.score.mult}` : ''}`));
  el('board').replaceChildren(
    ...race.standings.map((r) => {
      const row = make('div', '', r === me ? 'me' : '');
      let gap = r.place === 1 ? 'Leader' : `+${r.gap.toFixed(1)}`;
      if (mode === 'tricks') gap = r.sim.score.total.toLocaleString('en-US');
      else if (r.finishTime !== null && r.place === 1) gap = clock(r.finishTime);
      row.append(make('span', `${r.place} ${r.member.name.split(' ')[0]}`), make('span', gap));
      return row;
    }),
  );
}

function draw(dt: number): void {
  const s = race.player!.sim;
  const speed = Math.hypot(s.vel.x, s.vel.z);
  if (speed > 2) want.set(s.vel.x, 0, s.vel.z).normalize();
  else want.set(Math.sin(s.yaw), 0, Math.cos(s.yaw));
  if (!camReady) camDir.copy(want);
  camDir.lerp(want, 1 - Math.exp(-4 * dt)).normalize();
  look.set(s.pos.x, s.pos.y + 1.2, s.pos.z);
  if (inMenu) {
    // Look at the riders lined up in the gate.
    camera.position.set(s.pos.x + 1.5, height(s.pos.x, 11.5) + 1.6, 11.5);
    camera.lookAt(s.pos.x + 1.2, s.pos.y + 1, s.pos.z);
  } else {
    want.copy(look).addScaledVector(camDir, -(7.5 + speed * 0.06));
    want.y += 2.8;
    clearView(want, look, 1.4);
    if (camReady) camPos.lerp(want, 1 - Math.exp(-12 * dt));
    else camPos.copy(want);
    camReady = true;
    clearView(camPos, look, 0.8);
    camera.position.copy(camPos);
    camera.lookAt(look.addScaledVector(camDir, 6));
  }
  if (closeUp) {
    camera.position.set(s.pos.x + closeUp[0], s.pos.y + closeUp[1], s.pos.z + closeUp[2]);
    camera.lookAt(s.pos.x, s.pos.y + 0.5, s.pos.z);
  }
  const fov = inMenu ? 50 : 62 + Math.min(20, speed * 0.4);
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
  camera.updateProjectionMatrix();
  for (const f of figures) f.update(camera, dt, race.phase === 'countdown');
  world.crates(race.crates?.open ?? null);
  world.update(camera, dt);
  drawHud(dt);
  renderer.render(scene, camera);
}

/** For checks: look at the player from this far off, in meters. */
let closeUp: [number, number, number] | null = null;

let last = performance.now();
let acc = 0;
let frames = 0;
function frame(now: number): void {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  acc += dt;
  while (acc >= STEP) {
    tick();
    acc -= STEP;
  }
  draw(dt);
  frames++;
  requestAnimationFrame(frame);
}
openMenu();
requestAnimationFrame(frame);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

// For the automated checks.
const kdRace = {
  frames: () => frames,
  race: () => race,
  watch: (on: boolean) => void (watching = on),
  closeUp: (at: [number, number, number] | null) => void (closeUp = at),
  /** Run the event forward without drawing it. */
  skipTo: (time: number) => {
    while (race.phase !== 'done' && race.time < time) tick();
    camReady = false;
  },
};
declare global {
  interface Window {
    kdRace: typeof kdRace;
  }
}
window.kdRace = kdRace;
