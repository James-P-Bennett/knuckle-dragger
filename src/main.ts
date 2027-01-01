// Part 2 of the build plan: a gray box rider on a test slope, to prove the ride feel.

import * as THREE from 'three';
import { Input, Rider, TUNE, createRider, forward, stepRider } from './sim/rider';
import { COURSE_LENGTH, HALF_WIDTH, KICKERS, RUNOUT, TREES, centerX, height, normal } from './sim/terrain';

const STEP = 1 / 120;

// ---------- renderer and scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const SKY = 0x9fd0ff;
const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 180, 900);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 1600);

scene.add(new THREE.HemisphereLight(0xdfefff, 0x6f8fb8, 0.95));
const sun = new THREE.DirectionalLight(0xfff2d8, 1.35);
sun.position.set(-0.5, 1, -0.35);
scene.add(sun);

// ---------- the slope ----------
function buildSlope(): THREE.Mesh {
  const cell = 2;
  const nx = Math.ceil((HALF_WIDTH * 2 * 1.9) / cell);
  const z0 = -60;
  const nz = Math.ceil((COURSE_LENGTH + RUNOUT + 160) / cell);
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const col = new Float32Array((nx + 1) * (nz + 1) * 3);
  let p = 0;
  for (let j = 0; j <= nz; j++) {
    const z = z0 + j * cell;
    const c = centerX(z);
    for (let i = 0; i <= nx; i++) {
      const x = c + (i - nx / 2) * cell;
      const y = height(x, z);
      pos[p] = x;
      pos[p + 1] = y;
      pos[p + 2] = z;
      // Groomed stripes across the slope so speed is easy to read.
      const stripe = Math.floor(z / 4) % 2 === 0 ? 1 : 0.86;
      const n = normal(x, z);
      const shade = 0.78 + 0.22 * n.y;
      col[p] = 0.93 * stripe * shade;
      col[p + 1] = 0.96 * stripe * shade;
      col[p + 2] = 1.0 * shade;
      p += 3;
    }
  }
  const idx = new Uint32Array(nx * nz * 6);
  let q = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const c2 = a + nx + 1;
      const d = c2 + 1;
      idx[q++] = a; idx[q++] = c2; idx[q++] = b;
      idx[q++] = b; idx[q++] = c2; idx[q++] = d;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
}
scene.add(buildSlope());

function buildTrees(): void {
  const cone = new THREE.ConeGeometry(1.6, 5.5, 7);
  cone.translate(0, 3.6, 0);
  const trunk = new THREE.CylinderGeometry(0.28, 0.34, 1.4, 6);
  trunk.translate(0, 0.6, 0);
  const leaves = new THREE.InstancedMesh(cone, new THREE.MeshLambertMaterial({ color: 0x1f6b4a }), TREES.length);
  const trunks = new THREE.InstancedMesh(trunk, new THREE.MeshLambertMaterial({ color: 0x5b3b22 }), TREES.length);
  const m = new THREE.Matrix4();
  TREES.forEach((t, i) => {
    m.makeScale(t.size, t.size, t.size);
    m.setPosition(t.x, height(t.x, t.z) - 0.2, t.z);
    leaves.setMatrixAt(i, m);
    trunks.setMatrixAt(i, m);
  });
  scene.add(leaves, trunks);
}
buildTrees();

function buildMarkers(): void {
  // Orange flags at each kicker lip, blue poles down both edges of the course.
  const pole = new THREE.BoxGeometry(0.18, 2.6, 0.18);
  pole.translate(0, 1.3, 0);
  const flags = new THREE.InstancedMesh(pole, new THREE.MeshLambertMaterial({ color: 0xff6a1a }), KICKERS.length * 2);
  const m = new THREE.Matrix4();
  KICKERS.forEach((k, i) => {
    const z = k.z + k.length;
    for (const s of [-1, 1]) {
      const x = centerX(z) + k.x + s * (k.halfWidth + 1.5);
      m.makeTranslation(x, height(x, z), z);
      flags.setMatrixAt(i * 2 + (s < 0 ? 0 : 1), m);
    }
  });
  const count = Math.floor(COURSE_LENGTH / 40);
  const edge = new THREE.InstancedMesh(pole, new THREE.MeshLambertMaterial({ color: 0x2357d8 }), count * 2);
  for (let i = 0; i < count; i++) {
    const z = i * 40;
    for (const s of [-1, 1]) {
      const x = centerX(z) + s * HALF_WIDTH * 0.8;
      m.makeTranslation(x, height(x, z), z);
      edge.setMatrixAt(i * 2 + (s < 0 ? 0 : 1), m);
    }
  }
  // Finish line.
  const bar = new THREE.Mesh(new THREE.BoxGeometry(HALF_WIDTH * 1.6, 1.2, 0.4), new THREE.MeshLambertMaterial({ color: 0xe2232e }));
  const fx = centerX(COURSE_LENGTH);
  bar.position.set(fx, height(fx, COURSE_LENGTH) + 7, COURSE_LENGTH);
  scene.add(flags, edge, bar);
}
buildMarkers();

