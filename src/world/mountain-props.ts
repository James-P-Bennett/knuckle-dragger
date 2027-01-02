// What stands on a mountain course: scanned rock along the walls, tall trees in groves, ramps built
// of timber, steel rails, fallen trees, ice, flags and banners.

import * as THREE from 'three';
import type { Terrain } from '../course/build';
import type { Kicker } from '../course/format';
import type { Rail } from '../sim/rails';
import { toon } from '../art/toon';
import { comicInk, comicPaint } from './comic';
import { box, hullOf, merge, paint, place, signTexture, tube } from './kit';
import { ScanLook, comicScan, loadScan } from './models';
import { Sheet } from './mountain-snow';

const WHITE = 0xf4f8ff;
const TIMBER = 0x9a6a3f;
const TIMBER_DARK = 0x6d4628;
const STEEL = 0x77829a;
const DARK = 0x2a3040;
const ORANGE = 0xff6a1a;
const RED = 0xd8262f;
const YELLOW = 0xffc928;
const BARK = 0x5d4331;
const ICE = 0x8fd0f2;

const CHUNK = 160;
const CRISP = 70; // meters in which scanned rock is drawn with every corner
const TREES = 270; // the same for trees

export const pen = comicPaint(toon(0xffffff).gradientMap, { scale: 2 }, 0.45);
const inkOf = new Map<string, THREE.Material>();
export const ink = (thick: number, shell = false): THREE.Material => {
  const key = `${thick} ${shell}`;
  let m = inkOf.get(key);
  if (!m) inkOf.set(key, (m = comicInk(thick, shell)));
  return m;
};

export function drawn(geo: THREE.BufferGeometry, thick = 0.02): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, pen));
  if (thick > 0) g.add(new THREE.Mesh(hullOf(geo), ink(thick)));
  return g;
}

export function many(geo: THREE.BufferGeometry, mat: THREE.Material, hull: THREE.BufferGeometry | null, thick: number, at: THREE.Matrix4[], shell = false): THREE.Group {
  const g = new THREE.Group();
  if (!at.length) return g;
  const meshes = [new THREE.InstancedMesh(geo, mat, at.length)];
  if (hull) meshes.push(new THREE.InstancedMesh(hull, ink(thick, shell), at.length));
  for (const m of meshes) {
    at.forEach((t, i) => m.setMatrixAt(i, t));
    m.computeBoundingSphere();
    g.add(m);
  }
  return g;
}

/** One thing drawn two ways: with every corner up to this many meters away, and plainly past that. */
export function twoWays(crisp: THREE.Object3D, plain: THREE.Object3D, within: number): THREE.Group {
  const g = new THREE.Group();
  g.add(crisp, plain);
  g.userData.within = within;
  return g;
}

export function byChunk<T>(list: T[], z: (t: T) => number, chunk = CHUNK): T[][] {
  const out = new Map<number, T[]>();
  for (const s of list) {
    const k = Math.floor(z(s) / chunk);
    out.set(k, [...(out.get(k) ?? []), s]);
  }
  return [...out.values()];
}

/** The same unevenness every time. */
export const jig = (a: number, b = 0): number => {
  const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

// ---------- trees ----------

/** A tall conifer: a long bare trunk, then tier on tier of drooping branches with snow lying on them. */
function conifer(seed: number, tiers: number, wide: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const tri = (a: number[], b: number[], d: number[], color: number): void => {
    pos.push(...a, ...b, ...d);
    c.set(color);
    for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b);
  };
  const green = [0x16463c, 0x1b5344, 0x21604b];
  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1);
    const y = 1.15 + t * 4.35;
    const r = wide * (1 - t * 0.86) * (0.85 + 0.3 * jig(seed, k));
    const n = 9 - Math.floor(t * 4);
    const turn = jig(seed + 3, k) * 6.28;
    const top = [0, y + 0.62 + 0.2 * (1 - t), 0];
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * 6.283;
      const step = 6.283 / n;
      const reach = r * (0.72 + 0.5 * jig(seed + i, k + 9));
      const droop = y - reach * 0.42;
      const tip = [Math.cos(a) * reach, droop, Math.sin(a) * reach];
      const l = [Math.cos(a - step * 0.5) * r * 0.42, y + 0.05, Math.sin(a - step * 0.5) * r * 0.42];
      const q = [Math.cos(a + step * 0.5) * r * 0.42, y + 0.05, Math.sin(a + step * 0.5) * r * 0.42];
      const under = [0, y - 0.12, 0];
      const g = green[(i + k) % 3];
      tri(top, q, l, WHITE);
      // Snow lies on the upper half of a bough, and the tip hangs out from under it.
      const ml = l.map((v, j) => v + (tip[j] - v) * 0.5 + (j === 1 ? 0.03 : 0));
      const mq = q.map((v, j) => v + (tip[j] - v) * 0.5 + (j === 1 ? 0.03 : 0));
      tri(l, q, ml, jig(seed + i, k) > 0.25 ? WHITE : g);
      tri(q, mq, ml, jig(seed + i, k) > 0.45 ? 0xdbe8fb : g);
      tri(ml, mq, tip, g);
      tri(l, tip, under, 0x0f332f);
      tri(tip, q, under, 0x0f332f);
    }
  }
  const boughs = new THREE.BufferGeometry();
  boughs.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  boughs.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  boughs.computeVertexNormals();
  const parts = [boughs, tube(0.15, 0.03, 5.9, 7, 0, -0.35, 0, BARK)];
  // Dead stubs on the bare part of the trunk.
  for (let i = 0; i < 4; i++) {
    const stub = new THREE.CylinderGeometry(0.008, 0.022, 0.5, 4).rotateZ(1.25).translate(0.3, 0.45 + i * 0.16, 0).rotateY(jig(seed, i) * 6.28);
    parts.push(paint(stub, BARK));
  }
  return merge(parts);
}

export function buildGroves(t: Terrain): THREE.Group {
  const group = new THREE.Group();
  const kinds = [conifer(1, 9, 1.45), conifer(5, 11, 1.15), conifer(8, 8, 1.6)].map((geo) => ({ geo, hull: hullOf(geo) }));
  const plain = merge([
    paint(new THREE.ConeGeometry(1.3, 2.9, 6).translate(0, 2.3, 0), 0x3a6a68),
    paint(new THREE.ConeGeometry(0.8, 2.6, 6).translate(0, 4.5, 0), 0xa9c3dc),
  ]);
  for (const list of byChunk(t.trees, (s) => s.z, CHUNK / 2)) {
    const at: THREE.Matrix4[][] = kinds.map(() => []);
    for (const s of list) at[Math.floor(jig(s.x, s.z) * kinds.length)].push(place(s.x, t.baseHeight(s.x, s.z) - 0.3, s.z, jig(s.z, s.x) * 6.28, s.size));
    const near = new THREE.Group();
    kinds.forEach((k, i) => near.add(many(k.geo, pen, k.hull, 0.012, at[i])));
    group.add(twoWays(near, many(plain, pen, null, 0, at.flat()), TREES));
  }
  return group;
}

