// Builds a rider from simple rounded shapes. One builder makes the whole cast, so every
// character shares the same proportions system, the same face and the same damage marks.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { part, toon } from './toon';
import type { Look, Ride } from './cast';

export const MAX_DAMAGE = 4;

export interface Character {
  root: THREE.Group; // feet at y = 0, travel direction is +z
  body: THREE.Group; // everything above the board or skis, for crouching and crashing
  head: THREE.Group;
  setDamage(level: number): void; // 0 clean, 1 black eye, 2 nosebleed, 3 bandage, 4 missing teeth
  setRage(on: boolean): void; // face goes red
}

const UP = new THREE.Vector3(0, 1, 0);
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}

function box(w: number, h: number, d: number, color: number, r?: number, outline = true, unlit = false): THREE.Mesh {
  return part(new RoundedBoxGeometry(w, h, d, 3, r ?? Math.min(w, h, d) * 0.3), color, { outline, unlit });
}

function ball(r: number, color: number, outline = true, unlit = false): THREE.Mesh {
  return part(new THREE.SphereGeometry(r, 20, 14), color, { outline, unlit });
}

function limb(a: THREE.Vector3, b: THREE.Vector3, r: number, color: number): THREE.Mesh {
  const d = b.clone().sub(a);
  const len = d.length();
  const m = part(new THREE.CapsuleGeometry(r, len, 4, 12), color);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  return m;
}

function dome(r: number, color: number, sweep = 0.5): THREE.Mesh {
  return part(new THREE.SphereGeometry(r, 22, 12, 0, Math.PI * 2, 0, Math.PI * sweep), color);
}

function shade(color: number, k: number): number {
  return new THREE.Color(color).multiplyScalar(k).getHex();
}

