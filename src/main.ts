// The ride: one rider on the mountain with the full trick set, the camera and the main loop.

import * as THREE from 'three';
import { CAST } from './art/cast';
import { TrickHud } from './hud';
import { getRails } from './sim/rails';
import { crashScore } from './sim/combo';
import { KEY_J, KEY_K, KEY_L } from './sim/tricks';
import { Input, NO_INPUT, Rider, TUNE, createRider, forward, stepRider } from './sim/rider';
import { FightView } from './fight-view';
import { RiderView } from './rider-view';
import { Dir, Fight, FightInput, locked, newFight, stepPair } from './sim/fight';
import { Sparring } from './sim/sparring';
import { PlayerSound } from './game-audio';
import { TERRAIN, height } from './sim/terrain';
import { buildWorld } from './world/world';

const STEP = 1 / 120;

// ---------- renderer and scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 1600);

const world = buildWorld(scene, TERRAIN);
const sound = new PlayerSound();
sound.start();

// ---------- the rider ----------
let castIndex = 0;
const view = new RiderView(scene, CAST[castIndex]);
function setCharacter(i: number): void {
  castIndex = i;
  view.setCharacter(CAST[i]);
}

// Snow spray.
const SPRAY = 240;
/** A round dot, drawn here so there is no image file to load. */
function flake(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.arc(16, 16, 15, 0, Math.PI * 2);
  g.fill();
  return new THREE.CanvasTexture(c);
}
const sprayPos = new Float32Array(SPRAY * 3);
const sprayVel = new Float32Array(SPRAY * 3);
const sprayLife = new Float32Array(SPRAY);
const sprayGeo = new THREE.BufferGeometry();
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
const spray = new THREE.Points(sprayGeo, new THREE.PointsMaterial({ map: flake(), color: 0xc9defa, size: 0.24, transparent: true, alphaTest: 0.5 }));
spray.frustumCulled = false;
scene.add(spray);
let sprayNext = 0;

function emitSpray(r: Rider, amount: number, side: number, power = 1): void {
  for (let i = 0; i < amount; i++) {
    const k = sprayNext++ % SPRAY;
    const way = side || (Math.random() < 0.5 ? -1 : 1);
    sprayPos[k * 3] = r.pos.x + (Math.random() - 0.5) * 0.5;
    sprayPos[k * 3 + 1] = r.pos.y + 0.1;
    sprayPos[k * 3 + 2] = r.pos.z + (Math.random() - 0.5) * 0.5;
    sprayVel[k * 3] = r.vel.x * (side ? 0.25 : 0.6) + way * (2 + Math.random() * 4) * power;
    sprayVel[k * 3 + 1] = (side ? 1.5 + Math.random() * 3.5 : 0.5 + Math.random() * 2) * power;
    sprayVel[k * 3 + 2] = r.vel.z * (side ? 0.25 : 0.6) + (Math.random() - 0.5) * 3;
    sprayLife[k] = (0.5 + Math.random() * 0.4) * power;
  }
}

function updateSpray(dt: number): void {
  for (let k = 0; k < SPRAY; k++) {
    if (sprayLife[k] <= 0) {
      sprayPos[k * 3 + 1] = -9999;
      continue;
    }
    sprayLife[k] -= dt;
    // Snow that drifts into the lens would fill the screen, so drop it.
    const near = Math.hypot(sprayPos[k * 3] - camPos.x, sprayPos[k * 3 + 1] - camPos.y, sprayPos[k * 3 + 2] - camPos.z);
    if (near < 4) sprayLife[k] = 0;
    sprayVel[k * 3 + 1] -= 12 * dt;
    sprayPos[k * 3] += sprayVel[k * 3] * dt;
    sprayPos[k * 3 + 1] += sprayVel[k * 3 + 1] * dt;
    sprayPos[k * 3 + 2] += sprayVel[k * 3 + 2] * dt;
  }
  sprayGeo.attributes.position.needsUpdate = true;
}