// ---------- scanned rock ----------

interface Placing {
  at: THREE.Matrix4;
  z: number;
}

const ROCK: ScanLook = { tint: 0x8088a0, tintAmount: 0.92, flatten: 0.9, snow: 0.45, scale: 7, hatch: 0.8 };

/** Turned so its face looks along (fx, fz), with its foot at y. */
function facing(x: number, y: number, z: number, fx: number, fz: number, s: number, tall = s): THREE.Matrix4 {
  return place(x, y, z, Math.atan2(fx, fz), s, tall);
}

/**
 * Scans along every wall and cliff, overlapped so the same rock is hard to pick out twice.
 * They load after the course is already rideable, and are put in as they arrive.
 */
export async function buildCrags(t: Terrain, add: (g: THREE.Group) => void): Promise<void> {
  const names = ['namaqualand_cliff_02', 'rock_face_01', 'rock_face_02'];
  const width = [20, 7, 4.9];
  const tall = [6.6, 5.6, 4.7];
  const sets: Placing[][] = names.map(() => []);
  const put = (kind: number, x: number, y: number, z: number, fx: number, fz: number, s: number, h = s): void => {
    sets[kind].push({ at: facing(x, y, z, fx, fz, s, h), z });
  };
  // A ridge is seen from behind as well. Without an outline the open back of a scan stays invisible.
  const ridge: Placing[] = [];
  const lone = (x: number, y: number, z: number, fx: number, fz: number, s: number): void => void ridge.push({ at: facing(x, y, z, fx, fz, s), z });
  // A wall that starts sheer turns its end to the riders.
  for (const w of (t.course.walls ?? []).filter((q) => q.sheer)) {
    for (let d = 5, i = 0; d < 75; i++) {
      const size = 2 * (0.85 + 0.35 * jig(i, 71));
      const x = t.centerX(w.from) + w.side * (t.halfWidth(w.from) + w.out + d);
      const top = Math.min(...[-9, 0, 9].map((q) => t.baseHeight(x + q, w.from + 4)));
      const foot = t.baseHeight(x, w.from - 1);
      for (let y = top - 1.5 - tall[0] * size, r = 0; y > foot - tall[0] * size; y -= tall[0] * size * 0.78, r++) put(jig(i, r + 80) < 0.8 ? 0 : 1, x, y, w.from + 0.6 - r * 0.15, (jig(i, r + 9) - 0.5) * 0.5, -1, size);
      d += width[0] * size * 0.48;
    }
  }
  (t.course.walls ?? []).forEach((w, n) => {
    for (let z = w.from + 8, i = 0; z < w.to - 6; i++) {
      const at = (d: number, q = z): number => t.centerX(q) + w.side * (t.halfWidth(q) + w.out + d);
      const foot = t.baseHeight(at(-1.5), z);
      const high = t.baseHeight(at(6), z) - foot;
      const pick = jig(i, n + 1);
      // The last pieces of a wall are seen from behind too.
      const end = z < w.from + 30 || z > w.to - 40;
      const kind = end || pick < 0.66 ? 0 : pick < 0.84 ? 1 : 2;
      const s = (kind === 0 ? 1.5 : kind === 1 ? 2.6 : 3.4) * (0.85 + 0.45 * jig(i, n + 5));
      if (high > 4) {
        const level = tall[kind] * s * 0.82;
        const turn = (jig(i, n + 7) - 0.5) * 0.5;
        const whole = tall[kind] * s * 1.12;
        // Enough rows to reach the top, spaced so the last one ends just over the edge.
        const rows = Math.max(1, Math.ceil((high + 2 - whole) / level) + 1);
        for (let r = 0; r < rows; r++) {
          const y = rows === 1 ? Math.min(-1, high + 1 - whole) : -1 + ((high + 2 - whole) * r) / (rows - 1);
          const q = z + (jig(i, r + 20) - 0.5) * 7;
          const x = at(1.2 + r * 0.6 + jig(i, r) * 1.2, q);
          if (end) lone(x, foot + y, q, -w.side, turn, s * 1.06);
          else put(kind, x, foot + y, q, -w.side, turn, s, s * 1.12);
        }
      }
      z += Math.max(5, width[kind] * s * 0.5);
    }
  });
  for (const c of t.course.cliffs ?? []) {
    for (let e = 1; e < c.edge.length; e++) {
      const a = c.edge[e - 1];
      const b = c.edge[e];
      const long = Math.hypot(b.x - a.x, b.z - a.z);
      const nx = -(b.z - a.z) / long;
      const nz = (b.x - a.x) / long;
      for (let d = 3, i = 0; d < long + (c.side ?? 6) * 0.9; i++) {
        let s = Math.min(1.5, c.drop / 7) * (0.85 + 0.3 * jig(i, c.drop));
        const z = a.z + ((b.z - a.z) * d) / long + nz * 0.6;
        const x = t.centerX(z) + a.x + ((b.x - a.x) * d) / long + nx * 0.6;
        const low = t.baseHeight(x + nx * 3, z + nz * 3);
        // Never above the lip, where somebody is about to land or grind. The top row ends right under it.
        const high = t.baseHeight(x - nx * 2.5, z - nz * 2.5) - low;
        // Smaller and smaller where the drop runs out into the slope beside it.
        s = Math.max(0.3, Math.min(s, high / tall[0], (long + (c.side ?? 6) + 1 - d) / 8));
        // Under a cornice they stay well down, or they poke through the snow.
        const span = high - (c.cornice ? 1.9 : 0.25) - tall[0] * s;
        const rows = Math.max(1, Math.ceil((span + 1.5) / (tall[0] * s * 0.7)) + 1);
        for (let r = 0; r < rows && span > -1.5; r++) {
          const y = rows === 1 ? span : -1.5 + ((span + 1.5) * r) / (rows - 1);
          // A lip that runs down the hill is ridden along, close enough to look behind the rock.
          const set = Math.abs(nx) > Math.abs(nz) ? lone : (...v: [number, number, number, number, number, number]): void => put(0, ...v);
          set(x - nx * (0.8 * s + 0.3 * r), low + y, z - nz * (0.8 * s + 0.3 * r), nx + (jig(i, r) - 0.5) * 0.3, nz, s);
        }
        d += width[0] * s * 0.5;
      }
    }
  }
  for (const s of t.course.spines ?? []) {
    const from = s.path[0].z;
    const to = s.path[s.path.length - 1].z;
    for (let z = from + 6, i = 0; z < to - 4; i++) {
      const near = s.path.reduce((a, b) => (Math.abs(b.z - z) < Math.abs(a.z - z) ? b : a));
      const size = 1.15 * (0.85 + 0.4 * jig(i, 31));
      for (const side of [-1, 1]) {
        // Walk in from outside until the rock starts.
        let d = s.halfWidth + 3;
        const x = (q: number): number => t.centerX(z) + near.x + side * q;
        const foot = t.baseHeight(x(d + 1), z);
        while (d > 0 && t.baseHeight(x(d - 0.4), z) - t.baseHeight(x(d), z) < 1) d -= 0.4;
        const high = t.baseHeight(x(0), z) - foot;
        const whole = tall[0] * size;
        const rows = Math.max(1, Math.ceil((high + 2.5 - whole) / (whole * 0.75)) + 1);
        for (let r = 0; r < rows; r++) lone(x(d - 3.7 - r * 0.6), foot + (rows === 1 ? Math.min(-1, high - 0.4 - whole) : -1.5 + ((high + 1.1 - whole) * r) / (rows - 1)), z + (jig(i, r + 3) - 0.5) * 4, side, (jig(i, r + side) - 0.5) * 0.7, size);
      }
      z += 8 * size;
    }
  }
  for (const gap of (t.course.gaps ?? []).filter((q) => q.rock)) {
    const mid = gap.path[1].z;
    for (let xr = -92, i = 0; xr < 92; i++) {
      const size = 1.9 * (0.85 + 0.4 * jig(i, 51));
      for (const side of [-1, 1]) {
        let z = mid + side * (gap.path[1].width / 2 + 8);
        const x = t.centerX(mid) + xr;
        while (Math.abs(z - mid) > 5 && t.gapDepth(x, z) === 0) z -= side * 0.5;
        const top = Math.min(...[-16, -8, 0, 8, 16].map((q) => t.baseHeight(x + q, z + side * 2.5)));
        for (let down = 2.4 + tall[0] * size, r = 0; down < gap.depth + 6; down += tall[0] * size * 0.78, r++) put(jig(i, r + 60) < 0.8 ? 0 : 1, x, top - down, z + side * (0.4 - r * 0.25), (jig(i, r) - 0.5) * 0.5, -side, size);
      }
      xr += 20 * size * 0.48;
    }
  }
  // Boulders, and the trunks of old trees left lying near them.
  const stones = t.rocks.map((r) => ({ at: place(r.x, t.baseHeight(r.x, r.z) - r.radius * 0.55, r.z, jig(r.x) * 6.28, r.radius * 0.8), z: r.z }));
  const logs = t.rocks.filter((r, i) => i % 2 === 0 && Math.abs(r.x - t.centerX(r.z)) > t.halfWidth(r.z) + 8).map((r) => {
    const x = r.x + 3.5;
    return { at: place(x, t.baseHeight(x, r.z) - 0.1, r.z + 2, jig(r.z) * 6.28, 1.5), z: r.z };
  });

  // The Knuckle: a fist of stacked boulders, four bare rounds on top and a thumb across the front.
  const fist: Placing[] = [];
  for (const l of t.course.landmarks ?? []) {
    const x = t.centerX(l.z) + l.x;
    const foot = Math.min(t.baseHeight(x, l.z - 14), t.baseHeight(x, l.z + 14)) - 3;
    const u = l.size / 50;
    const lump = (dx: number, dy: number, dz: number, wide: number, high: number, yaw: number): void => {
      fist.push({ at: place(x + dx * u, foot + dy * u, l.z + dz * u, yaw, wide * u, high * u), z: l.z });
    };
    lump(0, -4, 0, 17, 19, 0.4);
    lump(-5, 12, 4, 14, 13, 2.1);
    lump(6, 10, -5, 14, 14, 3.9);
    for (let i = 0; i < 4; i++) lump(-16 + i * 10.5, 27 + [0, 4.5, 3.6, -2][i], -3 - i * 1.5, 6.4, 11.5, 0.5 + i * 1.3);
    lump(-10, 9, -17, 7.5, 8, 1.2);
    lump(4, 7, -19, 8, 7, 2.6);
  }

  const show = async (name: string, list: Placing[], look: ScanLook, thick: number): Promise<void> => {
    if (!list.length) return;
    const lighter = name !== 'dead_tree_trunk_02';
    const [scan, small] = await Promise.all([loadScan(name), lighter ? loadScan(`${name}_far`) : null]);
    const geo = scan.geometry.clone();
    geo.computeBoundingBox();
    const b = geo.boundingBox!;
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    const mat = comicScan(scan, look);
    const hull = thick ? hullOf(geo) : null;
    if (!small) {
      for (const l of byChunk(list, (p) => p.z)) add(many(geo, mat, hull, thick, l.map((p) => p.at)));
      return;
    }
    // Past a couple of hundred meters the same rock with a tenth of the corners looks the same.
    const plain = small.geometry.clone().translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    const line = thick ? hullOf(plain) : null;
    const shell = names.includes(name);
    for (const row of byChunk(list, (p) => p.z, CHUNK / 2)) {
      // A gorge is as wide as it is long, so it is cut across as well.
      for (const l of byChunk(row, (p) => p.at.elements[12] - t.centerX(p.z) + 500, 60)) {
        const at = l.map((p) => p.at);
        add(twoWays(many(geo, mat, hull, thick, at, shell), many(plain, mat, line, thick * 1.3, at, shell), CRISP));
      }
    }
  };
  await Promise.all([
    ...names.map((n, i) => show(n, sets[i], ROCK, 0.022)),
    show('namaqualand_boulder_03', stones, { ...ROCK, scale: 2.5, snow: 0.4 }, 0.02),
    show(names[0], ridge, ROCK, 0),
    show('namaqualand_boulder_03', fist, { ...ROCK, scale: 9, snow: 0.3 }, 0.012),
    show('dead_tree_trunk_02', logs, { tint: 0x8a6a50, tintAmount: 0.5, flatten: 0.7, snow: 0.35, scale: 2 }, 0.014),
  ]);
}

