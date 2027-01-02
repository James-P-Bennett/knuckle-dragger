// The stage page: plays a staged scene, replays it, steps through it and prints the camera numbers.
// stage.html?scene=cold-open. Add &clean for the picture alone.

import * as THREE from 'three';
import { PlayerSound } from './game-audio';
import { NO_INPUT } from './sim/rider';
import { setRails } from './sim/rails';
import { COURSES, RAILS, TERRAIN, loadCourse } from './sim/terrain';
import { printShot, shotAt } from './stage/camera';
import { Overlay } from './stage/overlay';
import { Lines } from './stage/lines';
import { SCENES } from './stage/scenes';
import { FRAME, Show } from './stage/show';
import { CAST } from './art/cast';
import { buildWorld } from './world/world';

const query = new URLSearchParams(location.search);
const def = SCENES[query.get('scene') ?? ''] ?? Object.values(SCENES)[0];
loadCourse(COURSES[def.course]);
setRails(RAILS);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.08, 1600);
const world = buildWorld(scene, TERRAIN);
const sound = new PlayerSound();
sound.start();
const lines = new Lines(sound.audio.mixer);
const show = new Show(scene, sound, lines);
const overlay = new Overlay(def, document.body);

const el = (id: string): HTMLElement => document.getElementById(id)!;
el('panel').hidden = query.has('clean');
let paused = query.has('paused');
let acc = 0;
let ready = false;

function replay(): void {
  show.start(def, true);
  show.frame(camera);
  acc = 0;
}
function print(): void {
  console.log(show.shots.map(printShot).join('\n'));
}

/** Moves the camera of the shot on screen. */
function nudge(code: string, small: boolean): boolean {
  const s = show.shot;
  const step = small ? 0.05 : 0.25;
  const by: Record<string, [string, number]> = { KeyJ: ['x', 1], KeyL: ['x', -1], KeyI: ['ahead', 1], KeyK: ['ahead', -1], KeyU: ['up', -1], KeyO: ['up', 1] };
  if (code === 'KeyN' || code === 'KeyM') s.lens = Math.min(100, Math.max(8, s.lens + (code === 'KeyN' ? -1 : 1) * (small ? 1 : 4)));
  else if (by[code]) {
    const [name, way] = by[code];
    const from = s.from as unknown as Record<string, number>;
    from[name === 'ahead' && 'z' in s.from ? 'z' : name] += way * step;
  } else return false;
  show.frame(camera);
  return true;
}

window.addEventListener('keydown', (e) => {
  if (!ready) return;
  if (nudge(e.code, e.shiftKey)) return;
  if (e.code === 'Space') {
    e.preventDefault();
    if (show.play.done) replay();
    else paused = !paused;
    sound.hush(paused);
  } else if (e.code === 'KeyR') replay();
  else if (e.code === 'Period' || e.code === 'Comma') {
    paused = true;
    sound.hush(true);
    if (e.code === 'Period') show.step(camera);
    else show.seek(Math.max(0, show.time - FRAME), camera);
  } else if (e.code === 'KeyP') print();
  else if (e.code === 'KeyH') el('panel').hidden = !el('panel').hidden;
  else if (/^Digit[1-9]$/.test(e.code)) {
    const s = show.shots[Number(e.code[5]) - 1];
    if (s) show.seek(s.at, camera);
  }
});

let last = performance.now();
let frames = 0;
function loop(now: number): void {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  if (ready) {
    if (!paused) acc += dt;
    while (acc >= FRAME) {
      acc -= FRAME;
      show.step(camera);
    }
    world.update(camera, paused ? 0 : dt);
    const first = show.play.actors[0];
    sound.frame(first.sim, NO_INPUT, CAST.find((c) => c.id === first.def.who)!.ride, camera, world.fog(), dt);
    if (!el('panel').hidden) {
      el('clock').textContent = `${def.name} ${show.time.toFixed(2)} of ${def.length} s${paused ? ', paused' : ''}`;
      el('numbers').textContent = printShot(shotAt(show.shots, show.time));
    }
    overlay.draw(show.time);
    renderer.render(scene, camera);
  }
  frames++;
  requestAnimationFrame(loop);
}

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

async function open(): Promise<void> {
  await lines.load((def.cues ?? []).flatMap((c) => (c.line ? [c.line] : [])));
  await Promise.all([world.ready, document.fonts.ready]);
  show.start(def);
  show.frame(camera);
  ready = true;
}
open().catch((e) => console.error(e));
requestAnimationFrame(loop);

declare global {
  interface Window {
    stage: { show: Show; ready: () => boolean; frames: () => number; seek: (t: number) => void; pause: (on: boolean) => void; state: () => unknown };
  }
}
window.stage = {
  show,
  ready: () => ready,
  frames: () => frames,
  seek: (t) => show.seek(t, camera),
  pause: (on) => {
    paused = on;
    sound.hush(on);
  },
  state: () => ({
    t: show.time,
    riders: show.play.actors.map((a) => ({ who: a.def.who, z: a.sim.pos.z, x: a.sim.pos.x - TERRAIN.centerX(a.sim.pos.z), y: a.sim.pos.y, up: a.sim.pos.y - TERRAIN.height(a.sim.pos.x, a.sim.pos.z, a.sim.pos.y), air: a.sim.airTime, crashed: a.sim.crashed })),
    fight: show.play.duels.map((d) => ({ phase: d.f.phase, hits: d.f.hits })),
  }),
};
