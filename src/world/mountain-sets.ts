// The set pieces of a mountain course: the ice cavern, the cornices, the scrap yard with its dead
// lift cable, the snowcats in the fog, the bridge over the gorge and everybody who came to watch.

import * as THREE from 'three';
import type { Terrain } from '../course/build';
import type { Block, Cave, Crowd, Deck, Scenery } from '../course/format';
import { box, hullOf, merge, paint, place, signTexture, tube } from './kit';
import { banner, byChunk, drawn, feather, iced, jig, many, mast, pen } from './mountain-props';
import { Sheet, skylights } from './mountain-snow';
import { putPodium } from './podium';

const WHITE = 0xf4f8ff;
const TIMBER = 0x9a6a3f;
const TIMBER_DARK = 0x6d4628;
const STEEL = 0x77829a;
const DARK = 0x2a3040;
const RUST = 0xa84f2c;
const RED = 0xd8262f;
const ORANGE = 0xff6a1a;
const YELLOW = 0xffc928;
const BLUE = 0x1d56c8;

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** A beam from one point to another. */
function beam(a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, color: number): THREE.BufferGeometry {
  const d = v(0, 0, 0).subVectors(b, a);
  const m = new THREE.Matrix4().lookAt(v(0, 0, 0), d, Math.abs(d.y) > d.length() * 0.95 ? v(0, 0, 1) : v(0, 1, 0));
  return paint(new THREE.BoxGeometry(w, h, d.length()).applyMatrix4(m).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), color);
}

// ---------- light ----------

let glowMap: THREE.Texture | null = null;
/** A soft round glow that always faces the camera. */
function glow(x: number, y: number, z: number, size: number, color: number): THREE.Sprite {
  if (!glowMap) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.18, 'rgba(255,255,255,0.9)');
    r.addColorStop(0.22, 'rgba(255,255,255,0.35)');
    r.addColorStop(0.55, 'rgba(255,255,255,0.3)');
    r.addColorStop(0.6, 'rgba(255,255,255,0.1)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    glowMap = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.position.set(x, y, z);
  s.scale.setScalar(size);
  return s;
}

// ---------- the ice cavern ----------

const ARC = 20;

function cavern(t: Terrain, c: Cave, paintIce: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const holes = skylights(c);
  const step = 4;
  const rows = Math.ceil((c.to - c.from) / step);
  const at = (j: number): number => c.from + ((c.to - c.from) * j) / rows;
  /** A spot on the arch: turn 0 is the foot on one side, 1 the foot on the other. */
  const arch = (j: number, turn: number, grow: number, rough: number): THREE.Vector3 => {
    const z = at(j);
    const a = turn * Math.PI;
    const k = Math.round(turn * ARC);
    const wob = (jig(j, k) - 0.5) * rough + Math.sin(j * 0.7 + k) * rough * 0.3;
    const wide = t.halfWidth(z) + 2.8 + grow + wob;
    const high = c.rise + grow * 0.75 + wob + 2.5 * Math.sin(j * 0.21);
    const x = t.centerX(z) + Math.cos(a) * wide;
    return v(x, t.baseHeight(t.centerX(z), z) + Math.pow(Math.sin(a), 0.75) * high - (turn === 0 || turn === 1 ? 2 : 0), z + (jig(k, j + 9) - 0.5) * rough * 0.6);
  };
  const open = (j: number, k: number): boolean => k >= 7 && k < 13 && holes.some((h) => Math.abs(at(j + 0.5) - h) < 7);
  const n = v(0, 0, 0);
  for (let from = 0; from < rows; from += 15) {
    const end = Math.min(rows, from + 15);
    const sheet = new Sheet();
    for (let j = from; j < end; j++) {
      for (let k = 0; k < ARC; k++) {
        if (open(j, k)) continue;
        // Every facet has corners of its own, so the ice breaks into flat faces.
        const p = [[j, k], [j + 1, k], [j, k + 1], [j + 1, k + 1]].map(([a, b]) => arch(a, b / ARC, 0, 2.2));
        n.set(-Math.cos(((k + 0.5) / ARC) * Math.PI), 0.35, 0).normalize();
        const day = holes.reduce((m, h) => Math.min(m, Math.abs(at(j) - h)), Math.min(j, rows - j) * step * 0.6);
        // Blue deep inside, pale near the holes and the mouths.
        const deep = 1.2 + Math.min(1, day / 32) * 9 + jig(j, k + 50) * 2.5;
        const i = p.map((q) => sheet.add([q.x, q.y, q.z], n, 99, -10, deep));
        sheet.quad(i[0], i[1], i[2], i[3]);
      }
    }
    g.add(new THREE.Mesh(sheet.build(), paintIce));
  }
  // Snow lying over the top, and a broken face of ice at each end.
  const over = new Sheet();
  const up = v(0, 1, 0);
  for (let j = 0; j < rows; j++) {
    for (let k = 3; k < ARC - 3; k++) {
      if (open(j, k)) continue;
      const i = [[j, k], [j + 1, k], [j, k + 1], [j + 1, k + 1]].map(([a, b]) => arch(a, b / ARC, 9, 1.5)).map((q) => over.add([q.x, q.y, q.z], up, 99, -10));
      over.quad(i[0], i[2], i[1], i[3]);
    }
  }
  for (const h of holes) {
    const j0 = Math.round(((h - 7 - c.from) / (c.to - c.from)) * rows);
    const j1 = Math.round(((h + 7 - c.from) / (c.to - c.from)) * rows);
    for (let j = j0 - 1; j <= j1; j++) {
      for (let k = 6; k <= 13; k++) {
        if (!open(j, k)) continue;
        for (const [a, b] of [[[j, k], [j + 1, k]], [[j, k + 1], [j + 1, k + 1]], [[j, k], [j, k + 1]], [[j + 1, k], [j + 1, k + 1]]]) {
          const side = a[0] !== b[0] ? open(j, a[1] === k ? k - 1 : k + 1) : open(a[0] === j ? j - 1 : j + 1, k);
          if (side) continue;
          const i = [arch(a[0], a[1] / ARC, 0, 2.2), arch(b[0], b[1] / ARC, 0, 2.2), arch(a[0], a[1] / ARC, 9, 1.5), arch(b[0], b[1] / ARC, 9, 1.5)].map((q, m) => over.add([q.x, q.y, q.z], up, 99, -10, m < 2 ? 4 : 0.8));
          over.quad(i[0], i[1], i[2], i[3]);
        }
      }
    }
  }
  for (const j of [0, rows]) {
    for (let k = 0; k < ARC; k++) {
      const i = [arch(j, k / ARC, 0, 2.2), arch(j, (k + 1) / ARC, 0, 2.2), arch(j, k / ARC, 9, 1.5), arch(j, (k + 1) / ARC, 9, 1.5)].map((q, m) => over.add([q.x, q.y, q.z + (m > 1 ? (j ? -2 : 2) : 0)], up, 99, -10, m < 2 ? 5 : 0.8));
      over.quad(i[0], i[1], i[2], i[3]);
    }
  }
  g.add(new THREE.Mesh(over.build(), paintIce));
  // Icicles: a fringe over both mouths, and clumps along the roof.
  const teeth: THREE.BufferGeometry[] = [];
  const hang = (p: THREE.Vector3, long: number): void => void teeth.push(new THREE.ConeGeometry(0.16 + long * 0.075, long, 5).rotateX(Math.PI).translate(p.x, p.y - long / 2 + 0.5, p.z).toNonIndexed());
  for (const j of [0, rows]) for (let i = 0; i < 30; i++) hang(arch(j, 0.16 + 0.68 * ((i + jig(i, j)) / 30), -0.2, 1).add(v(0, 0, j ? 0.8 : -0.8)), 1.2 + jig(i, 3 + j) ** 2 * 5);
  for (let i = 0; i < 90; i++) {
    const j = Math.floor(jig(i, 71) * (rows - 2)) + 1;
    const turn = 0.2 + jig(i, 72) * 0.6;
    if (!open(j, Math.floor(turn * ARC))) hang(arch(j, turn, 0.3, 2), 0.8 + jig(i, 73) ** 3 * 5);
  }
  for (const q of teeth) q.deleteAttribute('uv');
  g.add(iced(t, teeth, paintIce, 3));
  // Day falling through the holes.
  const ray = new THREE.MeshBasicMaterial({ color: 0xd8f0ff, vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  for (const h of holes) {
    const x = t.centerX(h);
    const y = t.baseHeight(x, h);
    for (let i = 0; i < 4; i++) {
      const w = 2.5 + jig(i, h) * 3;
      const s = new THREE.Shape([new THREE.Vector2(-w / 2, c.rise), new THREE.Vector2(w / 2, c.rise), new THREE.Vector2(w * 1.1 + 5, -1), new THREE.Vector2(-w * 0.4 + 5, -1)]);
      const geo = new THREE.ShapeGeometry(s);
      const p = geo.attributes.position;
      // Bright at the hole and gone at the floor.
      geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count * 3 }, (_, q) => (p.getY(Math.floor(q / 3)) > 0 ? 1 : 0)), 3));
      const m = new THREE.Mesh(geo, ray);
      m.position.set(x - 5 + i * 3.1, y, h - 4 + i * 2.6);
      g.add(m);
    }
  }
  // Lanterns on posts down both sides.
  const posts: THREE.BufferGeometry[] = [];
  for (let z = c.from + 8, i = 0; z < c.to; z += 19, i++) {
    const s = i % 2 ? 1 : -1;
    const x = t.centerX(z) + s * (t.halfWidth(z) - 0.6);
    const y = t.baseHeight(x, z);
    posts.push(tube(0.11, 0.09, 4, 6, x, y - 0.4, z, TIMBER_DARK), box(1.1, 0.12, 0.12, x - s * 0.45, y + 3.5, z, TIMBER_DARK), box(0.42, 0.55, 0.42, x - s * 0.9, y + 2.95, z, 0xffd97a), box(0.54, 0.1, 0.54, x - s * 0.9, y + 3.28, z, DARK), box(0.5, 0.08, 0.5, x - s * 0.9, y + 2.65, z, DARK));
    g.add(glow(x - s * 0.9, y + 2.95, z, 5.5, 0xffa63d));
  }
  g.add(drawn(merge(posts), 0.018));
  return g;
}