// ---------- ramps ----------

/** How far out on the side of a ramp it has fallen to this share of its height. */
const sideAt = (share: number): number => 3 * (0.5 + Math.sin(Math.asin(1 - 2 * (1 - share)) / 3));

/** Words on both faces, so neither side reads backward. */
export function banner(text: string, w: number, h: number, back: string, front = '#ffffff'): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ map: signTexture(text, back, front, w / h) });
  for (const s of [0, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.rotation.y = s * Math.PI;
    m.position.z = s ? -0.01 : 0.01;
    g.add(m);
  }
  return g;
}

/** A tall curved flag on a bent pole. */
export function feather(height: number, color: number): THREE.BufferGeometry {
  const parts = [tube(0.05, 0.035, height, 6, 0, -0.4, 0, DARK), tube(0.22, 0.26, 0.35, 8, 0, -0.1, 0, DARK)];
  const shape = new THREE.Shape();
  shape.moveTo(0, height * 0.28);
  shape.lineTo(0, height * 0.95);
  shape.bezierCurveTo(0.3, height * 1.04, height * 0.2, height, height * 0.21, height * 0.8);
  shape.bezierCurveTo(height * 0.17, height * 0.55, height * 0.13, height * 0.4, 0, height * 0.28);
  parts.push(paint(new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false, curveSegments: 7 }), color));
  const stripe = new THREE.Shape();
  stripe.moveTo(0, height * 0.5);
  stripe.lineTo(height * 0.155, height * 0.58);
  stripe.lineTo(height * 0.18, height * 0.67);
  stripe.lineTo(0, height * 0.6);
  parts.push(paint(new THREE.ExtrudeGeometry(stripe, { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.015), WHITE));
  return merge(parts);
}

