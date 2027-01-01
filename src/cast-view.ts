// Concept viewer for the cast: the riders in a lineup, with fight damage and a face close up.

import * as THREE from 'three';
import { CAST } from './art/cast';
import { Character, MAX_DAMAGE, buildCharacter } from './art/character';
import { toon } from './art/toon';

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd0ff);
const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 200);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8fa8d0, 1.1));
const sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
sun.position.set(-0.6, 1, 0.8);
scene.add(sun);

const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), toon(0xf4f8ff));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const SPACING = 1.38;
const riders: Character[] = CAST.map((c, i) => {
  const ch = buildCharacter(c.look, c.ride);
  ch.root.position.x = (i - (CAST.length - 1) / 2) * SPACING;
  scene.add(ch.root);
  return ch;
});

let selected = 0;
let damage = 0;
let zoom = false;
let rage = false;

const card = document.getElementById('card')!;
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
function setZoom(z: boolean): void {
  zoom = z;
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') select(selected - 1);
  else if (e.code === 'KeyD' || e.code === 'ArrowRight') select(selected + 1);
  else if (e.code === 'KeyF') setDamage(damage + 1);
  else if (e.code === 'KeyZ') setZoom(!zoom);
  else if (e.code === 'KeyG') {
    rage = !rage;
    riders[selected].setRage(rage);
  }
});
window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

const camPos = new THREE.Vector3(0, 1.5, 13.5);
const camLook = new THREE.Vector3(0, 0.95, 0);
const wantPos = new THREE.Vector3();
const wantLook = new THREE.Vector3();
let frames = 0;
let last = performance.now();

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  riders.forEach((r, i) => {
    const on = i === selected;
    const boarder = CAST[i].ride === 'board';
    const rest = boarder ? 0.75 : 0.25;
    const face = boarder ? 0.35 : 0;
    const yaw = on ? (zoom ? face : rest + Math.sin(t * 0.9) * 0.9) : rest;
    const k = 1 - Math.exp(-8 * dt);
    r.root.rotation.y += (yaw - r.root.rotation.y) * k;
    r.root.position.z += ((on ? 1.6 : 0) - r.root.position.z) * k;
  });
  const sx = riders[selected].root.position.x;
  const h = CAST[selected].look.height;
  if (zoom) {
    wantPos.set(sx, 1.62 * h, 4.3);
    wantLook.set(sx, 1.62 * h, 1.6);
  } else {
    wantPos.set(sx * 0.2, 1.5, 13.5);
    wantLook.set(sx * 0.2, 0.95, 0);
  }
  const k = 1 - Math.exp(-6 * dt);
  camPos.lerp(wantPos, k);
  camLook.lerp(wantLook, k);
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  renderer.render(scene, camera);
  frames++;
  requestAnimationFrame(frame);
}

select(0);
setDamage(0);
requestAnimationFrame(frame);

declare global {
  interface Window {
    kdCast: { select(i: number): void; damage(n: number): void; zoom(z: boolean): void; frames(): number; count: number };
  }
}
window.kdCast = { select, damage: setDamage, zoom: setZoom, frames: () => frames, count: CAST.length };