// ---------- cornices ----------

/** A striped mast with a flag on top, to be seen from far up the slope. */
function marker(x: number, y: number, z: number, side: number): THREE.BufferGeometry[] {
  const parts = [feather(6, ORANGE).rotateY(side > 0 ? 0 : Math.PI).translate(x, y + 10, z)];
  for (let k = 0; k < 7; k++) parts.push(tube(0.3, 0.3, 1.6, 8, x, y - 0.5 + k * 1.6, z, k % 2 ? WHITE : RED));
  return parts;
}

/** Packed snow that curls out over a lip, blue underneath, with a row of icicles. */
function cornices(t: Terrain, snow: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const up = v(0, 1, 0);
  for (const c of (t.course.cliffs ?? []).filter((q) => q.cornice)) {
    const a = c.edge[0];
    const b = c.edge[c.edge.length - 1];
    const sheet = new Sheet();
    const teeth: THREE.BufferGeometry[] = [];
    const nx = Math.ceil((b.x - a.x) / 1.5);
    const ring = 6;
    for (let i = 0; i <= nx; i++) {
      const xr = a.x + ((b.x - a.x) * i) / nx;
      const mid = a.z + ((b.z - a.z) * i) / nx;
      // The real lip, found by walking down to it.
      let z = mid - 4;
      const x = t.centerX(mid) + xr;
      while (z < mid + 4 && t.baseHeight(x, z) - t.baseHeight(x, z + 0.3) < 1.2) z += 0.15;
      const y = t.baseHeight(x, z - 0.3);
      const out = (1.7 + 0.9 * Math.sin(i * 0.5) + 0.7 * jig(i, 5)) * Math.min(1, i / 4, (nx - i) / 4);
      const shape: [number, number, number][] = [[-1.2, 0.03, 0], [0.2, 0.02, 0], [out * 0.8, -0.18, 0], [out, -0.6, 0.6], [out * 0.55, -1.25, 1.6], [0.1, -2.6, 2.4]];
      shape.forEach(([dz, dy, deep]) => sheet.add([x, y + dy * (dy < -0.1 ? 1 + out * 0.25 : 1), z + dz], up, 99, -10, deep));
      if (i < nx) for (let k = 0; k + 1 < ring; k++) sheet.quad(i * ring + k, i * ring + k + 1, (i + 1) * ring + k, (i + 1) * ring + k + 1);
      if (out > 1 && jig(i, 8) > 0.35) {
        const long = 0.6 + jig(i, 9) ** 2 * 3;
        teeth.push(new THREE.ConeGeometry(0.1 + long * 0.05, long, 5).rotateX(Math.PI).translate(x, y - 1 - long / 2, z + out * 0.8).toNonIndexed());
      }
    }
    teeth.forEach((q) => q.deleteAttribute('uv'));
    g.add(new THREE.Mesh(sheet.build(), snow));
    // From up the slope a lip is only more snow. Two tall masts say where to send it, with rope and
    // broken ice along the rest.
    const wide = t.halfWidth(a.z);
    const lo = Math.max(a.x, -wide) + 1;
    const hi = Math.min(b.x, wide) - 1;
    const open = 0; // where the line goes
    const gear: THREE.BufferGeometry[] = [];
    const ice: THREE.BufferGeometry[] = [];
    const spot = (xr: number, up0: number): [number, number, number] => {
      const z = a.z - up0;
      return [t.centerX(z) + xr, t.baseHeight(t.centerX(z) + xr, z), z];
    };
    for (const s of [-1, 1]) {
      const [x, y, z] = spot(open + s * 15.5, 3);
      gear.push(...marker(x, y, z, s));
      const stop = s < 0 ? lo : hi;
      let last: THREE.Vector3 | null = null;
      for (let xr = open + s * 18.5, k = 0; (stop - xr) * s > 0; xr += s * 3.5, k++) {
        const [px, py, pz] = spot(xr, 4);
        gear.push(tube(0.07, 0.06, 1.9, 6, px, py - 0.3, pz, k % 2 ? RED : DARK));
        const p = v(px, py + 1.2, pz);
        // Every fourth stretch of rope is down.
        if (last && k % 4 !== 3) gear.push(beam(last, p, 0.07, 0.07, RED));
        last = p;
        // Low enough for the camera to pass over inside the run.
        const size = Math.abs(xr) < wide - 8 ? 0.3 + 0.35 * jig(k, a.z + s) : 0.9 + 1.5 * jig(k, a.z + s);
        const [ix, iy, iz] = spot(xr + jig(k, 3) * 2, 1.6);
        ice.push(new THREE.DodecahedronGeometry(size, 0).scale(1, 1.3, 0.8).rotateY(jig(k, 4) * 6).rotateZ(jig(k, 6) - 0.5).translate(ix, iy + size * 0.5, iz));
      }
    }
    ice.forEach((q) => q.deleteAttribute('uv'));
    g.add(drawn(merge(gear), 0.014));
    if (ice.length) g.add(iced(t, ice, snow, 2));
    if (teeth.length) g.add(iced(t, teeth, snow, 2));
  }
  return g;
}