function ramp(t: Terrain, k: Kicker, snow: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const lip = k.z + k.length;
  const [board, board2, post, seam] = { timber: [TIMBER, 0x8a5c35, TIMBER_DARK, STEEL], ice: [0xa9dcf6, 0x7cc2ec, 0x3f86c4, WHITE], steel: [0xc2572e, 0x9c4626, DARK, YELLOW] }[k.made ?? 'timber'];
  const name = t.course.sections[t.sectionAt(k.z)].name.toUpperCase();
  const up = new THREE.Vector3();
  const spread = k.halfWidth + 3;

  // The packed snow on top, one smooth sheet up to a hard lip.
  const sheet = new Sheet();
  const nx = Math.ceil(spread * 2);
  const nz = Math.ceil(k.length * 1.5);
  for (let j = 0; j <= nz; j++) {
    const z = k.z + (j / nz) * (k.length - 1e-6);
    for (let i = 0; i <= nx; i++) {
      const u = -spread + (i / nx) * spread * 2;
      const x = t.centerX(z) + k.x + u;
      const e = 0.5;
      up.set(t.height(x - e, z) - t.height(x + e, z), 2 * e, 2 * (t.height(x, z - e) - t.height(x, z))).normalize();
      sheet.add([x, t.height(x, z) + 0.004, z], up, k.x + u, t.halfWidth(z));
      if (i < nx && j < nz) {
        const a = j * (nx + 1) + i;
        sheet.quad(a, a + nx + 1, a + 1, a + nx + 2);
      }
    }
  }
  g.add(new THREE.Mesh(sheet.build(), snow));

  const parts: THREE.BufferGeometry[] = [];
  const beam = (a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, color: number): void => {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), d, Math.abs(d.y) > d.length() * 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0));
    parts.push(paint(new THREE.BoxGeometry(w, h, d.length()).applyMatrix4(m).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), color));
  };
  const risen = (z: number): number => k.height * ((z - k.z) / k.length) ** 2;
  // Timber cribbing up both flanks, each board laid along the line where the flank is that high.
  for (const s of [-1, 1]) {
    for (let level = 0.3, row = 0; level < k.height - 0.15; level += 0.62, row++) {
      const from = k.z + k.length * Math.sqrt(level / k.height) + 0.4;
      const spot = (z: number): THREE.Vector3 => {
        const x = t.centerX(z) + k.x + s * (k.halfWidth + sideAt(Math.max(0.02, Math.min(0.98, 1 - level / risen(z)))) + 0.05);
        return new THREE.Vector3(x, t.baseHeight(x, z) + level, z);
      };
      const n = Math.max(1, Math.round((lip - from) / 4));
      for (let i = 0; i < n; i++) {
        beam(spot(from + ((lip - from) * i) / n + 0.04), spot(from + ((lip - from) * (i + 1)) / n - 0.04), 0.2, 0.46, jig(row, i) > 0.5 ? board : board2);
      }
    }
    // Round posts driven in beside them, with a cap of snow and two bolts each.
    for (let z = k.z + k.length * 0.45; z <= lip + 0.1; z += Math.max(2.2, k.length / 9)) {
      const x = t.centerX(z) + k.x + s * (k.halfWidth + 0.5);
      const y = t.baseHeight(x, z);
      const h = risen(Math.min(z, lip)) + 0.9;
      parts.push(tube(0.17, 0.15, h + 0.5, 7, x, y - 0.5, z, post), paint(new THREE.SphereGeometry(0.24, 7, 4, 0, 6.3, 0, 1.6).translate(x, y + h - 0.02, z), WHITE));
      for (const b of [0.35, 0.7]) parts.push(paint(new THREE.CylinderGeometry(0.05, 0.05, 0.46, 6).rotateZ(Math.PI / 2).translate(x, y + h - b, z), STEEL));
    }
  }
  // The back: posts, cross braces and planks under the lip, and the lip itself in steel.
  const z = lip + 0.12;
  const n = Math.round(k.halfWidth / 2);
  const edge = (i: number): number => t.centerX(lip) + k.x - k.halfWidth + (k.halfWidth * 2 * i) / n;
  const low = (x: number): number => Math.min(t.baseHeight(x, lip), t.baseHeight(x, lip + 1.5)) - 0.5;
  for (let i = 0; i <= n; i++) {
    const x = edge(i);
    const y = t.baseHeight(x, lip) + k.height;
    beam(new THREE.Vector3(x, low(x), z + 0.1), new THREE.Vector3(x, y - 0.12, z + 0.1), 0.26, 0.26, post);
    if (i === n) continue;
    const x1 = edge(i + 1);
    const y1 = t.baseHeight(x1, lip) + k.height;
    beam(new THREE.Vector3(x, y - 0.04, lip - 0.05), new THREE.Vector3(x1, y1 - 0.04, lip - 0.05), 0.16, 0.1, seam);
    beam(new THREE.Vector3(x, y - k.height + 0.2, z + 0.25), new THREE.Vector3(x1, y1 - 0.5, z + 0.25), 0.12, 0.2, board);
    for (let h = 0.25; h < k.height; h += 0.5) beam(new THREE.Vector3(x + 0.03, y - h, z), new THREE.Vector3(x1 - 0.03, y1 - h, z), 0.1, 0.44, jig(i, h) > 0.5 ? board : board2);
  }
  g.add(drawn(merge(parts), 0.018));

  // A band of orange dye across the snow just before the lip, so it reads from far up the slope.
  const dye = new Sheet();
  for (let i = 0; i <= n * 2; i++) {
    const u = -k.halfWidth + (k.halfWidth * i) / n;
    for (const back of [1.3 + 0.25 * Math.sin(i * 2.1), 0.12]) {
      const q = lip - back;
      const x = t.centerX(q) + k.x + u;
      dye.add([x, t.height(x, q) + 0.03, q], up, 0, 0);
    }
    if (i < n * 2) dye.quad(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  g.add(new THREE.Mesh(dye.build(), new THREE.MeshBasicMaterial({ color: ORANGE, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 })));

  // Banners on the flanks that face the riders coming down, and feather flags climbing with the ramp.
  const flags: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    // Nothing tall where riders and the camera behind them pass beside the ramp.
    if (Math.abs(k.x + s * (k.halfWidth + 4)) < 12) continue;
    for (let i = 0; i < Math.max(2, Math.round(k.length / 7)); i++) {
      const q = lip - i * 6;
      const x = t.centerX(q) + k.x + s * (k.halfWidth + 4);
      flags.push(feather(4.2 + k.height * 0.35, i % 2 ? YELLOW : ORANGE).rotateY(s > 0 ? 0 : Math.PI).translate(x, t.baseHeight(x, q), q));
    }
    if (k.height < 4) continue;
    const w = Math.min(9, k.halfWidth * 0.7);
    const h = 1.5 + k.height * 0.14;
    const q = lip - 1;
    const x = t.centerX(q) + k.x + s * (k.halfWidth + 5 + w / 2);
    const y = t.baseHeight(x, q);
    const sign = banner(s > 0 ? name : 'KNUCKLE DRAGGER', w, h, s > 0 ? '#d8262f' : '#1d3f9e');
    sign.rotation.y = Math.PI;
    sign.position.set(x, y + 1.6 + h / 2, q);
    g.add(sign);
    for (const e of [-1, 1]) flags.push(tube(0.09, 0.08, h + 2.6, 6, x + e * (w / 2 + 0.12), y - 0.6, q, DARK));
    flags.push(box(w + 0.4, 0.14, 0.14, x, y + 1.6 + h, q + 0.02, STEEL), box(w + 0.4, 0.14, 0.14, x, y + 1.6, q + 0.02, STEEL), box(w + 0.5, 0.2, 0.3, x, y + 1.78 + h, q, WHITE));
  }
  g.add(drawn(merge(flags), 0.018));
  return g;
}

