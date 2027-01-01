// Shared helpers for building scenery: painted shapes, many copies of one shape, ink outlines.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { part, toon } from '../art/toon';
import { comicInk, comicPaint, twin } from './comic';

/** One solid color over a whole shape, stored in the shape, so many colors share one material. */
export function paint(geo: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = c.r;
    a[i * 3 + 1] = c.g;
    a[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  return mergeGeometries(parts)!;
}

/** The same shape with its corners welded, so an outline grown from it has no gaps. */
export function hullOf(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const bare = new THREE.BufferGeometry();
  bare.setAttribute('position', geo.attributes.position.clone());
  if (geo.index) bare.setIndex(geo.index.clone());
  const g = mergeVertices(bare, 1e-3);
  g.computeVertexNormals();
  return g;
}

/** The cast's ink material, borrowed through the public part builder. */
const inks = new Map<number, THREE.Material>();
const speck = new THREE.BufferGeometry();
export function ink(thick: number): THREE.Material {
  let m = inks.get(thick);
  if (!m) {
    m = (part(speck, 0xffffff, { thick }).children[0] as THREE.Mesh).material as THREE.Material;
    inks.set(thick, m);
    twin(m, () => comicInk(thick));
  }
  return m;
}

/** Toon shading that takes its colors from the shape. */
export const painted = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon(0xffffff).gradientMap });
twin(painted, () => comicPaint(painted.gradientMap, { scale: 6 }, 0.75));

/** A painted shape with its outline, as one object. */
export function inked(geo: THREE.BufferGeometry, thick = 0.05): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, painted), new THREE.Mesh(hullOf(geo), ink(thick)));
  return g;
}

/** Many copies of a painted shape, with outlines unless thick is 0. */
export function copies(geo: THREE.BufferGeometry, at: THREE.Matrix4[], thick = 0.05, hull?: THREE.BufferGeometry): THREE.Group {
  const g = new THREE.Group();
  if (at.length === 0) return g;
  const meshes: THREE.InstancedMesh[] = [new THREE.InstancedMesh(geo, painted, at.length)];
  if (thick > 0) meshes.push(new THREE.InstancedMesh(hull ?? hullOf(geo), ink(thick), at.length));
  for (const m of meshes) {
    at.forEach((t, i) => m.setMatrixAt(i, t));
    m.computeBoundingSphere();
    g.add(m);
  }
  return g;
}

export function box(w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry {
  return paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
}

export function tube(r0: number, r1: number, h: number, sides: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry {
  return paint(new THREE.CylinderGeometry(r1, r0, h, sides).translate(x, y + h / 2, z), color);
}

const pos = new THREE.Vector3();
const quat = new THREE.Quaternion();
const scl = new THREE.Vector3();
const eul = new THREE.Euler();
export function place(x: number, y: number, z: number, yaw = 0, size = 1, sizeY = size): THREE.Matrix4 {
  return new THREE.Matrix4().compose(pos.set(x, y, z), quat.setFromEuler(eul.set(0, yaw, 0)), scl.set(size, sizeY, size));
}

/** A sign face with words on it. */
export function signTexture(text: string, back: string, front: string, aspect: number): THREE.Texture {
  const c = document.createElement('canvas');
  c.height = 128;
  c.width = Math.round(128 * aspect);
  const g = c.getContext('2d')!;
  g.fillStyle = back;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = front;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let px = 92;
  const font = (): string => `900 ${px}px system-ui, sans-serif`;
  g.font = font();
  while (g.measureText(text).width > c.width * 0.9 && px > 20) {
    px -= 4;
    g.font = font();
  }
  g.fillText(text, c.width / 2, c.height / 2 + 5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