// ---------- things to land on ----------

/** Shapes made flat and then leaned to follow the slope between their two ends. */
function leaned(t: Terrain, b: Block, parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const geo = merge(parts);
  const p = geo.attributes.position;
  const x = t.centerX(b.z) + b.x;
  const y0 = t.baseHeight(x, b.z);
  const y1 = t.baseHeight(t.centerX(b.z + b.length) + b.x, b.z + b.length);
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    const cx = t.centerX(b.z + z) + b.x;
    p.setXYZ(i, p.getX(i) + cx, p.getY(i) + y0 + ((y1 - y0) * z) / b.length, z + b.z);
  }
  return geo;
}

function block(t: Terrain, b: Block, n: number): THREE.Group {
  const g = new THREE.Group();
  const w = b.halfWidth;
  const h = b.height;
  const l = b.length;
  const parts: THREE.BufferGeometry[] = [];
  if (b.kind === 'container') {
    const count = Math.max(1, Math.round(l / 12.4));
    for (let i = 0; i < count; i++) {
      const color = [RED, BLUE, 0x2f8f5b, ORANGE, 0xd9a52a, 0x7c4a86][(n * 2 + i) % 6];
      const a = (l * i) / count + 0.05;
      const e = (l * (i + 1)) / count - 0.05;
      const mid = (a + e) / 2;
      parts.push(box(w * 2 - 0.3, h + 2, e - a - 0.1, 0, h / 2 - 1.05, mid, color));
      // Folded steel down the sides, and a frame at every corner.
      for (const s of [-1, 1]) {
        for (let z = a + 0.5; z < e - 0.4; z += 0.55) parts.push(box(0.12, h + 1.6, 0.26, s * (w - 0.12), h / 2 - 1.1, z, color));
        for (const q of [a + 0.1, e - 0.1]) parts.push(box(0.3, h + 2, 0.26, s * (w - 0.13), h / 2 - 1, q, DARK));
        parts.push(box(0.26, 0.22, e - a, s * (w - 0.13), h - 0.14, mid, DARK));
      }
      // Doors with lock rods, seen by riders coming down.
      for (const s of [-1, 0, 1]) parts.push(box(0.08, h - 0.5, 0.08, s * w * 0.45, h / 2, a - 0.02, STEEL));
      parts.push(box(w * 1.8, 0.1, 0.1, 0, h * 0.35, a - 0.03, STEEL));
    }
    parts.push(box(w * 2 - 0.1, 0.16, l, 0, h - 0.08, l / 2, WHITE));
    for (let i = 0; i < l / 2.4; i++) parts.push(paint(new THREE.SphereGeometry(0.7, 6, 4).scale(0.5, 0.5, 1.5).translate((i % 2 ? 1 : -1) * (w - 0.1), h - 0.14, i * 2.4 + 0.8), WHITE));
  } else if (b.kind === 'logs') {
    for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - row; i++) parts.push(paint(new THREE.CylinderGeometry(0.42, 0.46, l - jig(i, row) * 1.5, 9).rotateX(Math.PI / 2).translate((i - (5 - row) / 2) * 0.95, 0.35 + row * 0.72, l / 2), i % 2 ? 0x7a5236 : 0x68452e));
    for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - row; i++) parts.push(paint(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 9).rotateX(Math.PI / 2).translate((i - (5 - row) / 2) * 0.95, 0.35 + row * 0.72, 0.7 * jig(i, row)), 0xe0b982));
  } else {
    const r = b.ridge ?? 1;
    // Plank walls.
    for (const s of [-1, 1]) for (let z = 0.3; z < l; z += 0.6) parts.push(box(0.16, h + 1.5 + 0.3 * jig(z, s), 0.54, s * (w - 0.7), h / 2 - 0.9, z, jig(z, s + 4) > 0.6 ? 0x8a5c35 : jig(z, 7) > 0.4 ? TIMBER : 0x74492c));
    for (const z of [0.25, l - 0.25]) {
      for (let x = -w + 0.9; x < w - 0.6; x += 0.56) parts.push(box(0.5, h + 1.5 + r * (1 - Math.abs(x) / w), 0.14, x, (h + r * (1 - Math.abs(x) / w)) / 2 - 0.9, z, jig(x, z) > 0.5 ? TIMBER : 0x8a5c35));
    }
    // A sliding door and a window with light in it.
    parts.push(box(2.6, h * 0.85, 0.1, -w * 0.3, h * 0.42, 0.12, RUST), box(0.14, h * 0.85, 0.12, -w * 0.3, h * 0.42, 0.06, DARK), box(1.3, 1.1, 0.1, w * 0.42, h * 0.55, 0.12, 0xffd97a), box(0.1, 1.1, 0.12, w * 0.42, h * 0.55, 0.08, DARK));
    // The roof is exactly where the boards say it is.
    for (const s of [-1, 1]) {
      const a = Math.atan2(r, w);
      const long = Math.hypot(r, w);
      parts.push(paint(new THREE.BoxGeometry(long, 0.34, l).rotateZ(-s * a).translate((s * w) / 2 - s * Math.sin(a) * 0.17, h + r / 2 - 0.17, l / 2), WHITE));
      parts.push(box(0.2, 0.24, l + 0.3, s * (w - 0.05), h - 0.3, l / 2, TIMBER_DARK));
    }
    for (let z = 2; z < l; z += 4) for (const s of [-1, 1]) parts.push(box(0.16, 0.16, 0.6, s * (w - 0.3), h - 0.55, z, TIMBER_DARK));
  }
  g.add(drawn(leaned(t, b, parts), 0.022));
  return g;
}