export function buildRamps(t: Terrain, snow: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  for (const k of t.kickers) g.add(ramp(t, k, snow));
  return g;
}

// ---------- rails and natural edges ----------

/** Rings around a path, each corner moved by rough, which is how logs and ice stop looking like pipes. */
function gnarled(pts: THREE.Vector3[], sides: number, at: (along: number, turn: number) => [number, number], color: (along: number, turn: number) => number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const n = pts.length * 3;
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const side = new THREE.Vector3();
  // Outlines need to know which way is out, so check which way round the corners were given.
  let area = 0;
  for (let k = 0; k < sides; k++) {
    const [a, b] = at(0.5, k);
    const [d, e] = at(0.5, (k + 1) % sides);
    area += a * e - d * b;
  }
  const ring = (i: number, k: number): THREE.Vector3 => {
    const p = curve.getPoint(i / n);
    const d = curve.getTangent(i / n);
    side.set(d.z, 0, -d.x).normalize();
    const [u, v] = at(i / n, k % sides);
    return p.addScaledVector(side, u).add(new THREE.Vector3(0, v, 0));
  };
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < sides; k++) {
      const a = ring(i, k);
      const b = ring(i, k + 1);
      const d = ring(i + 1, k);
      const e = ring(i + 1, k + 1);
      for (const p of area > 0 ? [a, b, d, b, e, d] : [a, d, b, b, d, e]) pos.push(p.x, p.y, p.z);
      c.set(color(i / n, k));
      for (let q = 0; q < 6; q++) col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function fallenTree(t: Terrain, pts: THREE.Vector3[]): THREE.BufferGeometry {
  const thick = (a: number): number => 0.62 - 0.26 * a;
  const parts = [
    gnarled(
      pts,
      10,
      (a, k) => {
        const r = thick(a) * (0.9 + 0.2 * jig(k, Math.round(a * 40)));
        const turn = (k / 10) * 6.283 + Math.PI / 2;
        // Flat on top, worn smooth by boards, with the ride line right on it.
        return [Math.cos(turn) * r, Math.min(0, Math.sin(turn) * r - thick(a) * 0.9)];
      },
      (a, k) => (k === 0 || k === 9 ? 0xc79a66 : k === 1 || k === 8 ? WHITE : jig(k, Math.round(a * 25)) > 0.5 ? BARK : 0x6e5140),
    ),
  ];
  // Snapped branches down the sides, and the torn up root plate at the top end.
  const d = new THREE.Vector3().subVectors(pts[pts.length - 1], pts[0]).normalize();
  const yaw = Math.atan2(d.x, d.z);
  pts.forEach((p, i) => {
    if (i < 2 || i % 2) return;
    const s = i % 4 ? 1 : -1;
    const long = 0.8 + jig(i) * 1.4;
    parts.push(paint(new THREE.CylinderGeometry(0.03, 0.1, long, 5).translate(0, long / 2, 0).rotateZ(-s * (1.25 + jig(i, 2) * 0.5)).rotateY(yaw + jig(i, 3) - 0.5).translate(p.x + s * 0.3, p.y - 0.55, p.z), BARK));
  });
  for (let i = 0; i < 11; i++) {
    const a = 0.25 + (i / 10) * 2.65 + Math.PI;
    const long = 1.2 + jig(i, 9) * 1.3;
    parts.push(paint(new THREE.ConeGeometry(0.2, long, 5).translate(0, long / 2, 0).rotateZ(a - Math.PI / 2).rotateX(-0.25).rotateY(yaw).translate(pts[0].x, pts[0].y - 0.6, pts[0].z - 0.3), i % 2 ? BARK : 0x4a3527));
  }
  // Props where it hangs over open snow.
  for (let i = 3; i < pts.length; i += 5) {
    const p = pts[i];
    const y = t.baseHeight(p.x, p.z);
    if (p.y - y > 1.2 && p.y - y < 4) parts.push(tube(0.14, 0.12, p.y - y - 0.3, 6, p.x, y - 0.3, p.z, TIMBER_DARK));
  }
  return merge(parts);
}

/** A crest of ice or rock. Wide at the foot, with a broken top edge just under the ride line. */
function crest(t: Terrain, pts: THREE.Vector3[], stone: boolean): THREE.BufferGeometry {
  const shades = stone ? [0x6a7086, 0x555b70, 0x7d8498] : [0xbfe8fb, ICE, 0x63b2e6];
  const foot = (a: number): number => {
    const p = pts[Math.min(pts.length - 1, Math.round(a * (pts.length - 1)))];
    return Math.min(-0.5, t.baseHeight(p.x, p.z) - p.y - 0.4);
  };
  return gnarled(
    pts,
    6,
    (a, k) => {
      const i = Math.round(a * 200);
      const low = foot(a);
      const wide = Math.min(1.5, 0.35 - low * 0.55);
      if (k === 0) return [0.13, 0];
      if (k === 1) return [0.3 + jig(i, 1) * 0.25, low * (0.3 + 0.3 * jig(i, 2))];
      if (k === 2) return [wide + jig(i, 3) * 0.4, low];
      if (k === 3) return [-wide - jig(i, 4) * 0.4, low];
      if (k === 4) return [-0.3 - jig(i, 5) * 0.25, low * (0.3 + 0.3 * jig(i, 6))];
      return [-0.13, 0];
    },
    (a, k) => (k === 5 ? WHITE : shades[Math.floor(jig(Math.round(a * 60), k) * 3)]),
  );
}

function steelRail(t: Terrain, pts: THREE.Vector3[], n: number): THREE.Group {
  const g = new THREE.Group();
  const main = [ORANGE, RED, YELLOW][n % 3];
  const at = (dx: number, dy: number): THREE.CatmullRomCurve3 => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x + dx, p.y + dy, p.z)));
  const segs = pts.length * 2;
  const parts = [
    paint(new THREE.TubeGeometry(at(0, -0.09), segs, 0.09, 8), STEEL), // paint worn off the top tube
    paint(new THREE.TubeGeometry(at(0, -0.48), segs, 0.06, 6), main),
  ];
  pts.forEach((p, i) => {
    const y = t.baseHeight(p.x, p.z);
    if (i + 1 < pts.length) {
      // Lattice between the two tubes.
      const q = pts[i + 1];
      const d = Math.hypot(q.z - p.z, 0.36);
      parts.push(paint(new THREE.CylinderGeometry(0.03, 0.03, d, 5).rotateX(Math.PI / 2 + (i % 2 ? 1 : -1) * Math.atan2(0.36, q.z - p.z)).translate((p.x + q.x) / 2, (p.y + q.y) / 2 - 0.28, (p.z + q.z) / 2), main));
    }
    if (i % 3 && i !== pts.length - 1) return;
    for (const s of [-1, 1]) {
      const h = p.y - y - 0.4;
      parts.push(paint(new THREE.CylinderGeometry(0.05, 0.05, h * 1.05 + 0.4, 6).rotateZ(s * 0.28).translate(p.x + s * (0.08 + h * 0.14), y + h / 2, p.z), DARK));
      parts.push(box(0.4, 0.05, 0.4, p.x + s * (0.1 + h * 0.3), y + 0.05, p.z, STEEL));
      for (const e of [-1, 1]) parts.push(tube(0.035, 0.035, 0.09, 6, p.x + s * (0.1 + h * 0.3) + e * 0.13, y + 0.06, p.z + 0.13, DARK));
    }
    parts.push(paint(new THREE.SphereGeometry(0.5, 8, 4, 0, 6.3, 0, 1.6).scale(1.2, 0.35, 0.9).translate(p.x, y - 0.02, p.z), WHITE));
  });
  for (const p of [pts[0], pts[pts.length - 1]]) parts.push(paint(new THREE.SphereGeometry(0.12, 8, 6).translate(p.x, p.y - 0.11, p.z), DARK));
  g.add(drawn(merge(parts), 0.014));
  const mid = pts[Math.floor(pts.length / 2)];
  const sign = banner('KNUCKLE DRAGGER', 6, 0.55, '#15151d', '#ffc928');
  for (const s of [-1, 1]) {
    const face = sign.clone();
    const a = pts[Math.floor(pts.length / 2) - 1];
    const b = pts[Math.floor(pts.length / 2) + 1];
    face.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z) + (s * Math.PI) / 2, 0);
    face.position.set(mid.x + s * 0.12, mid.y - 0.3, mid.z);
    face.rotation.order = 'YXZ';
    face.rotation.z = s * Math.atan2(b.y - a.y, b.z - a.z) * 1;
    g.add(face);
  }
  return g;
}

