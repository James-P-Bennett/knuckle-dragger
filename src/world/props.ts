// The things standing on the mountain: trees, rocks, rails, fences, signs, gates and lifts.

import * as THREE from 'three';
import type { Solid, Terrain } from '../course/build';
import { box, copies, hullOf, inked, ink, merge, paint, painted, place, signTexture, tube } from './kit';
import { comicUnlit, twin } from './comic';
import { putPodium } from './podium';
import { SNOW_INK, SUN, shadowGeometry } from './snow';

const RED = 0xe2232e;
const BLUE = 0x2357d8;
const YELLOW = 0xffc928;
const ORANGE = 0xff6a1a;
const WHITE = 0xf5f9ff;
const STEEL = 0x8792a8;
const WOOD = 0x8a5a34;
const BARK = 0x5b3b22;

const CHUNK = 200; // meters of slope whose props are drawn together

export interface Lod {
  z: number; // middle of the chunk
  near: THREE.Object3D;
  far: THREE.Object3D;
}

function cone(r: number, h: number, sides: number, y: number, color: number, turn = 0): THREE.BufferGeometry {
  return paint(new THREE.ConeGeometry(r, h, sides).rotateY(turn).translate(0, y + h / 2, 0), color);
}

interface TreeKind {
  near: THREE.BufferGeometry;
  hull: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
}

function treeKinds(): TreeKind[] {
  const make = (near: THREE.BufferGeometry[], far: THREE.BufferGeometry[]): TreeKind => {
    const geo = merge(near);
    return { near: geo, hull: hullOf(geo), far: merge(far) };
  };
  return [
    // A full fir with snow on its shoulders.
    make(
      [
        tube(0.34, 0.26, 1.5, 6, 0, -0.3, 0, BARK),
        cone(2.0, 2.6, 8, 0.9, 0x17603f),
        cone(1.55, 2.3, 8, 2.5, 0x1d7449, 0.4),
        cone(1.1, 2.0, 8, 4.0, 0x238654, 0.1),
        cone(0.62, 1.15, 8, 5.0, WHITE, 0.1),
      ],
      [cone(1.9, 5.2, 5, 0.9, 0x1b6c45)],
    ),
    // A narrow one, loaded with snow.
    make(
      [
        tube(0.28, 0.2, 1.5, 6, 0, -0.3, 0, BARK),
        cone(1.45, 2.4, 7, 0.9, 0x1a5f58),
        cone(1.2, 0.95, 7, 2.15, WHITE),
        cone(1.1, 2.3, 7, 2.6, 0x207168, 0.5),
        cone(0.72, 1.9, 7, 4.3, WHITE, 0.5),
      ],
      [cone(1.35, 5.3, 5, 0.9, 0x3c8a82)],
    ),
    // A bare, bent old trunk with a tuft on top.
    make(
      [
        tube(0.36, 0.2, 3.6, 6, 0, -0.3, 0, 0x6a4a33),
        box(1.5, 0.16, 0.16, 0.6, 1.9, 0, 0x6a4a33),
        box(1.1, 0.14, 0.14, -0.5, 2.5, 0.1, 0x6a4a33),
        cone(1.15, 2.1, 7, 3.0, 0x2a7a46),
        cone(0.6, 1.0, 7, 4.25, WHITE),
      ],
      [cone(1.0, 2.4, 5, 3.0, 0x2a7a46), tube(0.3, 0.3, 3.2, 4, 0, 0, 0, 0x6a4a33)],
    ),
  ];
}

const kindOf = (s: Solid, n: number): number => {
  const h = Math.abs(Math.sin(s.x * 12.9898 + s.z * 78.233) * 43758.5453) % 1;
  return h < 0.52 ? 0 : h < 0.92 ? 1 : n - 1;
};

function chunked<T extends { z: number }>(list: T[]): Map<number, T[]> {
  const out = new Map<number, T[]>();
  for (const s of list) {
    const k = Math.floor(s.z / CHUNK);
    const l = out.get(k);
    if (l) l.push(s);
    else out.set(k, [s]);
  }
  return out;
}

const shadowMat = new THREE.MeshBasicMaterial({
  color: 0x5f86cf,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});
twin(shadowMat, () => comicUnlit(shadowMat, { scale: 9, paint: 0.2, ink: SNOW_INK }, 1.6));