// ---------- input ----------
const keys = new Set<string>();
// Keys that went down since the last step. A tap shorter than one frame still counts.
const tapped = new Set<string>();
const down = (code: string): boolean => keys.has(code) || tapped.has(code);
window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (!e.repeat) tapped.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyF') toggleRival();
  if (e.code === 'KeyR') restart();
  if (e.code === 'KeyT') reset();
  if (e.code === 'KeyM') say(sound.toggleMute() ? 'Sound off' : 'Sound on');
  const pick = /^Digit([1-8])$/.exec(e.code);
  if (pick) {
    setCharacter(Number(pick[1]) - 1);
    say(CAST[castIndex].name);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  tapped.clear();
});

function readInput(): Input {
  const left = down('KeyA') || down('ArrowLeft');
  const right = down('KeyD') || down('ArrowRight');
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    tuck: down('KeyW') || down('ArrowUp'),
    brake: down('KeyS') || down('ArrowDown'),
    jump: down('Space'),
    trick: (down('KeyJ') ? KEY_J : 0) | (down('KeyK') ? KEY_K : 0) | (down('KeyL') ? KEY_L : 0),
    super: down('KeyI'),
  };
}

/** A direction pressed on this very step. Holding a key does nothing in a fight. */
function freshDir(): Dir | null {
  if (tapped.has('KeyW') || tapped.has('ArrowUp')) return 'up';
  if (tapped.has('KeyS') || tapped.has('ArrowDown')) return 'down';
  if (tapped.has('KeyA') || tapped.has('ArrowLeft')) return 'left';
  if (tapped.has('KeyD') || tapped.has('ArrowRight')) return 'right';
  return null;
}

// ---------- game state ----------
let rider = createRider();

// One opponent to try the fight against. F brings them in and sends them away.
interface Rival { sim: Rider; view: RiderView; brain: Sparring; input: Input; ride: 'board' | 'skis' }
let rival: Rival | null = null;
let fight = newFight();
let downed = false;
const fightView = new FightView(sound.audio);

/** Put the rival next to the player, moving the same way. */
function placeRival(): void {
  if (!rival) return;
  const sim = createRider();
  const z = Math.max(6, rider.pos.z - 1);
  const x = rider.pos.x + (rider.pos.x > TERRAIN.centerX(z) ? -5 : 5);
  sim.pos = { x, y: height(x, z), z };
  sim.vel = { x: rider.vel.x, y: 0, z: rider.vel.z };
  sim.yaw = Math.atan2(rider.vel.x, rider.vel.z || 1);
  rival.sim = sim;
  rival.brain = new Sparring();
  fight = newFight();
  fight.rest = 1;
}

function toggleRival(): void {
  if (rival) {
    rival.view.dispose();
    rival = null;
    fight = newFight();
    view.turn = 0;
    view.ch.aim(null);
    view.ch.hold(null);
    return say('Rival gone');
  }
  const c = CAST[castIndex === 7 ? 0 : 7];
  rival = { sim: createRider(), view: new RiderView(scene, c), brain: new Sparring(), input: NO_INPUT, ride: c.ride };
  fightView.rival = c.name.split(' ')[0];
  placeRival();
  say(`${c.name} wants a word. Steer in to grab`);
}
let checkpoint = -1;
let bestAir = 0;
let topSpeed = 0;
let message = '';
let messageTime = 0;
const camDir = new THREE.Vector3(0, 0, 1);
const camPos = new THREE.Vector3();
let camReady = false;

/** Back to the last checkpoint, rolling. The score stays but an open chain is lost. */
function restart(): void {
  if (checkpoint < 0 || rider.finished) return reset();
  const { z, x } = TERRAIN.checkpoints[checkpoint];
  const old = rider;
  rider = createRider();
  rider.time = old.time;
  rider.score = old.score;
  crashScore(rider.score, []);
  const slope = TERRAIN.centerSlope(z);
  const k = 14 / Math.hypot(slope, 1);
  rider.pos = { x, y: height(x, z), z };
  rider.vel = { x: slope * k, y: 0, z: k };
  rider.yaw = Math.atan2(slope, 1);
  placeRival();
  camReady = false;
  say('');
}