// ---------- the lift cable ----------

function cable(t: Terrain, pts: THREE.Vector3[]): THREE.Group {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(pts);
  const parts = [paint(new THREE.TubeGeometry(curve, pts.length * 2, 0.1, 7), DARK)];
  // Yellow sleeves, so the thin line can be read from above.
  const long = curve.getLength();
  for (let s = 1; s < long; s += 7) {
    const a = curve.getPointAt(s / long);
    const b = curve.getPointAt(Math.min(1, (s + 1.6) / long));
    parts.push(beam(a, b, 0.24, 0.24, YELLOW));
  }
  const n = Math.max(2, Math.round(long / 36));
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n);
    const x = p.x - 2.6;
    const y = t.baseHeight(x, p.z);
    const h = p.y - y;
    // A mast to one side with an arm under the cable, and a battery of wheels for it to run on.
    parts.push(tube(0.42, 0.3, h + 1.6, 9, x, y - 0.8, p.z, RUST), box(1.5, 0.5, 1.5, x, y + 0.05, p.z, STEEL));
    parts.push(beam(v(x, p.y - 0.55, p.z), v(p.x + 0.7, p.y - 0.55, p.z), 0.3, 0.3, RUST), beam(v(x, p.y - 2.2, p.z), v(p.x, p.y - 0.7, p.z), 0.16, 0.16, STEEL));
    for (let k = -2; k <= 2; k++) parts.push(paint(new THREE.CylinderGeometry(0.25, 0.25, 0.16, 10).rotateZ(Math.PI / 2).translate(p.x, p.y - 0.36, p.z + k * 0.56), k % 2 ? YELLOW : DARK));
    parts.push(paint(new THREE.SphereGeometry(0.5, 7, 4, 0, 6.3, 0, 1.6).scale(1, 0.5, 1).translate(x, p.y + 0.78, p.z), WHITE));
    for (let r = 0.6; r < h; r += 0.55) parts.push(box(0.5, 0.05, 0.05, x - 0.42, y + r, p.z, DARK));
  }
  // Old chairs still hanging from it, too low to touch.
  for (const f of [0.2, 0.55, 0.78]) {
    const p = curve.getPointAt(f);
    const drop = Math.min(2.6, p.y - t.baseHeight(p.x, p.z) - 1);
    if (drop < 1.4) continue;
    parts.push(beam(v(p.x + 0.3, p.y, p.z), v(p.x + 0.3, p.y - drop, p.z), 0.08, 0.08, STEEL), box(1.7, 0.1, 0.55, p.x - 0.3, p.y - drop, p.z, RED), box(1.7, 0.6, 0.1, p.x - 0.3, p.y - drop + 0.35, p.z - 0.28, RED), box(1.5, 0.12, 0.4, p.x - 0.3, p.y - drop + 0.1, p.z, WHITE));
  }
  g.add(drawn(merge(parts), 0.018));
  return g;
}

// ---------- big scenery ----------

