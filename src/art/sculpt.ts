// Turns simple shapes into one merged, skinned mesh. Every vertex carries its bone weights,
// its color, how thick its ink line is, and whether it is lit, skin or painted face.
// A whole rider ends up as two draw calls: the colored mesh and its ink outline.

import * as THREE from 'three';

export type Weights = ReadonlyArray<readonly [number, number]>; // [bone, weight]
export type Color = number;

export interface PieceOptions {
  ink?: number; // outline thickness, 1 is normal, 0 is none
  unlit?: number; // 1 ignores the light
  skin?: boolean; // takes part in blushing and rage
}

interface Vert {
  p: THREE.Vector3;
  w: Weights;
  uv?: readonly [number, number]; // face paint coordinates
}

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const linear = new THREE.Color();

// Racing riders use a lighter copy of the same model. 1 is full detail.
let detail = 1;
export function setDetail(k: number): void {
  detail = k;
}
export const coarse = (n: number, least: number) => (detail === 1 ? n : Math.max(Math.min(n, least), Math.round(n * detail)));

export class Sculpt {
  private pos: number[] = [];
  private nrm: number[] = [];
  private col: number[] = [];
  private info: number[] = [];
  private face: number[] = [];
  private bi: number[] = [];
  private bw: number[] = [];
  private index: number[] = [];

  private push(p: THREE.Vector3, n: THREE.Vector3, w: Weights, color: Color, o: PieceOptions, uv?: readonly [number, number]): number {
    const id = this.pos.length / 3;
    this.pos.push(p.x, p.y, p.z);
    this.nrm.push(n.x, n.y, n.z);
    linear.set(color);
    this.col.push(linear.r, linear.g, linear.b);
    this.info.push(o.ink ?? 1, o.unlit ?? 0, o.skin ? 1 : 0);
    this.face.push(uv ? uv[0] : 0.002, uv ? uv[1] : 0.002);
    let sum = 0;
    for (let i = 0; i < 4; i++) sum += w[i]?.[1] ?? 0;
    for (let i = 0; i < 4; i++) {
      this.bi.push(w[i]?.[0] ?? 0);
      this.bw.push((w[i]?.[1] ?? 0) / (sum || 1));
    }
    return id;
  }

