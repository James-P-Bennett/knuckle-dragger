// The interface demo: a real race with the rider select, the run screen, the callouts, the help and the pause sheet.
// The number keys fire each callout by hand. The Rocket Wax handed out at the first checkpoint is
// only a stand in, until the game has items.

import * as THREE from 'three';
import { CAST } from './art/cast';
import { pilot } from './course/pilot';
import { TrickHud } from './hud';
import { Figure } from './race/figure';
import { LEVELS, RaceHud } from './race-hud';
import { type Mode, Race } from './race/race';
import { type Input, NO_INPUT } from './sim/rider';
import { setRails } from './sim/rails';
import { COURSES, RAILS, TERRAIN, height, loadCourse } from './sim/terrain';
import { KEY_J, KEY_K, KEY_L } from './sim/tricks';
import type { Callout } from './ui/callouts';
import { ordinal, runScreen } from './ui/run-screen';
import { type ItemEvent, ITEM_NAMES, itemCall } from './ui/items';
import { hideLoading, showLoading } from './ui/loading';
import { throughWindow } from './ui/select';
import { buildWorld } from './world/world';

const STEP = 1 / 120;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 1600);
// ui.html?course=first-chair rides the other course.
loadCourse(COURSES[new URLSearchParams(location.search).get('course') ?? 'big-mountain'] ?? COURSES['big-mountain']);
setRails(RAILS);
await showLoading(TERRAIN.course.name);
let world = buildWorld(scene, TERRAIN);

const ui = runScreen();
const raceHud = new RaceHud();
const trickHud = new TrickHud();

const SAMPLES: Callout[] = [
  { word: 'Perfect', rank: 1, low: true, seconds: 0.9 },
  { word: 'Sketchy', rank: 1, low: true, bad: true, seconds: 0.9 },
  { lead: 'Paid', word: '86,800', rank: 2, seconds: 1.4 },
  { lead: 'Meter full', word: 'Full send', rank: 3, seconds: 1.4 },
  { lead: 'There goes 86,800', word: 'Wipeout', rank: 3, bad: true, seconds: 1.4 },
  { word: '1st!', rank: 4, seconds: 1.6 },
];

// The 7 key gives each item in turn, and 8 fires each item callout in turn.
const ITEM_EVENTS: ItemEvent[] = ['wax', 'snowballHit', 'snowballTaken', 'airbagSaved', 'ropeHit', 'ropeTaken'];
let gift = 0;
let hit = 0;

let who = 0;
let level = 1;
let mode: Mode = 'race';
let seed = 7;
let waiting = true;
let watching = false; // the player rides itself, for the automated check
let camReady = false;
let race: Race;
let figures: Figure[] = [];

function build(): void {
  for (const f of figures) f.dispose();
  race = new Race({ entrants: CAST, player: who, mode, skill: LEVELS[level].skill, closeness: 0.7, seed });
  figures = race.racers.map((r) => new Figure(scene, r));
  camReady = false;
  raceHud.hide();
  trickHud.reset();
  trickHud.item = '';
  ui.wear(CAST[who]);
}

let building = false; // keys wait while a course is going up
async function nextCourse(): Promise<void> {
  const all = Object.values(COURSES);
  const next = all[(all.indexOf(TERRAIN.course) + 1) % all.length];
  building = true;
  await showLoading(next.name, true);
  loadCourse(next);
  setRails(RAILS);
  world.dispose();
  world = buildWorld(scene, TERRAIN);
  openGate();
  building = false;
  void hideLoading();
}

function openGate(): void {
  waiting = true;
  build();
  raceHud.showGate(CAST[who], level, mode);
}

function start(): void {
  waiting = false;
  seed++;
  raceHud.start();
}

// ---------- input ----------
const keys = new Set<string>();
const tapped = new Set<string>();
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  if (building) return;
  if (waiting) {
    const by = e.code === 'KeyD' || e.code === 'ArrowRight' ? 1 : e.code === 'KeyA' || e.code === 'ArrowLeft' ? -1 : 0;
    if (e.code === 'Enter') return start();
    const harder = e.code === 'KeyW' || e.code === 'ArrowUp' ? 1 : e.code === 'KeyS' || e.code === 'ArrowDown' ? -1 : 0;
    if (by) who = (who + by + CAST.length) % CAST.length;
    else if (CAST[Number(/^Digit(\d)$/.exec(e.code)?.[1] ?? 0) - 1]) who = Number(e.code.slice(5)) - 1;
    else if (e.code === 'KeyE') mode = mode === 'race' ? 'tricks' : 'race';
    else if (harder) level = Math.max(0, Math.min(LEVELS.length - 1, level + harder));
    else if (e.code === 'KeyQ') return void nextCourse();
    else return;
    return openGate();
  }
  if (e.code === 'Escape') return void ui.pause.toggle();
  if (ui.pause.key(e.code) || ui.pause.open) return;
  keys.add(e.code);
  tapped.add(e.code);
  const sample = SAMPLES[Number(/^Digit(\d)$/.exec(e.code)?.[1] ?? 0) - 1];
  if (sample) ui.callouts.push(sample);
  if (e.code === 'Digit7') trickHud.item = ITEM_NAMES[gift++ % ITEM_NAMES.length];
  if (e.code === 'Digit8') {
    const other = race.racers.filter((r) => !r.isPlayer)[hit % 7].member;
    const event = ITEM_EVENTS[hit++ % ITEM_EVENTS.length];
    ui.callouts.push(itemCall(event, other));
    if (event.endsWith('Hit')) ui.wince(other.id);
    if (event.endsWith('Taken')) ui.wince(CAST[who].id);
  }
  if (e.code === 'KeyT') openGate();
  if (e.code === 'KeyE' && ui.itemReady) {
    if (trickHud.item === 'Rocket Wax') {
      race.boost(race.player!.index, 9);
      ui.callouts.push(itemCall('wax'));
    }
    trickHud.item = '';
  }
  if (e.code === 'KeyR' && race.phase === 'running') {
    race.putBack(race.player!.index);
    camReady = false;
  }
  if (e.code === 'Enter' && race.player!.finishTime !== null) openGate();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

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
  tapped.clear();
  return input;
}