// ---------- the gray box rider ----------
const riderRoot = new THREE.Group();
const lean = new THREE.Group();
riderRoot.add(lean);
const board = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 1.55), new THREE.MeshLambertMaterial({ color: 0x20242c }));
board.position.y = 0.03;
const body = new THREE.Group();
const legs = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.75, 0.62), new THREE.MeshLambertMaterial({ color: 0x2b3a67 }));
legs.position.y = 0.45;
const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 0.5), new THREE.MeshLambertMaterial({ color: 0xe2232e }));
torso.position.y = 1.15;
const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), new THREE.MeshLambertMaterial({ color: 0xf1c9a5 }));
head.position.y = 1.68;
body.add(legs, torso, head);
lean.add(board, body);
scene.add(riderRoot);

// Snow spray.
const SPRAY = 240;
const sprayPos = new Float32Array(SPRAY * 3);
const sprayVel = new Float32Array(SPRAY * 3);
const sprayLife = new Float32Array(SPRAY);
const sprayGeo = new THREE.BufferGeometry();
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
const spray = new THREE.Points(sprayGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.28, transparent: true, opacity: 0.9 }));
spray.frustumCulled = false;
scene.add(spray);
let sprayNext = 0;

function emitSpray(r: Rider, amount: number, side: number): void {
  for (let i = 0; i < amount; i++) {
    const k = sprayNext++ % SPRAY;
    sprayPos[k * 3] = r.pos.x + (Math.random() - 0.5) * 0.5;
    sprayPos[k * 3 + 1] = r.pos.y + 0.1;
    sprayPos[k * 3 + 2] = r.pos.z + (Math.random() - 0.5) * 0.5;
    sprayVel[k * 3] = r.vel.x * 0.25 + side * (2 + Math.random() * 4);
    sprayVel[k * 3 + 1] = 1.5 + Math.random() * 3.5;
    sprayVel[k * 3 + 2] = r.vel.z * 0.25 + (Math.random() - 0.5) * 3;
    sprayLife[k] = 0.5 + Math.random() * 0.4;
  }
}

function updateSpray(dt: number): void {
  for (let k = 0; k < SPRAY; k++) {
    if (sprayLife[k] <= 0) {
      sprayPos[k * 3 + 1] = -9999;
      continue;
    }
    sprayLife[k] -= dt;
    sprayVel[k * 3 + 1] -= 12 * dt;
    sprayPos[k * 3] += sprayVel[k * 3] * dt;
    sprayPos[k * 3 + 1] += sprayVel[k * 3 + 1] * dt;
    sprayPos[k * 3 + 2] += sprayVel[k * 3 + 2] * dt;
  }
  sprayGeo.attributes.position.needsUpdate = true;
}

// ---------- input ----------
const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'KeyR') reset();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

function readInput(): Input {
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    tuck: keys.has('KeyW') || keys.has('ArrowUp'),
    brake: keys.has('KeyS') || keys.has('ArrowDown'),
    jump: keys.has('Space'),
  };
}

// ---------- game state ----------
let rider = createRider();
let bestAir = 0;
let topSpeed = 0;
let message = '';
let messageTime = 0;
const camDir = new THREE.Vector3(0, 0, 1);
const camPos = new THREE.Vector3();
let camReady = false;

function reset(): void {
  rider = createRider();
  bestAir = 0;
  topSpeed = 0;
  camReady = false;
  say('');
}