  // A sheet of quads. With wrap, the last column joins the first. Color can change per quad,
  // which gives hard color edges while the shading stays smooth.
  grid(
    rows: number,
    cols: number,
    at: (row: number, col: number) => Vert,
    color: Color | ((row: number, col: number) => Color),
    o: PieceOptions & { wrap?: boolean; flip?: boolean } = {},
  ): void {
    const across = o.wrap ? cols : cols + 1;
    const verts: Vert[] = [];
    for (let r = 0; r <= rows; r++) for (let c = 0; c < across; c++) verts.push(at(r, c));
    const key = (p: THREE.Vector3) => `${Math.round(p.x * 2e4)},${Math.round(p.y * 2e4)},${Math.round(p.z * 2e4)}`;
    const keys = verts.map((v) => key(v.p));
    const sums = new Map<string, THREE.Vector3>();
    for (const k of keys) if (!sums.has(k)) sums.set(k, new THREE.Vector3());
    const tris: [number, number, number, number][] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * across + c;
        const b = r * across + ((c + 1) % across);
        const d = a + across;
        const e = b + across;
        const q = r * cols + c;
        if (o.flip) tris.push([a, d, b, q], [b, d, e, q]);
        else tris.push([a, b, d, q], [b, e, d, q]);
      }
    }
    const good: typeof tris = [];
    for (const t of tris) {
      const [a, b, c] = t;
      tmpA.subVectors(verts[b].p, verts[a].p);
      tmpB.subVectors(verts[c].p, verts[a].p);
      tmpA.cross(tmpB);
      if (tmpA.lengthSq() < 1e-16) continue;
      good.push(t);
      for (const i of [a, b, c]) sums.get(keys[i])!.add(tmpA);
    }
    for (const n of sums.values()) n.normalize();
    const made = new Map<string, number>();
    const pick = typeof color === 'number' ? () => color : color;
    for (const [a, b, c, q] of good) {
      const tint = pick(Math.floor(q / cols), q % cols);
      for (const i of [a, b, c]) {
        const k = `${i}:${tint}`;
        let id = made.get(k);
        if (id === undefined) {
          id = this.push(verts[i].p, sums.get(keys[i])!, verts[i].w, tint, o, verts[i].uv);
          made.set(k, id);
        }
        this.index.push(id);
      }
    }
  }

  // Any ready made shape, fixed to one bone.
  solid(geo: THREE.BufferGeometry, m: THREE.Matrix4, bone: number, color: Color, o: PieceOptions = {}): void {
    const p = geo.getAttribute('position');
    const n = geo.getAttribute('normal');
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const flip = m.determinant() < 0;
    const w: Weights = [[bone, 1]];
    const first = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      tmpA.fromBufferAttribute(p, i).applyMatrix4(m);
      tmpB.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.push(tmpA, tmpB, w, color, o);
    }
    const count = geo.index ? geo.index.count : p.count;
    for (let i = 0; i < count; i += 3) {
      const a = first + (geo.index ? geo.index.getX(i) : i);
      const b = first + (geo.index ? geo.index.getX(i + 1) : i + 1);
      const c = first + (geo.index ? geo.index.getX(i + 2) : i + 2);
      if (flip) this.index.push(a, c, b);
      else this.index.push(a, b, c);
    }
    geo.dispose();
  }

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  get triangleCount(): number {
    return this.index.length / 3;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.info, 3));
    g.setAttribute('aFace', new THREE.Float32BufferAttribute(this.face, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bi, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.bw, 4));
    g.setIndex(this.index);
    return g;
  }
}