function buildHead(look: Look, R: number): { head: THREE.Group; setDamage(n: number): void; setRage(on: boolean): void } {
  const head = new THREE.Group();
  const WHITE = 0xffffff;
  const DARK = 0x15151d;

  const skull = ball(R, look.skin);
  const skinMat = toon(look.skin).clone();
  skull.material = skinMat;
  head.add(skull);
  const hatted = look.hat !== 'none';
  if (look.hat !== 'helmet' && look.hat !== 'fur') {
    head.add(at(ball(0.15 * R, look.skin), 0.98 * R, -0.02 * R, 0));
    head.add(at(ball(0.15 * R, look.skin), -0.98 * R, -0.02 * R, 0));
  }

  // Face.
  for (const s of [1, -1]) {
    const eye = at(ball(0.24 * R, WHITE, true, true), s * 0.36 * R, 0.08 * R, 0.86 * R);
    eye.scale.z = 0.5;
    const pupil = at(ball(0.11 * R, DARK, false, true), 0, -0.02 * R, 0.2 * R);
    eye.add(pupil);
    const brow = at(box(0.34 * R, 0.08 * R, 0.07 * R, look.hairColor === 0xd9dbe2 ? 0x9a9ca6 : shade(look.hairColor, 0.8), 0.03 * R, false), s * 0.36 * R, 0.4 * R, 0.9 * R);
    brow.rotation.z = -s * look.brow;
    head.add(eye, brow);
  }
  head.add(at(ball(0.12 * R, shade(look.skin, 0.84), false), 0, -0.1 * R, 0.97 * R));

  const mz = look.beard ? 0.05 * R : 0;
  const mouth = at(part(new RoundedBoxGeometry(0.6 * R, 0.2 * R, 0.08 * R, 3, 0.035 * R), 0x5a1620, { unlit: true, thick: 0.006 }), 0, -0.45 * R, 0.86 * R + mz);
  head.add(mouth);
  const teeth: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const t = at(box(0.12 * R, 0.1 * R, 0.03 * R, WHITE, 0.012 * R, false, true), (i - 1.5) * 0.128 * R, -0.41 * R, 0.9 * R + mz);
    teeth.push(t);
    head.add(t);
  }

  // Damage marks, hidden until a fight earns them.
  const blackEye = at(ball(0.34 * R, 0x5b3a8c, false, true), 0.36 * R, 0.05 * R, 0.83 * R);
  blackEye.scale.z = 0.42;
  const lid = at(box(0.46 * R, 0.16 * R, 0.1 * R, 0x7a4fa8, 0.05 * R, false, true), 0.36 * R, 0.2 * R, 0.92 * R);
  lid.rotation.z = -0.15;
  const blood = at(box(0.06 * R, 0.2 * R, 0.03 * R, 0xd0121f, 0.012 * R, false, true), 0.05 * R, -0.25 * R, 0.965 * R);
  const bandage = new THREE.Group();
  for (const r of [0.55, -0.55]) {
    const strip = part(new RoundedBoxGeometry(0.36 * R, 0.11 * R, 0.04 * R, 2, 0.015 * R), 0xf3dcb4, { unlit: true, thick: 0.005 });
    strip.rotation.z = r;
    bandage.add(strip);
  }
  at(bandage, -0.52 * R, -0.18 * R, 0.85 * R).rotation.y = -0.55;
  head.add(blackEye, lid, blood, bandage);

  // Beard.
  if (look.beard) {
    const beard = at(ball(0.6 * R, look.hairColor), 0, -0.6 * R, 0.3 * R);
    beard.scale.set(1.25, 1, 1);
    head.add(beard);
    const stache = at(box(0.5 * R, 0.1 * R, 0.1 * R, look.hairColor, 0.04 * R, false), 0, -0.3 * R, 0.95 * R);
    head.add(stache);
  }

  // Glasses.
  if (look.glasses) {
    for (const s of [1, -1]) {
      const ring = part(new THREE.TorusGeometry(0.29 * R, 0.04 * R, 8, 24), 0x7a2d4a, { outline: false, unlit: true });
      head.add(at(ring, s * 0.36 * R, 0.08 * R, 1.0 * R));
    }
    head.add(at(box(0.16 * R, 0.05 * R, 0.04 * R, 0x7a2d4a, 0.015 * R, false), 0, 0.1 * R, 1.0 * R));
  }

  // Hat.
  const top = new THREE.Group();
  at(top, 0, 0.4 * R, 0).rotation.x = -0.2;
  head.add(top);
  if (look.hat === 'beanie') {
    top.add(dome(1.07 * R, look.hatColor, 0.52));
    const cuff = part(new THREE.TorusGeometry(1.03 * R, 0.12 * R, 8, 26), shade(look.hatColor, 0.8));
    cuff.rotation.x = Math.PI / 2;
    top.add(cuff);
    top.add(at(ball(0.24 * R, look.accent), 0, 1.12 * R, 0));
  } else if (look.hat === 'helmet') {
    top.add(dome(1.12 * R, look.hatColor, 0.5));
    const ridge = part(new THREE.TorusGeometry(1.13 * R, 0.06 * R, 6, 24, Math.PI), look.jacket, { outline: false });
    ridge.rotation.y = Math.PI / 2;
    top.add(ridge);
    for (const s of [1, -1]) head.add(at(ball(0.34 * R, look.hatColor), s * 0.95 * R, 0.05 * R, -0.05 * R));
  } else if (look.hat === 'fur') {
    top.add(dome(1.1 * R, look.hatColor, 0.5));
    top.add(at(box(1.25 * R, 0.38 * R, 0.22 * R, shade(look.hatColor, 0.8), 0.09 * R), 0, 0.17 * R, 1.0 * R));
    for (const s of [1, -1]) top.add(at(box(0.22 * R, 0.75 * R, 0.8 * R, shade(look.hatColor, 0.8), 0.09 * R), s * 1.06 * R, -0.22 * R, -0.05 * R));
  }

  // Hair.
  if (!hatted && look.hair !== 'none' && look.hair !== 'mohawk') {
    const cap = dome(1.05 * R, look.hairColor, 0.55);
    at(cap, 0, 0.3 * R, 0).rotation.x = -0.5;
    head.add(cap);
  }
  if (look.hair === 'ponytail') {
    head.add(limb(v(0, 0.15 * R, -1.0 * R), v(0, -0.95 * R, -1.3 * R), 0.17 * R, look.hairColor));
  } else if (look.hair === 'pigtails') {
    for (const s of [1, -1]) {
      head.add(limb(v(s * 0.8 * R, 0.55 * R, -0.25 * R), v(s * 1.3 * R, -0.75 * R, -0.15 * R), 0.18 * R, look.hairColor));
      head.add(at(ball(0.16 * R, look.accent), s * 0.88 * R, 0.5 * R, -0.25 * R));
    }
  } else if (look.hair === 'bun') {
    head.add(at(ball(0.4 * R, look.hairColor), 0, 0.95 * R, -0.55 * R));
    if (look.needles) {
      for (const r of [0.6, -0.6]) {
        const needle = part(new THREE.CylinderGeometry(0.025 * R, 0.025 * R, 1.3 * R, 6), 0xd0d4dc, { thick: 0.005 });
        at(needle, 0, 0.95 * R, -0.55 * R).rotation.z = r;
        head.add(needle);
      }
    }
  } else if (look.hair === 'slick') {
    const quiff = at(box(0.6 * R, 0.26 * R, 0.5 * R, look.hairColor, 0.12 * R), 0, 0.98 * R, 0.42 * R);
    quiff.rotation.x = -0.35;
    head.add(quiff);
  } else if (look.hair === 'mohawk') {
    const stubble = dome(1.02 * R, shade(look.hairColor, 0.45), 0.5);
    at(stubble, 0, 0.32 * R, 0).rotation.x = -0.5;
    head.add(stubble);
    for (let i = 0; i < 6; i++) {
      const a = 0.75 - i * 0.42;
      const spike = part(new THREE.ConeGeometry(0.2 * R, (0.95 - Math.abs(i - 2) * 0.1) * R, 10), look.hairColor);
      spike.position.set(0, Math.cos(a) * 1.35 * R, Math.sin(a) * 1.35 * R);
      spike.rotation.x = a;
      head.add(spike);
    }
  }

  // Goggles, pushed up on the forehead.
  if (look.goggles !== undefined) {
    const cy = hatted ? 0.4 : 0;
    const rr = hatted ? 1.1 : 1.02;
    const gy = hatted ? 0.78 : 0.66;
    const gz = Math.sqrt(rr * rr - (gy - cy) * (gy - cy));
    const band = part(new THREE.TorusGeometry(gz * R, 0.07 * R, 6, 26), 0x22252c, { outline: false });
    band.rotation.x = Math.PI / 2;
    head.add(at(band, 0, gy * R, 0));
    const frame = at(box(1.05 * R, 0.4 * R, 0.24 * R, 0x22252c, 0.1 * R), 0, gy * R, (gz - 0.02) * R);
    frame.rotation.x = -0.4;
    const lens = at(box(0.9 * R, 0.27 * R, 0.1 * R, look.goggles, 0.04 * R, false, true), 0, 0, 0.09 * R);
    frame.add(lens);
    head.add(frame);
  }

  // A camera strapped to the head.
  if (look.headCam) {
    const cam = at(box(0.34 * R, 0.28 * R, 0.42 * R, 0x22252c, 0.06 * R), 0, 1.2 * R, 0.2 * R);
    cam.add(at(ball(0.1 * R, 0x7fe3ff, false, true), 0, 0, 0.2 * R));
    cam.add(at(ball(0.035 * R, 0xff2a2a, false, true), 0.1 * R, 0.1 * R, 0.21 * R));
    head.add(cam);
  }

  function setRage(on: boolean): void {
    skinMat.color.set(on ? 0xe2332b : look.skin);
  }

  function setDamage(n: number): void {
    blackEye.visible = n >= 1;
    lid.visible = n >= 1;
    blood.visible = n >= 2;
    bandage.visible = n >= 3;
    teeth[1].visible = n < 4 && !look.gap;
    teeth[2].visible = n < 4;
  }
  setDamage(0);
  return { head, setDamage, setRage };
}