function snowcat(): { geo: THREE.BufferGeometry[]; lights: [number, number, number, number][] } {
  const geo: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    // Tracks: a flat loop with cleats.
    const loop = new THREE.Shape();
    loop.absarc(-2.6, 0.75, 0.75, Math.PI / 2, (Math.PI * 3) / 2, false);
    loop.absarc(2.6, 0.75, 0.75, -Math.PI / 2, Math.PI / 2, false);
    geo.push(paint(new THREE.ExtrudeGeometry(loop, { depth: 1.5, bevelEnabled: false, curveSegments: 6 }).rotateY(Math.PI / 2).translate(s * 1.9 - 0.75, 0, 0), DARK));
    for (let z = -2.9; z <= 2.9; z += 0.58) geo.push(box(1.7, 0.16, 0.16, s * 1.9, 1.55, z, STEEL), box(1.7, 0.16, 0.16, s * 1.9, 0, z, STEEL));
    for (let k = -2; k <= 2; k++) geo.push(paint(new THREE.CylinderGeometry(0.5, 0.5, 0.2, 10).rotateZ(Math.PI / 2).translate(s * 2.7, 0.75, k * 1.15), RED));
  }
  geo.push(box(3, 1, 6.2, 0, 1.9, 0, RED), box(3.1, 0.25, 6.3, 0, 1.45, 0, WHITE), box(2.9, 0.5, 2.9, 0, 2.6, -1.5, 0xb41d26));
  // Cab, leaning forward, all window.
  geo.push(paint(new THREE.CylinderGeometry(1.5, 1.9, 1.7, 4, 1).rotateY(Math.PI / 4).scale(1.05, 1, 0.95).translate(0, 3.2, 1.5), 0x9fd4ef), box(2.5, 0.25, 2.3, 0, 4.1, 1.5, RED), box(2.3, 0.18, 2.1, 0, 4.3, 1.5, WHITE));
  for (const [x, z] of [[-1.2, 0.45], [1.2, 0.45], [-1.2, 2.55], [1.2, 2.55]]) geo.push(beam(v(x * 1.13, 2.35, 1.5 + (z - 1.5) * 1.15), v(x * 0.95, 4.05, 1.5 + (z - 1.5) * 0.92), 0.14, 0.14, DARK));
  // Blade in front, tiller behind, a beacon on top.
  const blade = new THREE.CylinderGeometry(1.1, 1.1, 5.6, 10, 1, true, 2.2, 1.9).rotateZ(Math.PI / 2).translate(0, 1.15, 3.6);
  geo.push(paint(blade, YELLOW), box(5.6, 0.16, 0.3, 0, 0.18, 4.6, STEEL), box(0.3, 0.3, 1.6, -1, 1.1, 3.6, DARK), box(0.3, 0.3, 1.6, 1, 1.1, 3.6, DARK), box(5.2, 0.5, 1, 0, 0.35, -4, STEEL), box(0.3, 0.3, 1.4, 0, 1, -3.5, DARK), tube(0.16, 0.16, 0.3, 8, 0, 4.4, 0.8, ORANGE), tube(0.1, 0.1, 1.3, 7, -1.2, 2.8, -2.2, DARK));
  for (const x of [-0.9, -0.3, 0.3, 0.9]) geo.push(box(0.34, 0.26, 0.2, x, 4.42, 2.5, 0xfff2b8));
  return { geo, lights: [[-0.6, 4.5, 2.8, 9], [0.6, 4.5, 2.8, 9], [0, 4.9, 0.8, 5]] };
}

/** A frozen waterfall: columns that run together down a rock wall. */
function icefall(t: Terrain, s: Scenery, mat: THREE.Material): THREE.Group {
  const list: THREE.BufferGeometry[] = [];
  const side = Math.sign(s.x);
  for (let i = 0; i < 46; i++) {
    const z = s.z + (i / 45 - 0.5) * 34 + (jig(i, 1) - 0.5) * 2;
    const edge = t.centerX(z) + side * (t.halfWidth(z) + 6);
    const foot = t.baseHeight(edge - side * 2, z);
    const top = t.baseHeight(edge + side * 7, z) + 0.6;
    const mid = 1 - Math.abs(i / 45 - 0.5) * 1.5;
    const long = Math.max(3, (top - foot) * (0.55 + 0.5 * mid * jig(i, 2) + 0.3 * mid));
    const r = 0.5 + jig(i, 3) * 1.1;
    const geo = (jig(i, 4) > 0.45 ? new THREE.CylinderGeometry(r, r * 0.35, long, 6, 4) : new THREE.ConeGeometry(r, long, 6, 4).rotateX(Math.PI)).toNonIndexed();
    const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const key = Math.round(p.getX(k) * 7) + 13 * Math.round(p.getY(k) * 7) + 31 * Math.round(p.getZ(k) * 7);
      p.setX(k, p.getX(k) + (jig(key, i) - 0.5) * r * 0.5);
      p.setZ(k, p.getZ(k) + (jig(key, i + 1) - 0.5) * r * 0.5);
    }
    geo.computeVertexNormals();
    geo.deleteAttribute('uv');
    list.push(geo.translate(edge - side * (0.4 + jig(i, 5) * 1.6), top - long / 2, z));
  }
  // The frozen spray it stands in.
  for (let i = 0; i < 14; i++) {
    const z = s.z + (jig(i, 11) - 0.5) * 30;
    const x = t.centerX(z) + side * (t.halfWidth(z) + 3 + jig(i, 12) * 3);
    const q = new THREE.DodecahedronGeometry(1 + jig(i, 13) * 1.8, 0).scale(1, 0.7, 1).translate(x, t.baseHeight(x, z), z);
    q.deleteAttribute('uv');
    list.push(q);
  }
  return iced(t, list, mat, 5);
}

