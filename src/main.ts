// The ride: one rider on the mountain with the full trick set, the camera and the main loop.

import * as THREE from 'three';
import { CAST } from './art/cast';
import { buildCharacter } from './art/character';
import { TrickHud } from './hud';
import { getRails } from './sim/rails';
import { KEY_J, KEY_K, KEY_L, MOVES, MoveId } from './sim/tricks';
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

function buildRails(): void {
  const colors = { rail: 0xffc21a, box: 0xe2232e, log: 0x7a4f2c };
  const post = new THREE.MeshLambertMaterial({ color: 0x3a4152 });
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (const rail of getRails()) {
    const mat = new THREE.MeshLambertMaterial({ color: colors[rail.kind] });
    const r = rail.radius;
    for (let i = 1; i < rail.points.length; i++) {
      const p = rail.points[i - 1];
      const q = rail.points[i];
      a.set(p.x, p.y, p.z);
      b.set(q.x, q.y, q.z);
      const l = a.distanceTo(b);
      const geo = rail.kind === 'box' ? new THREE.BoxGeometry(r * 3, r, l) : new THREE.CylinderGeometry(r, r, l, 10).rotateX(Math.PI / 2);
      const bar = new THREE.Mesh(geo, mat);
      bar.position.addVectors(a, b).multiplyScalar(0.5);
      bar.lookAt(b);
      bar.translateY(rail.kind === 'box' ? -r / 2 : -r);
      scene.add(bar);
      const top = b.y - r;
      const ground = height(b.x, b.z) - 0.3;
      if (top > ground) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, top - ground, 0.1), post);
        leg.position.set(b.x, (top + ground) / 2, b.z);
        scene.add(leg);
      }
    }
  }
}
buildRails();

// ---------- the rider ----------
const riderRoot = new THREE.Group();
// Flips and super moves turn the rider around the middle of the body, not the feet.
const PIVOT = 0.95;
const tumble = new THREE.Group();
tumble.position.y = PIVOT;
riderRoot.add(tumble);
const lean = new THREE.Group();
lean.position.y = -PIVOT;
tumble.add(lean);
let castIndex = 0;
let body = new THREE.Group();
function setCharacter(i: number): void {
  castIndex = i;
  const c = CAST[i];
  const ch = buildCharacter(c.look, c.ride);
  lean.clear();
  lean.add(ch.root);
  body = ch.body;
}
setCharacter(0);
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