export function buildGrinds(t: Terrain): THREE.Group {
  const g = new THREE.Group();
  t.rails.forEach((rail: Rail, i) => {
    const pts = rail.points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    if (t.course.rails[i]?.cable !== undefined) return;
    if (rail.natural === 'tree') g.add(drawn(fallenTree(t, pts), 0.022));
    else if (rail.natural) g.add(drawn(crest(t, pts, rail.natural === 'rock'), 0.02));
    else g.add(steelRail(t, pts, i));
  });
  return g;
}

// ---------- crevasse dressing ----------

/** Shapes in the same paint as the crevasse walls: cracked blue ice, deeper blue toward the foot. */
export function iced(t: Terrain, list: THREE.BufferGeometry[], mat: THREE.Material, deep = 7): THREE.Group {
  const geo = merge(list);
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const lane = new Float32Array(p.count * 2);
  const ground = new Float32Array(p.count * 2);
  for (let k = 0; k < p.count; k++) {
    lane[k * 2] = 99;
    lane[k * 2 + 1] = -10;
    ground[k * 2] = 0.6 + deep * Math.max(0, 1 - (p.getY(k) - t.baseHeight(p.getX(k), p.getZ(k))) / 14);
    if (n.getY(k) < 0.3) n.setY(k, 0.3);
  }
  geo.setAttribute('lane', new THREE.BufferAttribute(lane, 2));
  geo.setAttribute('ground', new THREE.BufferAttribute(ground, 2));
  const both = new THREE.Group();
  both.add(new THREE.Mesh(geo, mat), new THREE.Mesh(hullOf(geo), ink(0.045)));
  return both;
}