function building(t: Terrain, s: Scenery): THREE.Group {
  const g = new THREE.Group();
  const parts: THREE.BufferGeometry[] = [];
  const x = t.centerX(s.z) + s.x;
  const y = Math.min(...[-9, 0, 9].map((d) => t.baseHeight(x, s.z + d))) - 0.5;
  const plank = (w: number, h: number, d: number, cx: number, cy: number, cz: number): void => {
    for (const e of [-1, 1]) {
      for (let q = -d / 2 + 0.4; q < d / 2; q += 0.8) parts.push(box(0.2, h, 0.72, cx + (e * w) / 2, cy + h / 2, cz + q, jig(q, e) > 0.5 ? TIMBER : 0x82552f));
      for (let q = -w / 2 + 0.4; q < w / 2; q += 0.8) parts.push(box(0.72, h, 0.2, cx + q, cy + h / 2, cz + (e * d) / 2, jig(q, e + 2) > 0.5 ? TIMBER : 0x82552f));
    }
  };
  const roof = (w: number, d: number, rise: number, cx: number, cy: number, cz: number): void => {
    for (const e of [-1, 1]) {
      const a = Math.atan2(rise, w / 2);
      const long = Math.hypot(rise, w / 2) + 1.2;
      parts.push(paint(new THREE.BoxGeometry(long, 0.25, d + 2).rotateZ(-e * a).translate(cx + (e * w) / 4, cy + rise / 2, cz), RUST), paint(new THREE.BoxGeometry(long - 0.2, 0.55, d + 1.6).rotateZ(-e * a).translate(cx + (e * w) / 4, cy + rise / 2 + 0.38, cz), WHITE));
    }
    for (const e of [-1, 1]) {
      const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rise)]);
      parts.push(paint(new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: false }).translate(cx, cy, cz + (e * d) / 2 - 0.1), 0x74492c));
    }
  };
  const toward = -Math.sign(s.x); // where the riders are
  if (s.kind === 'station') {
    plank(13, 7, 18, 0, 0, 0);
    roof(14, 18, 3.6, 0, 7, 0);
    // The great wheel the cable once ran around, out on a frame over the run.
    const cx = toward * 10;
    parts.push(beam(v(0, 7.2, 4), v(cx * 1.3, 7.2, 4), 0.5, 0.5, STEEL), beam(v(0, 7.2, -4), v(cx * 1.3, 7.2, -4), 0.5, 0.5, STEEL));
    for (const e of [-4, 4]) parts.push(tube(0.35, 0.3, 8, 8, cx * 1.25, -0.6, e, RUST));
    parts.push(paint(new THREE.TorusGeometry(3.6, 0.3, 6, 24).rotateX(Math.PI / 2).translate(cx, 6.6, 0), YELLOW), tube(0.5, 0.5, 1.4, 10, cx, 6, 0, DARK));
    for (let i = 0; i < 6; i++) parts.push(beam(v(cx, 6.6, 0), v(cx + Math.cos(i * 1.047) * 3.5, 6.6, Math.sin(i * 1.047) * 3.5), 0.2, 0.2, RUST));
    for (const q of [-5, 0, 5]) parts.push(box(0.15, 1.5, 2, toward * 6.62, 4, q, 0xffd97a), box(0.2, 1.5, 0.14, toward * 6.65, 4, q, DARK));
  } else {
    plank(16, 8, 26, 0, 0, 0);
    roof(17, 26, 5, 0, 8, 0);
    plank(7, 5, 12, toward * 10, 0, 3);
    roof(8, 12, 2.4, toward * 10, 5, 3);
    parts.push(tube(0.9, 0.7, 17, 10, -toward * 4, 0, -8, RUST), tube(0.95, 0.95, 0.5, 10, -toward * 4, 15, -8, DARK));
    // The saw itself, as tall as a house, for a sign.
    const blade = new THREE.Shape();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const r = i % 3 === 0 ? 4.6 : i % 3 === 1 ? 4.1 : 3.95;
      if (i) blade.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else blade.moveTo(r, 0);
    }
    parts.push(paint(new THREE.ExtrudeGeometry(blade, { depth: 0.25, bevelEnabled: false }).translate(0, 14.5, -14.2), 0xaab4c6), tube(0.25, 0.2, 12, 7, 0, 3, -13.7, DARK), paint(new THREE.CylinderGeometry(1, 1, 0.5, 14).rotateX(Math.PI / 2).translate(0, 14.5, -14.1), RED));
    for (let p = 0; p < 2; p++) for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - row; i++) parts.push(paint(new THREE.CylinderGeometry(0.5, 0.55, 11, 8).rotateX(Math.PI / 2).translate(toward * (9 + (i - (5 - row) / 2) * 1.1), 0.9 + row * 0.9, -12 - p * 13), (i + row) % 2 ? 0x7a5236 : 0x68452e));
  }
  g.add(drawn(merge(parts), 0.03));
  const word = banner(s.kind === 'station' ? 'SCRAP YARD' : 'KNUCKLE LUMBER', 11, 1.8, '#a84f2c', '#ffffff');
  word.rotation.y = Math.PI;
  word.position.set(0, s.kind === 'station' ? 6 : 6.6, s.kind === 'station' ? -9.35 : -13.4);
  g.add(word);
  g.position.set(x, y, s.z);
  g.rotation.y = s.yaw ?? 0;
  return g;
}

/** A yard crane whose arm reaches over the run with a container on the hook. */
function crane(t: Terrain, s: Scenery): THREE.Group {
  const g = new THREE.Group();
  const x = t.centerX(s.z) + s.x;
  const y = t.baseHeight(x, s.z) - 1;
  const way = -Math.sign(s.x);
  const h = 27;
  const reach = 56;
  const parts = [...mast(h, 2.2, YELLOW), box(3.2, 2.4, 3, 0, h + 1.2, 0, YELLOW), box(2.4, 1.2, 0.1, way * 0.3, h + 1.5, -1.55, 0x9fd4ef)];
  parts.push(...mast(reach, 1.6, YELLOW).map((p) => p.rotateZ(-way * (Math.PI / 2)).translate(0, h + 3, 0)), ...mast(14, 1.6, YELLOW).map((p) => p.rotateZ(way * (Math.PI / 2)).translate(0, h + 3, 0)));
  parts.push(box(3, 3, 2.4, -way * 12, h + 1.6, 0, STEEL), tube(0.3, 0.2, 8, 6, 0, h + 3, 0, YELLOW), beam(v(0, h + 11, 0), v(way * reach * 0.8, h + 3.8, 0), 0.1, 0.1, DARK), beam(v(0, h + 11, 0), v(-way * 12, h + 3.8, 0), 0.1, 0.1, DARK));
  const hx = way * 38;
  const hang = h - 9;
  for (const q of [-4.5, 4.5]) parts.push(beam(v(hx, h + 2, 0), v(hx, hang + 2.7, q), 0.09, 0.09, DARK));
  parts.push(box(2.6, 2.7, 11, hx, hang + 1.3, 0, BLUE), box(2.7, 0.3, 11.1, hx, hang + 2.7, 0, WHITE));
  for (let q = -5; q <= 5; q += 0.6) for (const e of [-1, 1]) parts.push(box(0.1, 2.5, 0.28, hx + e * 1.33, hang + 1.3, q, BLUE));
  g.add(drawn(merge(parts), 0.025));
  g.position.set(x, y, s.z);
  return g;
}

/** The wall of light behind the finish. */
function screen(t: Terrain, s: Scenery): THREE.Group {
  const g = new THREE.Group();
  const x = t.centerX(s.z) + s.x;
  const parts: THREE.BufferGeometry[] = [];
  for (const e of [-1, 1]) parts.push(...mast(24, 2.4, DARK).map((p) => p.translate(e * 21, 0, 0)), box(5, 9, 4, e * 27, 4, 0, DARK), box(4.4, 3.6, 0.2, e * 27, 6, -2.05, STEEL), box(4.4, 3.6, 0.2, e * 27, 2, -2.05, STEEL));
  parts.push(box(41, 15, 1, 0, 15, 0, 0x15151d), box(42, 0.6, 1.6, 0, 22.9, 0, STEEL), box(42, 0.5, 1.4, 0, 23.4, 0, WHITE), box(42, 0.6, 1.6, 0, 7.2, 0, STEEL));
  g.add(drawn(merge(parts), 0.04));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(39, 13.4), new THREE.MeshBasicMaterial({ map: signTexture(t.course.sections[t.course.sections.length - 1].name.toUpperCase(), '#d8262f', '#ffc928', 39 / 13.4), fog: false }));
  face.rotation.y = Math.PI;
  face.position.set(0, 15, -0.6);
  g.add(face);
  g.position.set(x, t.baseHeight(x, s.z) - 1, s.z);
  return g;
}