export function buildCharacter(look: Look, ride: Ride): Character {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const boarder = ride === 'board';
  const deck = boarder ? 0.055 : 0.035;
  const b = look.bulk;

  // What they ride.
  if (boarder) {
    root.add(at(box(0.3, 0.05, 1.5, look.gear, 0.022), 0, 0.03, 0));
    for (const s of [1, -1]) {
      const tip = at(box(0.3, 0.05, 0.26, look.gear, 0.022), 0, 0.06, s * 0.84);
      tip.rotation.x = -s * 0.38;
      root.add(tip);
    }
    root.add(at(box(0.31, 0.052, 0.14, look.accent, 0.02, false), 0, 0.031, 0));
  } else {
    for (const s of [1, -1]) {
      root.add(at(box(0.095, 0.03, 1.7, look.gear, 0.013), s * 0.14, 0.018, 0.1));
      const tip = at(box(0.095, 0.03, 0.22, look.gear, 0.013), s * 0.14, 0.055, 1.03);
      tip.rotation.x = -0.42;
      root.add(tip);
    }
  }

  const figure = new THREE.Group();
  figure.scale.setScalar(look.height);
  body.position.y = deck;
  body.add(figure);
  root.add(body);

  // Lower body. A boarder stands sideways on the board, a skier faces downhill.
  const lower = new THREE.Group();
  lower.rotation.y = boarder ? -Math.PI / 2 : 0;
  const sp = boarder ? 0.27 : 0.14;
  for (const s of [1, -1]) {
    lower.add(at(box(0.17, 0.18, 0.32, look.boots, 0.06), s * sp, 0.09, 0.03));
    const knee = v(s * (sp * 0.9 + 0.02), 0.5, 0.1);
    lower.add(limb(v(s * sp, 0.2, 0), knee, 0.085 * Math.sqrt(b), look.pants));
    lower.add(limb(knee, v(s * 0.11 * b, 0.84, -0.02), 0.1 * Math.sqrt(b), look.pants));
  }
  lower.add(at(box(0.36 * b, 0.22, 0.26 * b, look.pants, 0.09), 0, 0.9, -0.02));
  figure.add(lower);

  // Upper body.
  const upper = new THREE.Group();
  upper.rotation.y = boarder ? -1.1 : 0;
  upper.add(at(box(0.48 * b, 0.56, 0.32 * b, look.midriff ? look.skin : look.jacket, 0.13), 0, 1.22, 0));
  upper.add(at(box(0.49 * b, 0.27, 0.33 * b, look.accent, 0.13, false), 0, 1.355, 0));
  upper.add(at(box(0.44 * b, 0.1, 0.3 * b, look.belt ?? shade(look.jacket, 0.8), 0.045), 0, 0.97, 0));
  if (look.tie !== undefined) {
    upper.add(at(box(0.17 * b, 0.3, 0.04, 0xf4f4f6, 0.015, false), 0, 1.37, 0.16 * b));
    upper.add(at(box(0.06, 0.27, 0.04, look.tie, 0.015, false), 0, 1.36, 0.16 * b + 0.012));
  }
  if (look.neckline) upper.add(at(box(0.21 * b, 0.15, 0.04, look.skin, 0.018, false), 0, 1.425, 0.16 * b));
  if (look.pendant !== undefined) upper.add(at(ball(0.05, look.pendant, true, true), 0, 1.3, 0.17 * b + 0.03));
  const arm = look.arms ?? 1;
  for (const s of [1, -1]) {
    const sx = s * (0.24 * b + 0.03);
    const shoulder = v(sx, 1.4, 0);
    const elbow = v(sx + s * 0.13, 1.16, 0.03);
    const hand = v(sx + s * 0.15, 0.98, 0.22);
    upper.add(limb(shoulder, elbow, 0.085 * Math.sqrt(b) * arm, look.jacket));
    upper.add(limb(elbow, hand, 0.075 * Math.sqrt(b) * arm, look.jacket));
    upper.add(at(ball(0.09 * Math.sqrt(b), look.boots), hand.x, hand.y - 0.03, hand.z + 0.03));
    if (!boarder) {
      const tip = v(hand.x + s * 0.1, (0.1 - deck) / look.height, hand.z - 0.75);
      const d = tip.clone().sub(hand);
      const pole = part(new THREE.CylinderGeometry(0.014, 0.014, d.length(), 6), 0x2a2d36, { thick: 0.008 });
      pole.position.copy(hand).addScaledVector(d, 0.5);
      pole.quaternion.setFromUnitVectors(UP, d.clone().normalize());
      upper.add(pole);
      if (look.headCam) upper.add(at(box(0.08, 0.07, 0.1, 0x22252c, 0.02), hand.x, hand.y + 0.13, hand.z - 0.02));
    }
  }
  if (look.scarf !== undefined) {
    const wrap = part(new THREE.TorusGeometry(0.15, 0.065, 8, 20), look.scarf);
    wrap.rotation.x = Math.PI / 2;
    upper.add(at(wrap, 0, 1.5, 0.01));
    const tail = at(box(0.11, 0.3, 0.05, look.scarf, 0.02), 0.1, 1.36, 0.17 * b);
    tail.rotation.z = 0.15;
    upper.add(tail);
  }

  const R = 0.21 * look.head;
  const face = buildHead(look, R);
  at(face.head, 0, 1.49 + R * 0.86, 0.02);
  face.head.rotation.y = boarder ? 0.8 : 0;
  upper.add(face.head);
  figure.add(upper);

  return { root, body, head: face.head, setDamage: face.setDamage, setRage: face.setRage };
}
