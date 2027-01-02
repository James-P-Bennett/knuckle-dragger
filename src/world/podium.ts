// The three steps past the finish. Where they stand, and where a camera fits, is in TERRAIN.podium.

import * as THREE from 'three';
import type { Terrain } from '../course/build';
import { PODIUM } from '../course/build';
import { box, merge, paint, signTexture, tube } from './kit';

const WHITE = 0xf4f8ff;
const DARK = 0x15151d;
const TOPS = [0xffc928, 0xc3ccd9, 0xd08a4a]; // gold, silver, bronze

/** The steps in parts, so each course can draw them with its own pen. Origin at the foot of the middle step. */
export function podiumParts(t: Terrain, wall: boolean): { solid: THREE.BufferGeometry; faces: THREE.Mesh[] } | null {
  const p = t.podium;
  if (!p) return null;
  const { width, depth } = PODIUM;
  const parts: THREE.BufferGeometry[] = [];
  const faces: THREE.Mesh[] = [];
  const sign = (text: string, css: string, front: string, w: number, h: number, x: number, y: number, z: number): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTexture(text, css, front, w / h) }));
    m.rotation.y = Math.PI; // toward the riders and the camera
    m.position.set(x, y, z);
    faces.push(m);
  };
  const foot = t.baseHeight(p.x, p.z - depth / 2) - p.y; // the snow along the front
  p.steps.forEach((s, i) => {
    const x = s.x - p.x;
    const tall = s.y - p.y;
    parts.push(box(width - 0.04, tall + 2, depth, x, (tall - 2) / 2, 0, i === 0 ? 0xd8262f : 0x1d3f9e));
    parts.push(box(width + 0.06, 0.1, depth + 0.12, x, tall - 0.05, 0, TOPS[i]));
    // A lip of snow along the foot hides where the steps meet the ground.
    parts.push(paint(new THREE.SphereGeometry(1, 10, 5, 0, 6.3, 0, 1.6).scale(width * 0.62, 0.14, 0.5).translate(x, foot, -depth / 2), WHITE));
    const size = Math.min((tall - foot) * 0.66, 1);
    sign(String(s.place), i === 0 ? '#d8262f' : '#1d3f9e', '#ffffff', size, size, x, (tall + foot + 0.1) / 2, -depth / 2 - 0.02);
  });
  // A flag on each side, clear of the riders.
  for (const e of [-1, 1]) {
    const x = e * (width * 1.5 + 1.6);
    parts.push(tube(0.07, 0.05, 6.4, 6, x, -0.8, 0.6, DARK), box(1.1, 2.6, 0.06, x + e * 0.6, 4, 0.6, e > 0 ? 0xffc928 : 0xd8262f));
  }
  if (wall) {
    const z = depth / 2 + 2.2;
    parts.push(box(13, 6.4, 0.3, 0, 3.6, z, 0x1d3f9e), box(13.4, 0.3, 0.5, 0, 6.9, z, WHITE));
    for (const e of [-1, 1]) parts.push(box(0.4, 9, 0.4, e * 6.5, 2.6, z, DARK));
    sign(t.course.name.toUpperCase(), '#1d3f9e', '#ffffff', 11.6, 2.4, 0, 5.4, z - 0.17);
  }
  return { solid: merge(parts), faces };
}

export function putPodium(t: Terrain, wall: boolean, draw: (geo: THREE.BufferGeometry) => THREE.Group): THREE.Group | null {
  const made = podiumParts(t, wall);
  if (!made) return null;
  const g = draw(made.solid);
  g.add(...made.faces);
  g.position.set(t.podium!.x, t.podium!.y, t.podium!.z);
  return g;
}