/** Flat shadows that lie along the snow, on the side away from the sun. */
function shadows(t: Terrain, list: { x: number; z: number; wide: number; long: number }[]): THREE.InstancedMesh {
  const geo = shadowGeometry();
  const mesh = new THREE.InstancedMesh(geo, shadowMat, list.length);
  const m = new THREE.Matrix4();
  const along = new THREE.Vector3(-SUN.x, 0, -SUN.z).normalize();
  const X = new THREE.Vector3();
  const Y = new THREE.Vector3();
  const Z = new THREE.Vector3();
  list.forEach((s, i) => {
    const cx = s.x + along.x * s.long * 0.8;
    const cz = s.z + along.z * s.long * 0.8;
    const e = 1;
    Y.set(
      t.baseHeight(cx - e, cz) - t.baseHeight(cx + e, cz),
      2 * e,
      t.baseHeight(cx, cz - e) - t.baseHeight(cx, cz + e),
    ).normalize();
    X.copy(along).addScaledVector(Y, -along.dot(Y)).normalize();
    Z.crossVectors(X, Y).normalize();
    m.makeBasis(X.multiplyScalar(s.long), Y, Z.multiplyScalar(s.wide));
    m.setPosition(cx, t.baseHeight(cx, cz) + 0.06, cz);
    mesh.setMatrixAt(i, m);
  });
  mesh.computeBoundingSphere();
  mesh.renderOrder = 1;
  return mesh;
}

export function buildForest(t: Terrain): { group: THREE.Group; lods: Lod[] } {
  const group = new THREE.Group();
  const lods: Lod[] = [];
  const kinds = treeKinds();
  for (const [key, list] of chunked(t.trees)) {
    const near = new THREE.Group();
    const far = new THREE.Group();
    const at: THREE.Matrix4[][] = kinds.map(() => []);
    for (const s of list) {
      const yaw = (s.x * 7.3 + s.z * 3.1) % 6.28;
      at[kindOf(s, kinds.length)].push(place(s.x, t.baseHeight(s.x, s.z) - 0.25, s.z, yaw, s.size));
    }
    kinds.forEach((k, i) => {
      near.add(copies(k.near, at[i], 0.07, k.hull));
      far.add(copies(k.far, at[i], 0));
    });
    near.add(shadows(t, list.map((s) => ({ x: s.x, z: s.z, wide: 1.5 * s.size, long: 1.9 * s.size }))));
    far.visible = false;
    group.add(near, far);
    lods.push({ z: (key + 0.5) * CHUNK, near, far });
  }
  return { group, lods };
}

export function buildRocks(t: Terrain): THREE.Group {
  const group = new THREE.Group();
  const stone = new THREE.DodecahedronGeometry(1, 0);
  const geo = merge([
    paint(stone.clone().scale(1.05, 0.95, 1), 0x6d7489),
    paint(stone.clone().scale(0.6, 0.55, 0.65).translate(0.75, -0.2, 0.45), 0x5c6378),
    // A cap of snow.
    paint(stone.clone().scale(0.82, 0.4, 0.78).translate(-0.05, 0.72, -0.03), WHITE),
  ]);
  const hull = hullOf(geo);
  for (const list of chunked(t.rocks).values()) {
    const at = list.map((s) => place(s.x, t.baseHeight(s.x, s.z) + s.radius * 0.12, s.z, (s.x * 5.1) % 6.28, s.radius));
    group.add(copies(geo, at, 0.05, hull));
    group.add(shadows(t, list.map((s) => ({ x: s.x, z: s.z, wide: s.radius * 1.1, long: s.radius * 1.4 }))));
  }
  return group;
}

/** Sweep a flat profile along a line of points. */
function sweep(points: THREE.Vector3[], w: number, h: number, color: number, drop = 0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const d = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const eye = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i];
    const b = points[i + 1];
    d.subVectors(b, a);
    const g = new THREE.BoxGeometry(w, h, d.length() + 0.02);
    m.lookAt(eye, d, up);
    g.applyMatrix4(m);
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2 - h / 2 - drop, (a.z + b.z) / 2);
    parts.push(paint(g, color));
  }
  return merge(parts);
}

