// Cameras by numbers. A shot says where the camera is and what it looks at, this puts it there.

import * as THREE from 'three';
import { TERRAIN, height } from '../sim/terrain';
import type { Play } from './play';
import type { Beside, Shot, Spot } from './scene';

const CLEAR = 0.3; // meters over the snow at the least
const AIM = 1.1; // meters over the feet

export function shotAt(shots: readonly Shot[], t: number): Shot {
  let now = shots[0];
  for (const s of shots) if (t >= s.at - 1e-6) now = s;
  return now;
}

const isSpot = (p: Spot | Beside | string | string[]): p is Spot => typeof p === 'object' && 'z' in p;
const isBeside = (p: Shot['look']): p is Beside => typeof p === 'object' && !Array.isArray(p) && 'with' in p; // arrays have a method called with

function place(s: Spot, out: THREE.Vector3): THREE.Vector3 {
  const x = TERRAIN.centerX(s.z) + s.x;
  return out.set(x, height(x, s.z) + s.up, s.z);
}

const target = new THREE.Vector3();
const spot = new THREE.Vector3();

function beside(s: Beside, play: Play, out: THREE.Vector3): THREE.Vector3 {
  // Ahead means down the course, not where the rider points, so a spin or a shove never swings it.
  const p = play.actor(s.with).sim.pos;
  const bend = TERRAIN.centerX(p.z + 5) - TERRAIN.centerX(p.z - 5);
  const k = 1 / Math.hypot(bend, 10);
  const [fx, fz] = [bend * k, 10 * k];
  return out.set(p.x + fx * s.ahead + fz * s.x, p.y + s.up, p.z + fz * s.ahead - fx * s.x);
}

export function aimCamera(camera: THREE.PerspectiveCamera, shot: Shot, play: Play): void {
  const { from, look } = shot;
  if (isSpot(from)) place(from, camera.position);
  else beside(from, play, camera.position);
  const { x, y, z } = camera.position;
  camera.position.y = Math.max(y, height(x, z, y) + CLEAR);

  if (isSpot(look)) place(look, target);
  else if (isBeside(look)) beside(look, play, target);
  else {
    const all = typeof look === 'string' ? [look] : look;
    target.set(0, 0, 0);
    for (const who of all) {
      const p = play.actor(who).sim.pos;
      target.add(spot.set(p.x, p.y, p.z));
    }
    target.divideScalar(all.length);
    target.y += shot.lookUp ?? AIM;
  }
  camera.up.set(0, 1, 0);
  camera.lookAt(target);
  if (shot.roll) camera.rotateZ((shot.roll * Math.PI) / 180);
  if (camera.fov !== shot.lens) {
    camera.fov = shot.lens;
    camera.updateProjectionMatrix();
  }
}

const num = (v: number): string => String(Math.round(v * 100) / 100);

/** The shot as a line of scene code, ready to paste back into its file. */
export function printShot(s: Shot): string {
  const spotText = (p: Spot): string => `{ z: ${num(p.z)}, x: ${num(p.x)}, up: ${num(p.up)} }`;
  const besideText = (p: Beside): string => `{ with: '${p.with}', ahead: ${num(p.ahead)}, x: ${num(p.x)}, up: ${num(p.up)} }`;
  const from = isSpot(s.from) ? spotText(s.from) : besideText(s.from);
  const look = isSpot(s.look) ? spotText(s.look) : isBeside(s.look) ? besideText(s.look) : typeof s.look === 'string' ? `'${s.look}'` : `['${s.look[0]}', '${s.look[1]}']`;
  const extra = (s.lookUp === undefined ? '' : `, lookUp: ${num(s.lookUp)}`) + (s.roll ? `, roll: ${num(s.roll)}` : '');
  return `{ at: ${num(s.at)}, name: '${s.name}', from: ${from}, look: ${look}${extra}, lens: ${num(s.lens)} },`;
}