function reset(): void {
  checkpoint = -1;
  rider = createRider();
  placeRival();
  fightView.heal(rival ? [view, rival.view] : [view]);
  trickHud.reset();
  bestAir = 0;
  topSpeed = 0;
  camReady = false;
  say('');
}

const hud = document.getElementById('hud')!;
const msg = document.getElementById('msg')!;
const trickHud = new TrickHud();
function say(text: string, seconds = 1.6): void {
  message = text;
  messageTime = seconds;
  msg.textContent = text;
}

function tick(): void {
  const input = rider.finished ? { ...NO_INPUT, brake: rider.grounded } : readInput();
  const fists: FightInput = { press: freshDir(), bail: tapped.has('ShiftLeft') || tapped.has('ShiftRight') };
  tapped.clear();
  if (rival) {
    rival.input = rival.brain.ride(rival.sim, rider, fight, STEP);
    stepPair(fight, [rider, rival.sim], [input, rival.input], [fists, rival.brain.fists(fight)], STEP);
    sound.audio.riderEvents(rival.sim, rival.ride, rival.sim.pos);
  } else stepRider(rider, input, STEP);
  sound.step(rider, CAST[castIndex].ride);
  const gate = TERRAIN.checkpoints[checkpoint + 1];
  if (gate && rider.pos.z > gate.z) {
    checkpoint++;
    sound.audio.event('checkpoint');
    say(gate.name);
  }
  const speed = Math.hypot(rider.vel.x, rider.vel.y, rider.vel.z);
  topSpeed = Math.max(topSpeed, speed);
  for (const e of rider.events) {
    if (e === 'land') {
      bestAir = Math.max(bestAir, rider.lastAir);
      emitSpray(rider, 40, 0);
    } else if (e === 'crash') {
      emitSpray(rider, 90, 0);
      say('Wipeout!');
      shake = 0.5;
    } else if (e === 'finish') {
      say(`Finished in ${rider.time.toFixed(1)} s with ${rider.score.total.toLocaleString('en-US')} points. R to ride again`, 9999);
    }
  }
  if (rival && fight.events.length) {
    fightView.step(fight, [view, rival.view], say);
    if (fight.events.includes('knockdown')) downed = true;
    if (fight.events.includes('hit') || fight.events.includes('knockdown')) shake = Math.max(shake, 0.25);
  }
  trickHud.events(rider);
  if (rider.rail && Math.random() < 0.4) emitSpray(rider, 1, Math.random() < 0.5 ? -1 : 1, 0.35);
  if (rider.grounded && speed > 6) {
    const carve = Math.abs(rider.lean);
    if (carve > 0.25 || input.brake) emitSpray(rider, input.brake ? 3 : 1, -Math.sign(rider.lean));
  }
}

let shake = 0;
let air01 = 0;
let fight01 = 0;