export function buildRails(t: Terrain): THREE.Group {
  const group = new THREE.Group();
  t.rails.forEach((rail, n) => {
    const pts = rail.points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    const parts: THREE.BufferGeometry[] = [];
    const post = (p: THREE.Vector3, w: number, color: number): void => {
      const y = t.baseHeight(p.x, p.z) - 0.4;
      parts.push(box(w, p.y - y - 0.06, w, p.x, (p.y + y) / 2 - 0.05, p.z, color));
    };
    if (rail.kind === 'rail') {
      const color = [RED, YELLOW, BLUE][n % 3];
      parts.push(sweep(pts, 0.16, 0.14, color));
      for (let i = 0; i < pts.length; i += 3) post(pts[i], 0.12, STEEL);
      post(pts[pts.length - 1], 0.12, STEEL);
    } else if (rail.kind === 'box') {
      parts.push(sweep(pts, 1.1, 0.1, WHITE), sweep(pts, 0.95, 0.9, n % 2 ? BLUE : ORANGE, 0.1));
    } else {
      const g = new THREE.CatmullRomCurve3(pts);
      parts.push(paint(new THREE.TubeGeometry(g, pts.length * 2, 0.34, 8).translate(0, -0.34, 0), WOOD));
      const a = pts[0], b = pts[pts.length - 1];
      for (const p of [a, b]) {
        parts.push(paint(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 8).rotateX(Math.PI / 2).translate(p.x, p.y - 0.34, p.z), 0xd9a66b));
      }
      for (let i = 1; i < pts.length; i += 4) post(pts[i], 0.3, BARK);
    }
    group.add(inked(merge(parts), 0.035));
  });
  return group;
}

/** Edge markers all the way down, and netting where the course says so. */
export function buildFences(t: Terrain): THREE.Group {
  const group = new THREE.Group();
  const marker = merge([tube(0.07, 0.07, 1.7, 5, 0, -0.3, 0, WHITE), box(0.16, 0.42, 0.16, 0, 1.5, 0, RED)]);
  const list: { z: number; x: number }[] = [];
  for (let z = 20; z < t.finishZ; z += 24) for (const s of [-1, 1]) list.push({ z, x: t.centerX(z) + s * (t.halfWidth(z) + 1) });
  for (const l of chunked(list).values()) group.add(copies(marker, l.map((p) => place(p.x, t.baseHeight(p.x, p.z), p.z)), 0.03));

  for (const f of t.course.fences) {
    for (let from = f.from; from < f.to; from += CHUNK) {
      const to = Math.min(f.to, from + CHUNK);
      const pts: THREE.Vector3[] = [];
      for (let z = from; z <= to + 0.01; z += 5) {
        const x = t.centerX(z) + f.side * (t.halfWidth(z) + 2.5);
        pts.push(new THREE.Vector3(x, t.baseHeight(x, z), z));
      }
      const up = (h: number): THREE.Vector3[] => pts.map((p) => new THREE.Vector3(p.x, p.y + h, p.z));
      const parts = pts.map((p) => tube(0.07, 0.07, 1.75, 5, p.x, p.y - 0.3, p.z, 0x3a4257));
      // Two solid bands read better at speed than a net would.
      parts.push(sweep(up(1.3), 0.06, 0.32, ORANGE), sweep(up(0.75), 0.06, 0.32, ORANGE));
      group.add(inked(merge(parts), 0.03));
    }
  }
  return group;
}

/** An arch over the course with words on both faces. */
function arch(t: Terrain, z: number, half: number, tall: number, text: string, color: number, css: string): THREE.Group {
  const g = new THREE.Group();
  const cx = t.centerX(z);
  const base = t.baseHeight(cx, z);
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const y = t.baseHeight(cx + s * half, z) - base;
    parts.push(box(1.3, tall - y + 1.5, 1.3, s * half, (tall + y - 1) / 2, 0, color));
    parts.push(box(2, 1.1, 2, s * half, y + 0.4, 0, 0x20242f));
  }
  parts.push(box(half * 2 + 1.3, 2.6, 1, 0, tall, 0, color));
  g.add(inked(merge(parts), 0.07));
  // The sign grows with the arch, so it can be read from the same distance up the slope.
  const h = Math.max(2.2, Math.min(5, half * 0.16));
  const w = h * text.length * 0.8;
  const face = new THREE.MeshBasicMaterial({ map: signTexture(text, css, '#ffffff', w / h) });
  const plate = new THREE.PlaneGeometry(w, h);
  const board = inked(box(w + 0.5, h + 0.5, 1.04, 0, tall + (h - 2.2) / 2, 0, color), 0.07);
  g.add(board);
  const front = new THREE.Mesh(plate, face);
  // Riders come from uphill, so the front faces up the slope.
  front.rotation.y = Math.PI;
  front.position.set(0, tall + (h - 2.2) / 2, -0.56);
  const back = new THREE.Mesh(plate, face);
  back.position.set(0, tall + (h - 2.2) / 2, 0.56);
  g.add(front, back);
  g.position.set(cx, base, z);
  return g;
}