// ---------- the bridge ----------

function trestle(t: Terrain, d: Deck): THREE.Group {
  const parts: THREE.BufferGeometry[] = [];
  const cx = (z: number): number => t.centerX(z) + d.x;
  const top = (z: number): number => t.height(cx(z), z);
  const from = d.z + 0.01;
  const to = d.z + d.length - 0.01;
  const spot = (x: number, z: number, y = 0): THREE.Vector3 => v(cx(z) + x, top(z) + y, z);
  const w = d.halfWidth;
  // Planks, with snow trodden into the middle.
  for (let z = from; z < to; z += 0.9) parts.push(beam(spot(-w, z, -0.16), spot(w, z, -0.16), 0.84, 0.3, jig(z) > 0.5 ? TIMBER : 0x8a5c35));
  for (const s of [-1, 1]) {
    for (let z = from, i = 0; z < to - 3; z += 4, i++) {
      const q = Math.min(to, z + 4);
      const x = s * (w - 0.1);
      parts.push(beam(spot(x, z, -0.55), spot(x, q, -0.55), 0.4, 0.7, RUST), beam(spot(x, z, -3.6), spot(x, q, -3.6), 0.3, 0.4, RUST));
      parts.push(beam(spot(x, z, -0.6), spot(x, z, -3.6), 0.22, 0.22, RUST), beam(spot(x, i % 2 ? z : q, -0.8), spot(x, i % 2 ? q : z, -3.5), 0.18, 0.18, STEEL));
      // Railings with cloth on them, so nobody falls in.
      parts.push(beam(spot(x, z, 0), spot(x, z, 1.3), 0.14, 0.14, DARK), beam(spot(x, z, 1.25), spot(x, q, 1.25), 0.12, 0.12, YELLOW), beam(spot(x, z + 0.1, 0.65), spot(x, q - 0.1, 0.65), 0.05, 0.9, [RED, WHITE, BLUE][i % 3]));
      // And a low rope inside, to keep the lane open.
      parts.push(beam(spot(s * (w - 2.5), z, 0), spot(s * (w - 2.5), z, 1), 0.1, 0.1, ORANGE), beam(spot(s * (w - 2.5), z, 0.9), spot(s * (w - 2.5), q, 0.9), 0.05, 0.05, RED));
    }
  }
  // Portals at both ends, tall enough to show over the ramp beside the bridge.
  for (const z of [from + 1, to - 1]) {
    for (const s of [-1, 1]) parts.push(beam(spot(s * (w + 0.4), z, -3), spot(s * (w + 0.4), z, 19), 0.8, 0.8, RUST));
    for (const y of [12, 18.5]) parts.push(beam(spot(-w - 1.4, z, y), spot(w + 1.4, z, y), 0.7, 0.9, y > 15 ? YELLOW : RUST));
    parts.push(beam(spot(-w, z, 12), spot(w, z, 18), 0.35, 0.35, STEEL), beam(spot(w, z, 12), spot(-w, z, 18), 0.35, 0.35, STEEL));
  }
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) {
    // The cables hang low in the middle.
    const y = (k: number): number => 4 + 15 * (k / 5 - 1) ** 2;
    const z = (k: number): number => from + 1 + ((to - from - 2) * k) / 10;
    parts.push(beam(spot(s * (w + 0.4), z(i), y(i)), spot(s * (w + 0.4), z(i + 1), y(i + 1)), 0.22, 0.22, DARK), beam(spot(s * (w + 0.4), z(i), 0), spot(s * (w + 0.4), z(i), y(i)), 0.08, 0.08, DARK));
  }
  // Towers of timber standing in the river.
  for (const f of [0.22, 0.5, 0.78]) {
    const z = from + (to - from) * f;
    const foot = t.baseHeight(cx(z), z) - 1;
    const high = top(z) - 3.8 - foot;
    const leg = (s: number, e: number, k: number): THREE.Vector3 => v(cx(z) + s * (w - 1 + (1 - k) * 3), foot + high * k, z + e * (1.6 + (1 - k) * 1.6));
    const n = Math.max(2, Math.round(high / 7));
    for (const e of [-1, 1]) {
      for (const s of [-1, 1]) parts.push(beam(leg(s, e, 0), leg(s, e, 1), 0.5, 0.5, TIMBER_DARK));
      for (let k = 0; k < n; k++) parts.push(beam(leg(-1, e, k / n), leg(1, e, (k + 1) / n), 0.24, 0.24, TIMBER), beam(leg(1, e, k / n), leg(-1, e, (k + 1) / n), 0.24, 0.24, TIMBER), beam(leg(-1, e, (k + 1) / n), leg(1, e, (k + 1) / n), 0.3, 0.3, TIMBER_DARK));
    }
  }
  return drawn(merge(parts), 0.02);
}

// ---------- people ----------

const JACKETS = [RED, 0x2c7be0, YELLOW, 0x2f9e62, ORANGE, 0x8f4fc0, 0xe85a9b, 0x19b3b8];
const SKIN = [0xf0c19c, 0xc98a5c, 0x8d5a3b, 0x5d3a28];

/** Someone in a big jacket. Arms up, or one arm up, or hands in pockets. */
function fan(n: number): THREE.BufferGeometry {
  const jacket = JACKETS[n % JACKETS.length];
  const skin = SKIN[(n * 3 + 1) % 4];
  const parts = [box(0.2, 0.75, 0.24, -0.13, 0.37, 0, DARK), box(0.2, 0.75, 0.24, 0.13, 0.37, 0, DARK), paint(new THREE.CylinderGeometry(0.24, 0.33, 0.72, 7).translate(0, 1.08, 0), jacket), paint(new THREE.SphereGeometry(0.19, 7, 5).translate(0, 1.6, 0), skin), paint(new THREE.SphereGeometry(0.21, 7, 4, 0, 6.3, 0, 1.5).translate(0, 1.64, 0), JACKETS[(n + 3) % 8]), paint(new THREE.SphereGeometry(0.07, 5, 3).translate(0, 1.87, 0), WHITE)];
  for (const s of [-1, 1]) {
    const up = n % 3 === 0 || (n % 3 === 1 && s > 0);
    parts.push(paint(new THREE.CylinderGeometry(0.07, 0.09, 0.66, 5).translate(0, up ? 0.33 : -0.3, 0).rotateZ(-s * (up ? 0.35 : 0.3) * (up ? 1 : -1)).translate(s * 0.27, 1.32, 0), jacket));
    if (up) parts.push(paint(new THREE.SphereGeometry(0.1, 5, 4).translate(s * 0.5, 1.98, 0), DARK));
  }
  return merge(parts);
}