function emitSpray(r: Rider, amount: number, side: number, power = 1): void {
  for (let i = 0; i < amount; i++) {
    const k = sprayNext++ % SPRAY;
    sprayPos[k * 3] = r.pos.x + (Math.random() - 0.5) * 0.5;
    sprayPos[k * 3 + 1] = r.pos.y + 0.1;
    sprayPos[k * 3 + 2] = r.pos.z + (Math.random() - 0.5) * 0.5;
    sprayVel[k * 3] = r.vel.x * 0.25 + side * (2 + Math.random() * 4) * power;
    sprayVel[k * 3 + 1] = (1.5 + Math.random() * 3.5) * power;
    sprayVel[k * 3 + 2] = r.vel.z * 0.25 + (Math.random() - 0.5) * 3;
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
  if (e.code === 'KeyR') reset();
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
  const input = readInput();
  tapped.clear();
  stepRider(rider, input, STEP);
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
  trickHud.events(rider);
  if (rider.rail && Math.random() < 0.4) emitSpray(rider, 1, Math.random() < 0.5 ? -1 : 1, 0.35);
  if (rider.grounded && speed > 6) {
    const carve = Math.abs(rider.lean);
    if (carve > 0.25 || input.brake) emitSpray(rider, input.brake ? 3 : 1, -Math.sign(rider.lean));
  }
}

// Rough poses until the riders have a skeleton: tilt x, twist y, roll z, squash.
const POSES: Record<MoveId, [number, number, number, number]> = {
  snack: [0.75, 0, 0.1, 0.3],
  wallet: [0, 0.9, 0.35, 0.28],
  itch: [-0.7, 0, -0.1, 0.3],
  shoe: [0.85, 0.5, 0.2, 0.42],
  back: [-0.55, 0.9, -0.5, 0.36],
  pretzel: [0.2, 1.5, 0.6, 0.45],
  helicopter: [0, 0, 0, 0.05],
  cannonball: [0, 0, 0, 0],
  nap: [0, 0, 0, 0],
};
const pose = [0, 0, 0, 0];
const flipQ = new THREE.Quaternion();
const rootInv = new THREE.Quaternion();
let show = 0; // extra body rotation in a super move, eased out when it ends
let laid = 0; // how far a super move has tipped the rider over
let laidKind: MoveId = 'helicopter';
let shake = 0;
let air01 = 0;

const up = new THREE.Vector3();
const fwd = new THREE.Vector3();
const rightV = new THREE.Vector3();
const basis = new THREE.Matrix4();
const look = new THREE.Vector3();
const want = new THREE.Vector3();

function draw(dt: number): void {
  // Rider pose.
  const n = rider.grounded ? normal(rider.pos.x, rider.pos.z) : { x: 0, y: 1, z: 0 };
  // Ease the up direction so takeoffs and touchdowns do not snap.
  want.set(n.x, n.y, n.z);
  up.lerp(want, up.lengthSq() === 0 ? 1 : 1 - Math.exp(-(rider.grounded ? 25 : 8) * dt)).normalize();
  const f = forward(rider);
  fwd.set(f.x, f.y, f.z).addScaledVector(up, -(f.x * up.x + f.y * up.y + f.z * up.z)).normalize();
  rightV.crossVectors(up, fwd).normalize();
  basis.makeBasis(rightV, up, fwd);
  riderRoot.quaternion.setFromRotationMatrix(basis);
  riderRoot.position.set(rider.pos.x, rider.pos.y, rider.pos.z);
  lean.rotation.z = rider.lean * 0.5;
  const move = rider.air.move && rider.air.move.phase !== 'recover' ? rider.air.move.id : null;
  const ease = 1 - Math.exp(-16 * dt);
  for (let i = 0; i < 4; i++) pose[i] += ((move ? POSES[move][i] : 0) - pose[i]) * ease;
  const inSuper = move !== null && MOVES[move].isSuper;
  if (inSuper) {
    laidKind = move;
    show = rider.air.showAngle;
  } else show += (Math.round(show / (Math.PI * 2)) * Math.PI * 2 - show) * ease;
  laid += ((inSuper ? 1 : 0) - laid) * (1 - Math.exp(-9 * dt));
  if (laidKind === 'helicopter') tumble.rotation.set(-laid * 1.45, show, 0, 'YXZ');
  else if (laidKind === 'cannonball') tumble.rotation.set(laid * 1.3, 0, show, 'XYZ');
  else tumble.rotation.set(-laid * 1.5, 0, Math.sin(show * 0.2) * 0.25 * laid, 'XYZ');
  if (rider.air.flip !== 0) {
    // Flip along the direction of travel, whichever way the board points at that moment.
    look.set(rider.vel.z, 0, -rider.vel.x).normalize();
    flipQ.setFromAxisAngle(look, rider.air.flip).multiply(riderRoot.quaternion);
    flipQ.premultiply(rootInv.copy(riderRoot.quaternion).invert());
    tumble.quaternion.premultiply(flipQ);
  }
  const crouch = rider.charge * 0.35 + (readInput().tuck && rider.grounded ? 0.22 : 0) + (rider.rail ? 0.15 : 0);
  body.scale.y = Math.max(0.45, 1 - crouch - pose[3]);
  body.rotation.set(rider.crashed > 0 ? -1.4 : pose[0], pose[1], pose[2]);
  if (rider.rail?.stance === 'nose') lean.rotation.x = 0.28;
  else if (rider.rail?.stance === 'tail') lean.rotation.x = -0.28;
  else lean.rotation.x = 0;

  // Chase camera: behind the direction of travel, not the board, so spins read well.
  const speed = Math.hypot(rider.vel.x, rider.vel.z);
  if (speed > 2) want.set(rider.vel.x, 0, rider.vel.z).normalize();
  else want.set(f.x, 0, f.z);
  camDir.lerp(want, 1 - Math.exp(-4 * dt)).normalize();
  // Pull back a little in big air so the whole rider and the landing stay in frame.
  air01 += ((rider.airTime > 0.35 ? 1 : 0) - air01) * (1 - Math.exp(-3 * dt));
  const dist = 7.5 + speed * 0.06 + air01 * 1.6;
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
  if (shake > 0) {
    shake = Math.max(0, shake - dt);
    camera.position.x += (Math.random() - 0.5) * shake * 0.8;
    camera.position.y += (Math.random() - 0.5) * shake * 0.8;
  }
  look.addScaledVector(camDir, 6);
  camera.lookAt(look);
  const fov = 62 + Math.min(24, speed * 0.42) + (rider.score.lit > 0 ? 4 : 0);
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }

  updateSpray(dt);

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
    kd: { rider: () => Rider; frames: () => number; keys: Set<string>; tune: typeof TUNE; message: () => string; rails: typeof getRails };
  }
}
window.kd = { rider: () => rider, frames: () => frames, keys, tune: TUNE, message: () => message, rails: getRails };