/** Broken towers of ice along the rims, and icicles under the snow bridges. */
export function buildIce(t: Terrain, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const shades = [0xd6f2fd, 0xaadcf6, 0x7cc2ec, 0x58a5dd];
  const block = (w: number, h: number, seed: number): THREE.BufferGeometry => {
    const b = new THREE.CylinderGeometry(w * (0.45 + jig(seed, 1) * 0.35), w, h, 5 + Math.floor(jig(seed, 2) * 3), 3).toNonIndexed();
    const p = b.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const key = Math.round(p.getX(i) * 9) + Math.round(p.getY(i) * 9) * 31 + Math.round(p.getZ(i) * 9) * 17;
      p.setXYZ(i, p.getX(i) + (jig(key, seed) - 0.5) * w * 0.5, p.getY(i) + (jig(key, seed + 1) - 0.5) * h * 0.1, p.getZ(i) + (jig(key, seed + 2) - 0.5) * w * 0.5);
    }
    b.computeVertexNormals();
    b.deleteAttribute('uv');
    return b.translate(0, h / 2, 0).rotateZ((jig(seed, 5) - 0.5) * 0.3).rotateX((jig(seed, 6) - 0.5) * 0.3);
  };
  const tower = (list: THREE.BufferGeometry[]): void => void g.add(iced(t, list, mat));
  const wide = (t.course.gaps ?? []).filter((q) => !q.rock && Math.abs(q.path[q.path.length - 1].x - q.path[0].x) > 60);
  for (const gap of wide) {
    const parts: THREE.BufferGeometry[] = [];
    const caps: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 34; i++) {
      const s = i % 2 ? 1 : -1;
      const z0 = gap.path[s > 0 ? gap.path.length - 1 : 0].z;
      const z = z0 + (jig(i, 1) - 0.5) * 60;
      const near = jig(i, 2);
      // The tallest stand closest to the run.
      const h = 5 + (1 - near) ** 2 * 24 * (0.6 + 0.4 * jig(i, 3));
      const w = 1.3 + h * 0.15;
      // They are not solid, so even the small ones at their feet stay off the groomed snow.
      const x = t.centerX(z) + s * (t.halfWidth(z) + 2 + w * 2.3 + near * 24);
      if (t.gapDepth(x, z) > 0) continue;
      const y = Math.min(t.baseHeight(x, z - 2), t.baseHeight(x, z + 2)) - 1.6;
      parts.push(block(w, h, i).translate(x, y, z));
      caps.push(paint(new THREE.DodecahedronGeometry(w * 0.55, 0).scale(1, 0.3, 1).translate(x, y + h - 0.1, z), WHITE));
      for (let k = 0; k < 2; k++) parts.push(block(w * 0.6, h * (0.3 + 0.3 * jig(i, k + 7)), i + 40 + k).translate(x + (jig(i, k + 11) - 0.5) * w * 2.6, y, z + (jig(i, k + 13) - 0.5) * w * 2.6));
    }
    tower(parts);
    g.add(drawn(merge(caps), 0.03));
  }
  for (const d of t.course.decks ?? []) {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < (d.built ? 0 : 46); i++) {
      const s = i % 2 ? 1 : -1;
      const f = 0.12 + 0.76 * jig(i, 21);
      const z = d.z + d.length * f;
      const long = 0.8 + jig(i, 22) ** 2 * 4.5;
      const x = t.centerX(z) + d.x + s * d.halfWidth * (1.0 - 0.4 * jig(i, 23));
      const top = t.height(t.centerX(z) + d.x, z) - (5.5 - 3.2 * Math.sin(f * Math.PI)) * 0.6;
      parts.push(paint(new THREE.ConeGeometry(0.1 + long * 0.05, long, 5).rotateX(Math.PI).translate(x, top - long / 2, z), shades[i % 3]));
    }
    // Poles and rope, wide apart up the slope and closing in, so the way over is found in time.
    const from = d.z - (d.rope ?? 10);
    const to = d.z + d.length + 10;
    const posts = Math.round((to - from) / 9);
    for (const s of [-1, 1]) {
      let last: THREE.Vector3 | null = null;
      for (let q = 0; q <= posts; q++) {
        const z = from + ((to - from) * q) / posts;
        const open = Math.max(0, d.z - 6 - z) / Math.max(1, d.z - 6 - from);
        const x = t.centerX(z) + d.x + s * (d.halfWidth - 0.35 + (s < 0 ? 2.5 : 1.5) * open);
        const p = new THREE.Vector3(x, t.height(x, z), z);
        parts.push(tube(0.07, 0.06, 2.2, 6, x, p.y - 0.3, z, q % 2 ? RED : DARK), box(0.05, 0.45, 0.8, x, p.y + 1.6, z + 0.42, YELLOW));
        if (last) {
          const c = new THREE.QuadraticBezierCurve3(last.clone().add(new THREE.Vector3(0, 1.3, 0)), last.clone().lerp(p, 0.5).add(new THREE.Vector3(0, 0.85, 0)), p.clone().add(new THREE.Vector3(0, 1.3, 0)));
          parts.push(paint(new THREE.TubeGeometry(c, 6, 0.045, 4), RED));
        }
        last = p;
      }
    }
    // A gate of its own, yellow where the race gates are red, and a first one up the slope in time to choose.
    for (const z of d.sign ? [d.z - 14, ...(d.built ? [d.z - (d.rope ?? 0) - 70] : [])] : []) {
      const cx = t.centerX(z) + d.x;
      const y = t.height(cx, z);
      const half = d.halfWidth + 1.2;
      for (const s of [-1, 1]) {
        const ly = t.height(cx + s * half, z);
        parts.push(tube(0.34, 0.26, y - ly + 8.4, 8, cx + s * half, ly - 0.6, z, TIMBER_DARK));
        for (let b = 0; b < 5; b++) parts.push(tube(0.37, 0.37, 0.6, 8, cx + s * half, ly + 0.6 + b * 1.3, z, b % 2 ? DARK : YELLOW));
      }
      parts.push(box(half * 2 + 1.6, 0.5, 0.5, cx, y + 7.7, z, TIMBER_DARK), box(half * 2 + 1.4, 0.3, 0.7, cx, y + 8.05, z, WHITE));
      const words = banner(d.sign!, half * 2 - 0.6, 2.1, '#ffc928', '#15151d');
      words.rotation.y = Math.PI;
      words.position.set(cx, y + 6.3, z - 0.3);
      g.add(words);
    }
    g.add(drawn(merge(parts), 0.014));
  }
  return g;
}

// ---------- flags, gates and markers ----------

/** A steel lattice mast, standing at the origin. */
export function mast(h: number, w: number, color: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(box(0.12, h, 0.12, (a * w) / 2, h / 2, (b * w) / 2, color));
  const step = w * 1.25;
  for (let y = 0.3, i = 0; y + step < h; y += step, i++) {
    const long = Math.hypot(step, w);
    const lean = (i % 2 ? 1 : -1) * Math.atan2(w, step);
    for (const s of [-1, 1]) {
      parts.push(paint(new THREE.BoxGeometry(0.07, long, 0.07).rotateZ(lean).translate(0, y + step / 2, (s * w) / 2), STEEL));
      parts.push(paint(new THREE.BoxGeometry(0.07, long, 0.07).rotateX(lean).translate((s * w) / 2, y + step / 2, 0), STEEL));
      parts.push(box(w, 0.07, 0.07, 0, y, (s * w) / 2, STEEL));
    }
  }
  parts.push(box(w + 0.7, 0.9, w + 0.7, 0, 0.1, 0, DARK), box(w + 0.3, 0.25, w + 0.3, 0, h + 0.1, 0, WHITE));
  return parts;
}