const KINDS = 8;

function crowds(t: Terrain): { still: THREE.Group; jumping: { group: THREE.Group; phase: number }[] } {
  const still = new THREE.Group();
  const spots: { at: THREE.Matrix4; z: number; kind: number }[] = [];
  const add = (c: Crowd, n: number): void => {
    const side = Math.sign(c.x) || 1;
    const rows = c.tiers ?? 0;
    for (let i = 0; i < c.count; i++) {
      const z = c.z + c.length * ((i + jig(i, n)) / c.count);
      const row = rows ? i % rows : 0;
      const xr = rows ? c.x + side * ((row / rows) * 2 - 1) * c.halfWidth : c.x + (jig(i, n + 9) * 2 - 1) * c.halfWidth;
      const x = t.centerX(z) + xr;
      const y = rows ? t.baseHeight(t.centerX(z) + c.x - side * c.halfWidth, z) + 1.2 + row * 1.1 : t.height(x, z);
      spots.push({ at: place(x, y - 0.03, z, -side * (Math.PI / 2 + 0.5) + (jig(i, n + 3) - 0.5) * 0.9, 0.95 + jig(i, n + 5) * 0.22), z, kind: Math.floor(jig(i, n + 7) * KINDS) });
    }
    if (!rows) return;
    // A stand of benches on a steel frame.
    const parts: THREE.BufferGeometry[] = [];
    for (let z = c.z - 2; z < c.z + c.length + 2; z += 6) {
      const q = z + 5.9;
      const y = (d: number): number => t.baseHeight(t.centerX(d) + c.x - side * c.halfWidth, d);
      const spot = (xr: number, d: number, h: number): THREE.Vector3 => v(t.centerX(d) + xr, y(d) + h, d);
      for (let r = 0; r < rows; r++) {
        const xr = c.x + side * ((r / rows) * 2 - 1) * c.halfWidth;
        parts.push(beam(spot(xr, z, 1.05 + r * 1.1), spot(xr, q, 1.05 + r * 1.1), (c.halfWidth * 2) / rows, 0.18, r % 2 ? STEEL : 0x8b96ad));
        parts.push(beam(spot(xr, z, -1.5), spot(xr, z, 1 + r * 1.1), 0.14, 0.14, DARK));
      }
      parts.push(beam(spot(c.x - side * (c.halfWidth + 0.9), z, 0.9), spot(c.x - side * (c.halfWidth + 0.9), q, 0.9), 0.12, 1.5, [RED, 0x1d3f9e, YELLOW][Math.round(z / 6) % 3 < 0 ? 0 : Math.round(z / 6) % 3]));
    }
    still.add(drawn(merge(parts), 0.025));
  };
  (t.course.crowds ?? []).forEach(add);
  const jumping: { group: THREE.Group; phase: number }[] = [];
  for (let k = 0; k < KINDS; k++) {
    const geo = fan(k);
    const hull = hullOf(geo);
    for (const l of byChunk(spots.filter((s) => s.kind === k), (s) => s.z)) jumping.push({ group: many(geo, pen, hull, 0.014, l.map((s) => s.at)), phase: k * 1.9 });
  }
  return { still, jumping };
}

// ---------- all of it ----------

export interface Sets {
  pieces: THREE.Object3D[];
  /** Pieces that move, with the speed of their hop. */
  jumping: { group: THREE.Group; phase: number }[];
}

export function buildSets(t: Terrain, snow: THREE.Material): Sets {
  const c = t.course;
  const pieces: THREE.Object3D[] = [];
  const take = (g: THREE.Object3D): void => void pieces.push(...[...g.children]);
  for (const cave of c.caves ?? []) take(cavern(t, cave, snow));
  take(cornices(t, snow));
  for (const m of c.markers ?? []) {
    const x = t.centerX(m.z) + m.x;
    pieces.push(drawn(merge(marker(x, t.baseHeight(x, m.z), m.z, Math.sign(m.x) || 1)), 0.014));
  }
  (c.blocks ?? []).forEach((b, i) => pieces.push(block(t, b, i)));
  c.rails.forEach((r, i) => {
    if (r.cable !== undefined) pieces.push(cable(t, t.rails[i].points.map((p) => v(p.x, p.y, p.z))));
  });
  for (const s of c.scenery ?? []) {
    if (s.kind === 'icefall') pieces.push(icefall(t, s, snow));
    else if (s.kind === 'station' || s.kind === 'sawmill') pieces.push(building(t, s));
    else if (s.kind === 'crane') pieces.push(crane(t, s));
    else if (s.kind === 'screen') pieces.push(screen(t, s));
    else {
      const cat = snowcat();
      const g = drawn(merge(cat.geo), 0.022);
      for (const [x, y, z, size] of cat.lights) g.add(glow(x, y, z, size, 0xffc46b));
      const x = t.centerX(s.z) + s.x;
      g.position.set(x, t.baseHeight(x, s.z) - 0.1, s.z);
      // Facing up the hill, lamps toward the riders.
      g.rotation.set(Math.atan2(t.baseHeight(x, s.z + 2) - t.baseHeight(x, s.z - 2), 4), Math.PI + (s.yaw ?? 0), 0, 'YXZ');
      pieces.push(g);
    }
  }
  for (const d of (c.decks ?? []).filter((q) => q.built)) pieces.push(trestle(t, d));
  const steps = putPodium(t, false, (geo) => drawn(geo, 0.02));
  if (steps) pieces.push(steps);
  const people = crowds(t);
  take(people.still);
  // Tall flags beside everyone who watches.
  const flags = (c.crowds ?? []).flatMap((q) => [0, 0.5, 1].map((f) => {
    const z = q.z + q.length * f;
    const x = t.centerX(z) + q.x + Math.sign(q.x) * (q.halfWidth + 1.2);
    return feather(6, f === 0.5 ? RED : YELLOW).translate(x, t.height(x, z), z);
  }));
  for (const f of flags) pieces.push(drawn(f, 0.018));
  return { pieces, jumping: people.jumping };
}