const hud = document.getElementById('hud')!;
const msg = document.getElementById('msg')!;
function say(text: string, seconds = 1.6): void {
  message = text;
  messageTime = seconds;
  msg.textContent = text;
}

function tick(): void {
  const input = readInput();
  stepRider(rider, input, STEP);
  const speed = Math.hypot(rider.vel.x, rider.vel.y, rider.vel.z);
  topSpeed = Math.max(topSpeed, speed);
  for (const e of rider.events) {
    if (e === 'land') {
      bestAir = Math.max(bestAir, rider.lastAir);
      emitSpray(rider, 40, 0);
      const turns = Math.round(Math.abs(rider.lastSpin) / Math.PI) * 180;
      if (turns >= 180) say(`${turns}!`);
      else if (rider.lastAir > 1.2) say('Big air!');
    } else if (e === 'crash') {
      emitSpray(rider, 90, 0);
      say('Wipeout!');
    } else if (e === 'finish') {
      say(`Finished in ${rider.time.toFixed(1)} s. R to ride again`, 9999);
    }
  }
  if (rider.grounded && speed > 6) {
    const carve = Math.abs(rider.lean);
    if (carve > 0.25 || input.brake) emitSpray(rider, input.brake ? 3 : 1, -Math.sign(rider.lean));
  }
}

const up = new THREE.Vector3();
const fwd = new THREE.Vector3();
const rightV = new THREE.Vector3();
const basis = new THREE.Matrix4();
const look = new THREE.Vector3();
const want = new THREE.Vector3();

function draw(dt: number): void {
  // Rider pose.
  const n = rider.grounded ? normal(rider.pos.x, rider.pos.z) : { x: 0, y: 1, z: 0 };
  up.set(n.x, n.y, n.z);
  const f = forward(rider);
  fwd.set(f.x, f.y, f.z).addScaledVector(up, -(f.x * n.x + f.y * n.y + f.z * n.z)).normalize();
  rightV.crossVectors(up, fwd).normalize();
  basis.makeBasis(rightV, up, fwd);
  riderRoot.quaternion.setFromRotationMatrix(basis);
  riderRoot.position.set(rider.pos.x, rider.pos.y, rider.pos.z);
  lean.rotation.z = rider.lean * 0.5;
  const crouch = rider.charge * 0.35 + (readInput().tuck && rider.grounded ? 0.22 : 0);
  body.scale.y = 1 - crouch;
  body.rotation.x = rider.crashed > 0 ? -1.4 : 0;

  // Chase camera: behind the direction of travel, not the board, so spins read well.
  const speed = Math.hypot(rider.vel.x, rider.vel.z);
  if (speed > 2) want.set(rider.vel.x, 0, rider.vel.z).normalize();
  else want.set(f.x, 0, f.z);
  camDir.lerp(want, 1 - Math.exp(-4 * dt)).normalize();
  const dist = 7.5 + speed * 0.06;
  look.set(rider.pos.x, rider.pos.y + 1.2, rider.pos.z);
  want.copy(look).addScaledVector(camDir, -dist);
  want.y += 2.6;
  const floor = height(want.x, want.z) + 1.2;
  if (want.y < floor) want.y = floor;
  if (!camReady) {
    camPos.copy(want);
    camReady = true;
  } else {
    camPos.lerp(want, 1 - Math.exp(-9 * dt));
  }
  camera.position.copy(camPos);
  look.addScaledVector(camDir, 6);
  camera.lookAt(look);
  const fov = 62 + Math.min(24, speed * 0.42);
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }

  updateSpray(dt);

  const kmh = Math.round(Math.hypot(rider.vel.x, rider.vel.y, rider.vel.z) * 3.6);
  const air = rider.grounded ? '' : ` &nbsp; air ${rider.airTime.toFixed(1)} s`;
  hud.innerHTML = `${kmh} km/h${air}<small>time ${rider.time.toFixed(1)} s &nbsp; best air ${bestAir.toFixed(1)} s &nbsp; top ${Math.round(topSpeed * 3.6)} km/h</small>`;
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
  const dt = Math.min(0.1, (now - last) / 1000);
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
    kd: { rider: () => Rider; frames: () => number; keys: Set<string>; tune: typeof TUNE; message: () => string };
  }
}
window.kd = { rider: () => rider, frames: () => frames, keys, tune: TUNE, message: () => message };