export function buildGates(t: Terrain): THREE.Group {
  const group = new THREE.Group();
  const { course } = t;
  // The start: the arch, and eight lanes painted on the snow.
  group.add(arch(t, 12, 17, 8, course.name.toUpperCase(), RED, '#e2232e'));
  const stall: THREE.BufferGeometry[] = [];
  const s0 = t.startSlots[0];
  const gap = course.slotSpacing;
  for (let i = 0; i <= t.startSlots.length; i++) {
    const x = s0.x + (i - 0.5) * gap;
    const pts: THREE.Vector3[] = [];
    for (let z = s0.z - 5; z <= s0.z + 5; z++) pts.push(new THREE.Vector3(x, t.baseHeight(x, z) + 0.05, z));
    stall.push(sweep(pts, 0.28, 0.06, i % 2 ? BLUE : RED));
  }
  group.add(new THREE.Mesh(merge(stall), painted));

  for (const c of t.checkpoints) {
    group.add(arch(t, c.z, t.halfWidth(c.z) + 2, 9.5, c.name.toUpperCase(), BLUE, '#2357d8'));
  }

  // The finish: a wide arch, a checkered line, and stands for the crowd.
  const z = t.finishZ;
  group.add(arch(t, z, t.halfWidth(z) + 1, 11, 'FINISH', RED, '#e2232e'));
  const tiles: THREE.BufferGeometry[] = [];
  const half = t.halfWidth(z);
  for (let r = 0; r < 3; r++) {
    for (let x = -half, i = 0; x < half; x += 2, i++) {
      const wx = t.centerX(z) + x + 1;
      const wz = z + r * 2;
      const tile = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2 + Math.atan((t.baseHeight(wx, wz - 1) - t.baseHeight(wx, wz + 1)) / 2));
      tiles.push(paint(tile.translate(wx, t.baseHeight(wx, wz) + 0.05, wz), (i + r) % 2 ? 0x15151d : WHITE));
    }
  }
  group.add(new THREE.Mesh(merge(tiles), painted));
  for (const side of [-1, 1]) {
    const parts: THREE.BufferGeometry[] = [];
    const bx = t.centerX(z + 50) + side * (half + 14);
    const by = t.baseHeight(bx - side * 8, z + 50) - 0.5;
    for (let r = 0; r < 5; r++) {
      parts.push(box(2.2, 1.1 + r * 1.1, 54, bx + side * r * 2.2, by + (1.1 + r * 1.1) / 2, z + 50, r % 2 ? 0x3b4a78 : 0x55669c));
    }
    group.add(inked(merge(parts), 0.06));
  }
  const steps = putPodium(t, true, (geo) => inked(geo, 0.04));
  if (steps) group.add(steps);
  return group;
}

/** Arrow boards on the outside of the hard bends, and flags at each ramp lip. */
export function buildSigns(t: Terrain): THREE.Group {
  const group = new THREE.Group();
  const flag = merge([tube(0.08, 0.08, 3.2, 5, 0, -0.3, 0, WHITE), box(0.08, 0.8, 1.2, 0, 2.5, 0.6, ORANGE)]);
  const flags: { z: number; at: THREE.Matrix4 }[] = [];
  for (const k of t.kickers) {
    const z = k.z + k.length;
    for (const s of [-1, 1]) {
      const x = t.centerX(z) + k.x + s * (k.halfWidth + 3.4);
      flags.push({ z, at: place(x, t.baseHeight(x, z), z) });
    }
  }
  for (const l of chunked(flags).values()) group.add(copies(flag, l.map((f) => f.at), 0.03));

  const arrow = (dir: number): THREE.BufferGeometry => {
    const shape = new THREE.Shape();
    const p: [number, number][] = [[-0.5, -0.8], [0.1, -0.8], [0.8, 0], [0.1, 0.8], [-0.5, 0.8], [0.2, 0]];
    p.forEach(([x, y], i) => (i ? shape.lineTo(x * dir, y) : shape.moveTo(x * dir, y)));
    const face = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false }).translate(0, 2, -0.2);
    return merge([
      box(2.3, 2.1, 0.14, 0, 2, 0, YELLOW),
      paint(face, 0x15151d),
      box(0.14, 1.6, 0.14, -0.8, 0.4, 0.05, STEEL),
      box(0.14, 1.6, 0.14, 0.8, 0.4, 0.05, STEEL),
    ]);
  };
  const left: THREE.Matrix4[] = [];
  const right: THREE.Matrix4[] = [];
  for (let z = 860; z < t.course.length - 500; z += 20) {
    const bend = t.centerSlope(z + 12) - t.centerSlope(z - 12);
    if (Math.abs(bend) < 0.2) continue;
    const s = -Math.sign(bend); // the outside of the bend
    const x = t.centerX(z) + s * (t.halfWidth(z) + 5);
    (bend > 0 ? right : left).push(place(x, t.baseHeight(x, z), z, s * 0.5));
  }
  group.add(copies(arrow(1), right, 0.035), copies(arrow(-1), left, 0.035));
  return group;
}