const look = new THREE.Vector3();
const want = new THREE.Vector3();
const mid = new THREE.Vector3();
const back = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function draw(dt: number): void {
  if (rival) {
    const views: [RiderView, RiderView] = [view, rival.view];
    const riders: [Rider, Rider] = [rider, rival.sim];
    fightView.pose(fight, views, riders, dt);
    view.update(rider, locked(fight) ? NO_INPUT : readInput(), dt);
    rival.view.update(rival.sim, rival.input, dt);
    fightView.after(fight, views, riders, downed);
    downed = false;
  } else view.update(rider, readInput(), dt);
  fightView.draw(fight, dt);
  const f = forward(rider);

  // Chase camera: behind the direction of travel, not the board, so spins read well.
  const speed = Math.hypot(rider.vel.x, rider.vel.z);
  if (speed > 2) want.set(rider.vel.x, 0, rider.vel.z).normalize();
  else want.set(f.x, 0, f.z);
  camDir.lerp(want, 1 - Math.exp(-4 * dt)).normalize();
  // Pull back a little in big air so the whole rider and the landing stay in frame.
  air01 += ((rider.airTime > 0.35 ? 1 : 0) - air01) * (1 - Math.exp(-3 * dt));
  // Move in and swing to the side for a fight, so both faces and every wind up can be seen.
  fight01 += ((locked(fight) ? 1 : 0) - fight01) * (1 - Math.exp(-(locked(fight) ? 5 : 1.6) * dt));
  const dist = (7.5 + speed * 0.06 + air01 * 1.6) * (1 - 0.58 * fight01);
  look.set(rider.pos.x, rider.pos.y + 1.2, rider.pos.z);
  if (rival && fight01 > 0.01) {
    mid.set(rival.sim.pos.x, rival.sim.pos.y + 1.2, rival.sim.pos.z);
    if (mid.distanceTo(look) < 9) look.lerp(mid, 0.5 * fight01);
  }
  back.copy(camDir).applyAxisAngle(UP, 0.35 * fight01);
  want.copy(look).addScaledVector(back, -dist);
  want.y += 2.6 - 1.9 * fight01;
  const floor = height(want.x, want.z) + 1.2 - 0.3 * fight01;
  if (want.y < floor) want.y = floor;
  if (!camReady) {
    camPos.copy(want);
    camReady = true;
  } else {
    camPos.lerp(want, 1 - Math.exp(-9 * dt));
  }
  camera.position.copy(camPos);
  if (shake > 0) {
    shake = Math.max(0, shake - dt);
    camera.position.x += (Math.random() - 0.5) * shake * 0.8;
    camera.position.y += (Math.random() - 0.5) * shake * 0.8;
  }
  look.addScaledVector(camDir, 6 * (1 - fight01));
  camera.lookAt(look);
  const fov = 62 - 12 * fight01 + Math.min(24, speed * 0.42) * (1 - fight01) + (rider.score.lit > 0 ? 4 : 0);
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }

  updateSpray(dt);

  world.update(camera, dt);
  camera.updateMatrixWorld();
  sound.frame(rider, readInput(), CAST[castIndex].ride, camera, world.fog(), dt);

  const kmh = Math.round(Math.hypot(rider.vel.x, rider.vel.y, rider.vel.z) * 3.6);
  const air = rider.grounded ? '' : ` &nbsp; air ${rider.airTime.toFixed(1)} s`;
  hud.innerHTML = `${kmh} km/h${air}<small>time ${rider.time.toFixed(1)} s &nbsp; best air ${bestAir.toFixed(1)} s &nbsp; top ${Math.round(topSpeed * 3.6)} km/h</small>`;
  trickHud.draw(rider, dt);
  if (messageTime > 0) {
    messageTime -= dt;
    if (messageTime <= 0) msg.textContent = '';
  }
  renderer.render(scene, camera);
}

// ---------- main loop: fixed simulation steps, drawn as fast as the screen allows ----------
let last = performance.now();
let acc = 0;
let frames = 0;
function frame(now: number): void {
  // The first frame can carry a time from before the page finished building.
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
requestAnimationFrame(frame);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

// For the automated checks: read the state and press keys without a person.
declare global {
  interface Window {
    kd: { rider: () => Rider; frames: () => number; keys: Set<string>; tune: typeof TUNE; message: () => string; rails: typeof getRails; sound: PlayerSound; place: (z: number) => { x: number; y: number; z: number }; info: () => object; fight: () => Fight; rival: () => Rider | null };
  }
}
window.kd = { rider: () => rider, frames: () => frames, keys, tune: TUNE, message: () => message, rails: getRails, sound, place: (z) => ({ x: TERRAIN.centerX(z), y: height(TERRAIN.centerX(z), z), z }), info: () => ({ ...renderer.info.render }), fight: () => fight, rival: () => rival?.sim ?? null };