// ---------- curves ----------

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function smooth(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// A smooth line through rows of numbers. The first number in each row is the position.
// Two rows at the same position make a hard step.
export function table(given: readonly (readonly number[])[]): (t: number) => number[] {
  const wide = Math.max(...given.map((r) => r.length));
  const rows = given.map((r) => (r.length === wide ? r : [...r, ...new Array<number>(wide - r.length).fill(0)]));
  return (t) => {
    const n = rows.length;
    if (t <= rows[0][0]) return rows[0].slice(1);
    if (t >= rows[n - 1][0]) return rows[n - 1].slice(1);
    let i = 0;
    while (i < n - 2 && t >= rows[i + 1][0]) i++;
    const a = rows[i];
    const b = rows[i + 1];
    const h = b[0] - a[0];
    if (h < 1e-9) return b.slice(1);
    const u = (t - a[0]) / h;
    const before = i > 0 && a[0] - rows[i - 1][0] > 1e-6 ? rows[i - 1] : null;
    const after = i < n - 2 && rows[i + 2][0] - b[0] > 1e-6 ? rows[i + 2] : null;
    const out: number[] = [];
    for (let k = 1; k < a.length; k++) {
      const s = (b[k] - a[k]) / h;
      // Flat tangents at peaks so the curve never overshoots its rows.
      const sa = before ? (a[k] - before[k]) / (a[0] - before[0]) : s;
      const sb = after ? (after[k] - b[k]) / (after[0] - b[0]) : s;
      const ma = sa * s <= 0 ? 0 : (2 * sa * s) / (sa + s);
      const mb = sb * s <= 0 ? 0 : (2 * sb * s) / (sb + s);
      const u2 = u * u;
      const u3 = u2 * u;
      out.push((2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * h * ma + (-2 * u3 + 3 * u2) * b[k] + (u3 - u2) * h * mb);
    }
    return out;
  };
}

// ---------- lofts: tubes with a changing cross section ----------

export interface LoftSpec {
  path: (t: number) => THREE.Vector3;
  size: (t: number) => number[]; // half width, half depth, then optional forward shift
  weights: (t: number) => Weights;
  front: THREE.Vector3; // which way angle 0 points
  t0: number;
  t1: number;
  square?: number; // 2 is round, higher is boxier
  relief?: (t: number, ang: number) => number; // folds, ribs and other bumps
}

export class Loft {
  private side = new THREE.Vector3();
  private fwd = new THREE.Vector3();
  private tan = new THREE.Vector3();
  constructor(readonly s: LoftSpec) {}

  // Angle 0 is the front, a quarter turn is the rider's left.
  point(t: number, ang: number, push = 0): THREE.Vector3 {
    const s = this.s;
    const e = 1e-3;
    const c = s.path(t);
    this.tan.subVectors(s.path(Math.min(s.t1, t + e)), s.path(Math.max(s.t0, t - e))).normalize();
    this.side.crossVectors(this.tan, s.front).normalize();
    this.fwd.crossVectors(this.side, this.tan).normalize();
    const [rx, rz, shift = 0] = s.size(t);
    let x = Math.sin(ang);
    let z = Math.cos(ang);
    if (s.square && s.square !== 2) {
      const k = Math.pow(Math.pow(Math.abs(x), s.square) + Math.pow(Math.abs(z), s.square), -1 / s.square);
      x *= k;
      z *= k;
    }
    if (s.relief) push += s.relief(t, ang);
    return c.addScaledVector(this.side, x * (rx + push)).addScaledVector(this.fwd, z * (rz + push) + shift);
  }

  emit(sc: Sculpt, color: Color | ((t: number, ang: number) => Color), o: PieceOptions & { rows?: number; cols?: number; cap0?: number; cap1?: number; stops?: number[]; exact?: boolean } = {}): void {
    const s = this.s;
    const cols = o.exact ? o.cols! : coarse(o.cols ?? 18, (o.cols ?? 18) >= 20 ? 12 : 6);
    const n = o.exact ? o.rows! : coarse(o.rows ?? 14, 3);
    const ts: number[] = [];
    for (let i = 0; i <= n; i++) ts.push(mix(s.t0, s.t1, i / n));
    for (const x of o.stops ?? []) ts.push(x - 1e-5, x + 1e-5);
    ts.sort((a, b) => a - b);
    // Each row is a position along the tube, a shrink factor and a push along it for round ends.
    const rows: { t: number; k: number; slide: number }[] = [];
    const cap = (t: number, len: number, dir: number): { t: number; k: number; slide: number }[] =>
      (detail < 1 ? [90, 40] : [90, 70, 50, 30, 12]).map((d) => {
        const a = (d * Math.PI) / 180;
        return { t, k: Math.cos(a), slide: dir * Math.sin(a) * len };
      });
    rows.push(...cap(s.t0, o.cap0 ?? 0, -1));
    for (const t of ts) rows.push({ t, k: 1, slide: 0 });
    rows.push(...cap(s.t1, o.cap1 ?? 0, 1).reverse());
    const pick = typeof color === 'number' ? () => color : (r: number, c: number) => color((rows[r].t + rows[r + 1].t) / 2, ((c + 0.5) / cols) * Math.PI * 2);
    sc.grid(
      rows.length - 1,
      cols,
      (r, c) => {
        const row = rows[r];
        const p = this.point(row.t, (c / cols) * Math.PI * 2);
        if (row.k !== 1) {
          const [, , shift = 0] = s.size(row.t);
          const mid = s.path(row.t).addScaledVector(this.fwd, shift);
          p.sub(mid).multiplyScalar(Math.max(0, row.k)).add(mid).addScaledVector(this.tan, row.slide);
        }
        return { p, w: s.weights(row.t) };
      },
      pick,
      { ...o, wrap: true },
    );
  }

  // A pen stroke on the surface, thick in the middle and thin at both ends. Points are [t, angle].
  // Race models leave these out.
  stroke(sc: Sculpt, pts: readonly (readonly [number, number])[], wide: number, color: Color, o: PieceOptions & { lift?: number; rows?: number; even?: boolean } = {}): void {
    if (detail < 1) return;
    const at = table(pts.map((p, i) => [i / (pts.length - 1), p[0], p[1]]));
    const rows = o.rows ?? 14;
    const e = 0.01;
    sc.grid(
      rows,
      2,
      (r, c) => {
        const u = r / rows;
        const [t, a] = at(u);
        const [t1, a1] = at(Math.min(1, u + e));
        const [t2, a2] = at(Math.max(0, u - e));
        // Measure both directions on the real surface so the line keeps its width.
        const long = this.s.path(Math.min(this.s.t1, t + e)).distanceTo(this.s.path(Math.max(this.s.t0, t - e))) / (2 * e) || 1;
        const round = (this.s.size(t)[0] + this.s.size(t)[1]) / 2;
        const dt = (t1 - t2) * long;
        const da = (a1 - a2) * round;
        const len = Math.hypot(dt, da) || 1;
        const w = wide * (o.even ? 1 : Math.pow(Math.sin(Math.PI * clamp(u, 0.02, 0.98)), 0.7)) * (c - 1);
        const q = clamp(t + ((-da / len) * w) / long, this.s.t0, this.s.t1);
        return { p: this.point(q, a + ((dt / len) * w) / round, o.lift ?? 0.0025), w: this.s.weights(q) };
      },
      color,
      { ink: 0, unlit: 1, ...o },
    );
  }

  // A panel that hugs the surface: stripes, zippers, lapels, pockets, logos.
  patch(
    sc: Sculpt,
    t0: number,
    t1: number,
    a0: number | ((u: number) => number),
    a1: number | ((u: number) => number),
    color: Color | ((u: number, v: number) => Color),
    o: PieceOptions & { lift?: number; rows?: number; cols?: number } = {},
  ): void {
    const rows = coarse(o.rows ?? 6, 3) + 2;
    const cols = coarse(o.cols ?? 6, (o.cols ?? 6) >= 6 ? 4 : 1) + 2;
    const lift = o.lift ?? 0.008;
    const fa = typeof a0 === 'number' ? () => a0 : a0;
    const fb = typeof a1 === 'number' ? () => a1 : a1;
    const pick = typeof color === 'number' ? color : (r: number, c: number) => color(clamp((r - 0.5) / (rows - 2)), clamp((c - 0.5) / (cols - 2)));
    sc.grid(
      rows,
      cols,
      (r, c) => {
        const u = clamp((r - 1) / (rows - 2));
        const q = clamp((c - 1) / (cols - 2));
        const edge = r === 0 || c === 0 || r === rows || c === cols;
        const t = mix(t0, t1, u);
        return { p: this.point(t, mix(fa(u), fb(u), q), edge ? -0.012 : lift), w: this.s.weights(t) };
      },
      pick,
      { ink: 0.45, ...o, flip: t1 < t0 },
    );
  }
}

// A tube along a free curve, for hair locks, straps and tape.
export function strand(
  sc: Sculpt,
  pts: THREE.Vector3[],
  size: (u: number) => number[],
  weights: Weights | ((u: number) => Weights),
  color: Color | ((t: number, ang: number) => Color),
  o: PieceOptions & { rows?: number; cols?: number; front?: THREE.Vector3; cap0?: number; cap1?: number } = {},
): Loft {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const w = typeof weights === 'function' ? weights : () => weights;
  const loft = new Loft({
    path: (t) => curve.getPoint(clamp(t)),
    size,
    weights: w,
    front: o.front ?? new THREE.Vector3(0.13, 0.2, 1).normalize(),
    t0: 0,
    t1: 1,
  });
  loft.emit(sc, color, { rows: 8, cols: 8, ...o });
  return loft;
}