/** Chair lifts beside the course. Returns a function that keeps the chairs moving. */
export function buildLifts(t: Terrain): { group: THREE.Group; update(time: number): void } {
  const group = new THREE.Group();
  const tower = merge([
    tube(0.55, 0.4, 13, 8, 0, -1, 0, STEEL),
    box(6.4, 0.5, 0.6, 0, 12, 0, 0x4b566e),
    box(0.5, 0.35, 1.6, -2.9, 12.4, 0, YELLOW),
    box(0.5, 0.35, 1.6, 2.9, 12.4, 0, YELLOW),
  ]);
  const towerHull = hullOf(tower);
  for (const l of chunked(t.towers).values()) group.add(copies(tower, l.map((s) => place(s.x, t.baseHeight(s.x, s.z), s.z)), 0.06, towerHull));

  const chair = merge([
    box(0.1, 2.3, 0.1, 0, -1.15, 0, 0x3a4257),
    box(2, 0.12, 0.7, 0, -2.5, 0, RED),
    box(2, 0.8, 0.1, 0, -2.1, 0.35, RED),
  ]);
  const hull = hullOf(chair);
  const runs: { line: THREE.Vector3[]; total: number; body: THREE.InstancedMesh; edge: THREE.InstancedMesh; n: number }[] = [];
  for (const l of t.course.lifts) {
    const own = t.towers.filter((s) => s.z >= l.from - 1 && s.z <= l.to + 1);
    for (const s of [-1, 1]) {
      const line: THREE.Vector3[] = [];
      for (let i = 0; i + 1 < own.length; i++) {
        const a = own[i], b = own[i + 1];
        const ya = t.baseHeight(a.x, a.z) + 12.6;
        const yb = t.baseHeight(b.x, b.z) + 12.6;
        for (let k = 0; k < 8; k++) {
          const f = k / 8;
          line.push(new THREE.Vector3(a.x + (b.x - a.x) * f + s * 2.9, ya + (yb - ya) * f - 8 * f * (1 - f), a.z + (b.z - a.z) * f));
        }
      }
      const e = own[own.length - 1];
      line.push(new THREE.Vector3(e.x + s * 2.9, t.baseHeight(e.x, e.z) + 12.6, e.z));
      const cable = new THREE.Mesh(sweep(line, 0.09, 0.09, 0x15151d), painted);
      group.add(cable);
      const total = e.z - own[0].z;
      const n = Math.floor(total / 26);
      const body = new THREE.InstancedMesh(chair, painted, n);
      const edge = new THREE.InstancedMesh(hull, ink(0.035), n);
      if (s > 0) line.reverse();
      body.userData.moves = edge.userData.moves = true;
      runs.push({ line, total, body, edge, n });
      group.add(body, edge);
    }
  }
  const m = new THREE.Matrix4();
  const update = (time: number): void => {
    for (const r of runs) {
      const segs = r.line.length - 1;
      for (let i = 0; i < r.n; i++) {
        const f = ((i / r.n + (time * 3) / r.total) % 1) * segs;
        const a = r.line[Math.floor(f)];
        const b = r.line[Math.min(segs, Math.floor(f) + 1)];
        const k = f - Math.floor(f);
        m.makeTranslation(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
        r.body.setMatrixAt(i, m);
        r.edge.setMatrixAt(i, m);
      }
      r.body.instanceMatrix.needsUpdate = true;
      r.edge.instanceMatrix.needsUpdate = true;
    }
  };
  update(0);
  for (const r of runs) {
    r.body.computeBoundingSphere();
    r.edge.computeBoundingSphere();
  }
  return { group, update };
}