function tick(): void {
  if (waiting || ui.pause.open || race.phase === 'done') return;
  const me = race.player!;
  race.step(me.finishTime !== null ? NO_INPUT : watching ? pilot(me.sim) : readInput(), STEP);
  for (const e of race.events) {
    if (e.type === 'count') raceHud.shout(String(e.left), 0.95);
    else if (e.type === 'go') raceHud.shout('Go!', 0.8);
    else if (e.type === 'finish' && e.who === me.index) raceHud.shout(mode === 'race' ? `${ordinal(e.place)}!` : 'Done!', 3);
    else if (e.type === 'checkpoint' && e.who === me.index) {
      ui.callouts.push({ word: TERRAIN.checkpoints[e.index].name, rank: 1, seconds: 1.3 });
      if (e.index === 0) trickHud.item = 'Rocket Wax';
    } else if (e.type === 'bump' && (e.a === me.index || e.b === me.index) && e.force > 2) {
      ui.callouts.push({ word: `Bumped ${race.racers[e.a === me.index ? e.b : e.a].member.name.split(' ')[0]}`, rank: 1, seconds: 0.9 });
    }
  }
  // Before the gate opens the rider's old events would repeat on every step.
  if (race.phase !== 'countdown') trickHud.events(me.sim);
}

// ---------- drawing ----------
const look = new THREE.Vector3();
const want = new THREE.Vector3();
const camDir = new THREE.Vector3(0, 0, 1);
const camPos = new THREE.Vector3();

function draw(dt: number): number {
  const s = race.player!.sim;
  const held = ui.pause.open;
  const speed = Math.hypot(s.vel.x, s.vel.z);
  if (speed > 2) want.set(s.vel.x, 0, s.vel.z).normalize();
  else want.set(Math.sin(s.yaw), 0, Math.cos(s.yaw));
  if (!camReady) camDir.copy(want);
  camDir.lerp(want, 1 - Math.exp(-4 * dt)).normalize();
  look.set(s.pos.x, s.pos.y + 1.2, s.pos.z);
  if (!waiting && !held) {
    want.copy(look).addScaledVector(camDir, -(7.5 + speed * 0.06));
    want.y = Math.max(want.y + 2.6, height(want.x, want.z) + 1.2);
    if (camReady) camPos.lerp(want, 1 - Math.exp(-9 * dt));
    else camPos.copy(want);
    camReady = true;
    camera.position.copy(camPos);
    camera.lookAt(look.addScaledVector(camDir, 6));
  }
  throughWindow(camera, waiting ? s.pos : null);
  const fov = waiting ? 50 : 62 + Math.min(24, speed * 0.42);
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
  camera.updateProjectionMatrix();
  if (!held) for (const f of figures) f.update(camera, dt, race.phase === 'countdown');
  world.update(camera, held ? 0 : dt);
  const t = performance.now();
  if (!waiting && !held) {
    trickHud.draw(s, dt);
    raceHud.draw(race, dt);
  }
  const cost = performance.now() - t;
  renderer.render(scene, camera);
  return cost;
}

let last = performance.now();
let acc = 0;
let frames = 0;
let cost = 0;
function frame(now: number): void {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  acc += dt;
  while (acc >= STEP) {
    tick();
    acc -= STEP;
  }
  cost += (draw(dt) - cost) * 0.02;
  frames++;
  requestAnimationFrame(frame);
}
openGate();
requestAnimationFrame(frame);
void hideLoading();

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

// For the automated checks.
const kdUi = {
  frames: () => frames,
  race: () => race,
  ui,
  hud: trickHud,
  watch: (on: boolean) => void (watching = on),
  /** Average milliseconds of script per frame spent on the interface. */
  cost: () => cost,
  skip: (seconds: number) => {
    for (let t = 0; t < seconds; t += STEP) tick();
    camReady = false;
  },
};
declare global {
  interface Window {
    kdUi: typeof kdUi;
  }
}
window.kdUi = kdUi;