function gantry(t: Terrain, z: number, half: number, tall: number, text: string, css: string): THREE.Group {
  const g = new THREE.Group();
  const cx = t.centerX(z);
  const base = t.baseHeight(cx, z);
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const y = t.baseHeight(cx + s * half, z) - base - 0.6;
    parts.push(...mast(tall - y + 1.2, 1.3, DARK).map((p) => p.translate(s * half, y, 0)));
    // Guy wires.
    const wire = new THREE.LineCurve3(new THREE.Vector3(s * half, tall, 0), new THREE.Vector3(s * (half + 6), t.baseHeight(cx + s * (half + 6), z + 6) - base, 6));
    parts.push(paint(new THREE.TubeGeometry(wire, 1, 0.03, 4), DARK));
  }
  // The beam is the same lattice laid on its side.
  parts.push(...mast(half * 2, 1, DARK).map((p) => p.rotateZ(Math.PI / 2).translate(half, tall + 0.4, 0)));
  for (let x = -half + 2; x < half; x += 3.1) parts.push(paint(new THREE.SphereGeometry(0.9, 7, 4, 0, 6.3, 0, 1.6).scale(1.5, 0.3, 0.8).translate(x, tall + 0.9, 0), WHITE));
  g.add(drawn(merge(parts), 0.02));
  const h = 3.2;
  const w = Math.min(half * 1.5, h * text.length * 0.75);
  const cloth = new THREE.PlaneGeometry(w, h, 16, 3);
  const p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.9) * 0.14 * (0.5 - p.getY(i) / h));
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(cloth, new THREE.MeshBasicMaterial({ map: signTexture(text, css, '#ffffff', w / h) }));
    m.rotation.y = s > 0 ? 0 : Math.PI;
    m.position.set(0, tall - h / 2 - 0.3, s * 0.62);
    g.add(m);
  }
  g.position.set(cx, base, z);
  return g;
}

export function buildSignage(t: Terrain): THREE.Group {
  const g = new THREE.Group();
  g.add(gantry(t, 14, 17, 9, t.course.name.toUpperCase(), '#1d3f9e'));
  for (const c of t.checkpoints) g.add(gantry(t, c.z, t.halfWidth(c.z) + 1, 11, c.name.toUpperCase(), '#d8262f'));
  g.add(gantry(t, t.finishZ, t.halfWidth(t.finishZ) + 1, 12, 'FINISH', '#15151d'));

  // Lines of pennants overhead, tied between two bent poles.
  for (const z of t.course.pennants ?? []) {
    const parts: THREE.BufferGeometry[] = [];
    const half = t.halfWidth(z) + 2;
    const ends = [-1, 1].map((s) => {
      const x = t.centerX(z) + s * half;
      const y = t.baseHeight(x, z);
      parts.push(tube(0.16, 0.1, 13, 7, x, y - 0.6, z, TIMBER_DARK));
      return new THREE.Vector3(x, y + 12, z);
    });
    const sag = ends[0].clone().lerp(ends[1], 0.5);
    sag.y = Math.max(sag.y - 5, t.height(sag.x, z) + 7);
    const rope = new THREE.QuadraticBezierCurve3(ends[0], sag, ends[1]);
    parts.push(paint(new THREE.TubeGeometry(rope, 24, 0.04, 4), DARK));
    const n = Math.floor(half * 1.1);
    for (let i = 1; i < n; i++) {
      const p = rope.getPoint(i / n);
      const flag = new THREE.ConeGeometry(0.62, 1.7, 3).scale(1, 1, 0.08).rotateX(Math.PI).rotateX((jig(i, z) - 0.3) * 0.8).translate(p.x, p.y - 0.85, p.z);
      parts.push(paint(flag, [RED, YELLOW, WHITE, 0x1d56c8][i % 4]));
    }
    g.add(drawn(merge(parts), 0.02));
  }

  // Bamboo with a wrap of color down both edges, closer together in the bends.
  const pole = merge([tube(0.04, 0.03, 2.3, 5, 0, -0.4, 0, 0xc9a45c), tube(0.055, 0.055, 0.5, 5, 0, 1.3, 0, RED), box(0.03, 0.34, 0.5, 0, 1.62, 0.26, RED)]);
  const spots: { z: number; at: THREE.Matrix4 }[] = [];
  for (let z = 24; z < t.finishZ; z += 14) {
    for (const s of [-1, 1]) {
      const x = t.centerX(z) + s * (t.halfWidth(z) + 0.5);
      if (t.surfaceAt(x, z) !== 'gap') spots.push({ z, at: place(x, t.height(x, z), z, 0.3) });
    }
  }
  const hull = hullOf(pole);
  for (const l of byChunk(spots, (s) => s.z)) g.add(many(pole, pen, hull, 0.012, l.map((s) => s.at)));

  // Padded barriers where the run needs closing off: beside each cliff, and along the fences.
  const pad = (i: number, caps: number, sides: number): THREE.BufferGeometry => merge([
    paint(new THREE.CapsuleGeometry(0.34, 2.1, caps, sides).rotateZ(Math.PI / 2).scale(1, 1, 0.7).translate(0, 0.36, 0), i % 2 ? ORANGE : WHITE),
    paint(new THREE.CapsuleGeometry(0.34, 2.1, caps, sides).rotateZ(Math.PI / 2).scale(1, 1, 0.7).translate(0, 0.98, 0), i % 2 ? WHITE : ORANGE),
    paint(new THREE.BoxGeometry(0.16, 1.5, 0.52).translate(-0.8, 0.7, 0), DARK),
    paint(new THREE.BoxGeometry(0.16, 1.5, 0.52).translate(0.8, 0.7, 0), DARK),
  ]);
  const pads = [0, 1].map((i) => {
    const near = pad(i, 3, 8);
    const far = pad(i, 1, 6);
    return { near, nearHull: hullOf(near), far, farHull: hullOf(far) };
  });
  for (const f of t.course.fences) {
    const spots: { z: number; i: number; at: THREE.Matrix4 }[] = [];
    for (let z = f.from, i = 0; z < f.to; z += 2.9, i++) {
      const x = t.centerX(z) + f.side * (t.halfWidth(z) + 2);
      spots.push({ z, i: i % 2, at: place(x, t.baseHeight(x, z) - 0.15, z, Math.PI / 2) });
    }
    pads.forEach((p, i) => {
      for (const l of byChunk(spots.filter((s) => s.i === i), (s) => s.z, 60)) {
        const at = l.map((s) => s.at);
        g.add(twoWays(many(p.near, pen, p.nearHull, 0.018, at), many(p.far, pen, p.farHull, 0.018, at), 45));
      }
    });
  }
  return g;
}

