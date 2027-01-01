// The tailor's shop: heads, hands, sleeves, trousers, boots, boards and skis.
// Outfits in outfits.ts put these together into eight different people.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FACE_SPAN } from './face';
import { ANKLE, ARM_DIR, B, BoneName, Build, Rest, TailSpec } from './rig';
import { Color, Loft, PieceOptions, Sculpt, Weights, clamp, coarse, mix, smooth, strand, table } from './sculpt';
import type { Look, Ride } from './cast';

export type Side = 'L' | 'R';
export const SIDES: readonly Side[] = ['L', 'R'];
export const sgn = (s: Side) => (s === 'L' ? 1 : -1);
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const PEN_INK = 0x1d1a24;
const fine = () => coarse(100, 0) === 100; // the close up model, not the race one
const UP = V(0, 1, 0);
const FRONT = V(0, 0, 1);

export function shade(color: number, k: number): number {
  const c = new THREE.Color(color);
  return k <= 1 ? c.multiplyScalar(k).getHex() : c.lerp(new THREE.Color(0xffffff), k - 1).getHex();
}

export interface HeadShape {
  w: number;
  h: number;
  d: number;
  jaw: number; // wider jaw
  chin: number; // chin pushed forward
  cheek: number;
  square: number; // 0 round, 1 blocky lower face
  tuck?: number; // pulls locks of hair in to fit a narrower head
  nose?: number; // 1 is an ordinary nose
  real?: number; // 1 sculpts a believable face into the head
  angle?: number; // 1 gives a hard jaw corner that runs straight down to a narrow chin
}
const bump = (x: number, at: number, wide: number) => Math.exp(-(((x - at) / wide) ** 2));
// A believable face: brow, eye sockets, nose, cheekbones, lips and chin, in head radius units.
function features(az: number, y: number, k: number, big: number): number {
  const a = Math.abs(az);
  const nose = smooth(0.2, -0.24, y) * (1 - smooth(-0.27, -0.36, y));
  return (
    k *
    (0.045 * bump(y, 0.24, 0.1) * bump(a, 0.32, 0.3) -
      0.085 * bump(y, 0.05, 0.13) * bump(a, 0.37, 0.2) +
      (0.04 + 0.2 * nose * big) * bump(az, 0, (0.085 + 0.05 * nose) * Math.sqrt(big)) * smooth(0.26, 0.1, y) * (1 - smooth(-0.27, -0.36, y)) +
      0.05 * nose * smooth(-0.1, -0.24, y) * bump(a, 0.15, 0.07) +
      0.05 * bump(y, -0.14, 0.12) * bump(a, 0.78, 0.25) -
      0.05 * bump(y, -0.48, 0.16) * bump(a, 0.8, 0.25) +
      0.05 * bump(y, -0.53, 0.14) * bump(az, 0, 0.3) +
      0.035 * bump(y, -0.47, 0.035) * bump(az, 0, 0.2) +
      0.045 * bump(y, -0.585, 0.04) * bump(az, 0, 0.17) -
      0.035 * bump(y, -0.68, 0.05) * bump(az, 0, 0.22) +
      0.075 * bump(y, -0.84, 0.1) * bump(az, 0, 0.3))
  );
}
// Half width of an angular face by height, from the chin up to the cheekbones.
const JAW = table([[-1, 0.02], [-0.985, 0.3], [-0.9, 0.42], [-0.6, 0.8], [-0.46, 0.9], [0, 1]]);
export const ROUND_HEAD: HeadShape = { w: 0.95, h: 1, d: 0.95, jaw: 0, chin: 0.06, cheek: 0.05, square: 0 };

export class Model {
  readonly sc = new Sculpt();
  readonly tails: TailSpec[] = [];
  readonly R: number;
  readonly headAt: THREE.Vector3;
  headShape: HeadShape = ROUND_HEAD;

  constructor(readonly look: Look, readonly b: Build, readonly rest: Rest, readonly ride: Ride) {
    this.R = 0.205 * look.head;
    this.headAt = rest.at.head.clone().add(V(0, this.R * 0.8, 0.02));
  }

  // ---------- simple solids on one bone, placed in figure space ----------
  private place(pos: THREE.Vector3, rot?: readonly [number, number, number] | THREE.Quaternion, scale: readonly [number, number, number] = [1, 1, 1]): THREE.Matrix4 {
    const q = rot instanceof THREE.Quaternion ? rot : new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0])));
    return new THREE.Matrix4().compose(pos, q, V(...scale));
  }
  box(bone: BoneName, pos: THREE.Vector3, w: number, h: number, d: number, color: Color, o: PieceOptions & { r?: number; rot?: readonly [number, number, number] | THREE.Quaternion } = {}): void {
    this.sc.solid(new RoundedBoxGeometry(w, h, d, coarse(2, 1), o.r ?? Math.min(w, h, d) * 0.3), this.place(pos, o.rot), B[bone], color, o);
  }
  ball(bone: BoneName, pos: THREE.Vector3, r: number, color: Color, o: PieceOptions & { scale?: readonly [number, number, number]; rot?: readonly [number, number, number]; seg?: number } = {}): void {
    const n = coarse(o.seg ?? 14, 6);
    this.sc.solid(new THREE.SphereGeometry(r, n, Math.round(n * 0.7)), this.place(pos, o.rot, o.scale), B[bone], color, o);
  }
  ring(bone: BoneName, pos: THREE.Vector3, r: number, tube: number, color: Color, o: PieceOptions & { rot?: readonly [number, number, number] | THREE.Quaternion; scale?: readonly [number, number, number]; arc?: number; seg?: number } = {}): void {
    this.sc.solid(new THREE.TorusGeometry(r, tube, coarse(8, 5), coarse(o.seg ?? 22, 12), o.arc ?? Math.PI * 2), this.place(pos, o.rot, o.scale), B[bone], color, o);
  }
  rod(bone: BoneName, a: THREE.Vector3, b: THREE.Vector3, r: number, color: Color, o: PieceOptions & { r2?: number; seg?: number } = {}): void {
    const d = b.clone().sub(a);
    const len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
    this.sc.solid(new THREE.CylinderGeometry(o.r2 ?? r, r, len, coarse(o.seg ?? 8, 6)), this.place(a.clone().lerp(b, 0.5), q), B[bone], color, o);
  }

  // ---------- head ----------
  // az turns from the front toward the rider's left, el climbs from the chin to the crown.
  headPoint(az: number, el: number, push = 0): THREE.Vector3 {
    const s = this.headShape;
    let x = Math.cos(el) * Math.sin(az);
    const y = Math.sin(el);
    let z = Math.cos(el) * Math.cos(az);
    const low = smooth(0.15, -0.85, y);
    if (s.square > 0) {
      const n = 2 + 1.6 * s.square * low;
      const k = Math.pow(Math.pow(Math.abs(Math.sin(az)), n) + Math.pow(Math.abs(Math.cos(az)), n), -1 / n);
      x *= k;
      z *= k;
    }
    if (s.angle && y < 0) {
      const ring = Math.max(0.02, Math.cos(el));
      const k = mix(1, JAW(y)[0] / ring, s.angle);
      x *= k;
      z *= mix(1, k, 0.5);
    }
    // A fuller jaw line: the lower face keeps its width longer than a ball would.
    const full = 1 + low * (0.1 + s.jaw);
    const cheek = s.cheek * Math.exp(-Math.pow((y + 0.3) / 0.25, 2)) * Math.exp(-Math.pow((Math.abs(az) - 0.75) / 0.5, 2));
    const chin = s.chin * Math.exp(-Math.pow((y + 0.8) / 0.22, 2)) * Math.max(0, Math.cos(az)) ** 2;
    const p = V(x * s.w * full, y * s.h, z * s.d * (1 + low * 0.04) + chin);
    const len = p.length();
    p.multiplyScalar((len + cheek + (s.real ? features(az, y, s.real, s.nose ?? 1) : 0) + push) / len);
    return p.multiplyScalar(this.R).add(this.headAt);
  }

  skull(): void {
    const real = (this.headShape.real ?? 0) > 0;
    const rows = real ? coarse(72, 21) : coarse(26, 14);
    const cols = real ? coarse(88, 24) : coarse(36, 20);
    const w: Weights = [[B.head, 1]];
    this.sc.grid(
      rows,
      cols,
      (r, c) => {
        const el = -Math.PI / 2 + (r / rows) * Math.PI;
        const q = (c / cols) * 2 - 1;
        // A sculpted face gets most of its columns at the front.
        const az = Math.PI * (real ? Math.sign(q) * Math.pow(Math.abs(q), 1.5) : q);
        const u = 0.5 + (az * Math.cos(el)) / (2 * FACE_SPAN);
        const v = 0.5 + el / (2 * FACE_SPAN);
        const back = Math.abs(az) > 2.1;
        return {
          p: this.headPoint(az, el),
          w,
          uv: [clamp(back ? (az > 0 ? 1 : 0) : u, 0.002, 0.998), back ? 0.002 : clamp(v, 0.002, 0.998)],
        };
      },
      this.look.skin,
      { wrap: true, skin: true, ink: real ? 0.5 : 1 },
    );
  }

  // A layer that sits on the head between two heights: hair, hats, beards, straps, goggles.
  shell(
    az0: number,
    az1: number,
    top: number | ((az: number) => number),
    bottom: number | ((az: number) => number),
    thick: number | ((az: number, u: number) => number),
    color: Color | ((u: number, az: number) => Color),
    o: PieceOptions & { rows?: number; cols?: number; bone?: BoneName; base?: number } = {},
  ): void {
    const closed = az1 - az0 > Math.PI * 2 - 1e-3;
    const rows = coarse(o.rows ?? 10, 4) + 2;
    const cols = coarse(o.cols ?? 28, closed ? 12 : 2) + (closed ? 0 : 2);
    const ft = typeof top === 'number' ? () => top : top;
    const fb = typeof bottom === 'number' ? () => bottom : bottom;
    const th0 = typeof thick === 'number' ? () => thick : thick;
    const spare = coarse(100, 0) < 100 ? 0.03 : 0; // flatter facets need more clearance
    const th = (a: number, u: number) => th0(a, u) + spare;
    const w: Weights = [[B[o.bone ?? 'head'], 1]];
    const coord = (r: number, c: number) => ({
      u: clamp((r - 1) / (rows - 2)),
      q: closed ? c / cols : clamp((c - 1) / (cols - 2)),
      edge: r === 0 || r === rows || (!closed && (c === 0 || c === cols)),
    });
    this.sc.grid(
      rows,
      cols,
      (r, c) => {
        const { u, q, edge } = coord(r, c);
        const az = mix(az0, az1, q);
        return { p: this.headPoint(az, mix(fb(az), ft(az), u), edge ? (o.base ?? -0.04) : th(az, u)), w };
      },
      typeof color === 'number' ? color : (r, c) => color(clamp((r - 0.5) / (rows - 2)), mix(az0, az1, closed ? (c + 0.5) / cols : clamp((c - 0.5) / (cols - 2)))),
      { ...o, wrap: closed },
    );
  }

  // A lock of hair or a strap on the head. Points are in head radius units from the middle of the head.
  lock(pts: readonly (readonly [number, number, number])[], r0: number, r1: number, color: Color, o: PieceOptions & { flat?: number; mid?: number; rows?: number; cols?: number; front?: THREE.Vector3; bare?: boolean } = {}): Loft {
    const R = this.R;
    const tuck = this.headShape.tuck ?? 1;
    const size = table([[0, r0], [0.45, o.mid ?? mix(r0, r1, 0.35)], [1, r1]]);
    const l = strand(
      this.sc,
      pts.map((p) => V(p[0] * tuck, p[1], p[2]).multiplyScalar(R).add(this.headAt)),
      (u) => [size(u)[0] * R, size(u)[0] * R * (o.flat ?? 1)],
      [[B.head, 1]],
      color,
      { rows: 7, cols: 8, cap0: r0 * R * 0.6, cap1: r1 * R * 0.6, ...o },
    );
    if (this.headShape.real && !o.bare) this.strands(l, color);
    return l;
  }
  // Pen lines that run along a lock of hair.
  private strands(l: Loft, color: Color, wide = 0.0022): void {
    const line = shade(color, 0.34);
    for (const [a, u0, u1] of [[-0.8, 0.08, 0.8], [0.15, 0.2, 0.95], [0.95, 0.05, 0.7], [2.4, 0.1, 0.85], [3.7, 0.2, 0.9]]) l.stroke(this.sc, [[u0, a], [(u0 + u1) / 2, a + 0.12], [u1, a - 0.05]], wide, line, { rows: 12 });
  }
  onHead(x: number, y: number, z: number): THREE.Vector3 {
    return V(x, y, z).multiplyScalar(this.R).add(this.headAt);
  }

  ears(size = 0.17, el = -0.03): void {
    for (const k of [1, -1]) {
      const p = this.headPoint(k * 1.52, el, 0.04);
      this.ball('head', p, size * this.R, this.look.skin, { scale: [0.55, 1.15, 0.85], skin: true });
      this.ball('head', p.clone().add(V(k * 0.07 * this.R, 0, 0.03 * this.R)), size * 0.55 * this.R, shade(this.look.skin, 0.78), { scale: [0.5, 1.1, 0.8], ink: 0, skin: true });
    }
  }
  nose(w = 0.12, h = 0.12, d = 0.16, y = -0.13, tone = 0.9): void {
    if (this.headShape.real) return; // already part of the head
    const p = this.headPoint(0, y, 0.02);
    this.ball('head', p, this.R, shade(this.look.skin, tone), { scale: [w, h, d], skin: true, ink: 0.55 });
  }
  neck(color = this.look.skin, r = 0.062): void {
    const { rest } = this;
    const a = rest.at.neck.clone().add(V(0, -0.07, 0));
    const b = rest.at.head.clone().add(V(0, 0.1, 0));
    const k = this.b.neck;
    new Loft({
      path: (t) => a.clone().lerp(b, t),
      size: (t) => [r * k * (1.15 - 0.15 * t), r * k * (1.12 - 0.12 * t)],
      weights: (t) => [[B.chest, 1 - smooth(0.1, 0.5, t)], [B.neck, smooth(0.1, 0.5, t) * (1 - smooth(0.5, 0.95, t))], [B.head, smooth(0.5, 0.95, t)]],
      front: FRONT, t0: 0, t1: 1,
    }).emit(this.sc, color, { skin: color === this.look.skin, rows: 6 });
  }

  // ---------- torso ----------
  // Heights: 0 is the hip joint, 0.16 the waist, 0.31 the ribs, 0.56 the base of the neck.
  torsoY(t: number): number {
    return this.rest.at.thighL.y + t * this.b.torsoLen;
  }
  torsoWeights(t: number): Weights {
    const s = smooth(0.05, 0.19, t);
    const c = smooth(0.2, 0.36, t);
    return [[B.hips, 1 - s], [B.spine, s * (1 - c)], [B.chest, s * c]];
  }
  torso(rows: readonly (readonly number[])[], o: { square?: number; weights?: (t: number) => Weights; relief?: (t: number, a: number) => number } = {}): Loft {
    return new Loft({
      path: (t) => V(0, this.torsoY(t), 0),
      size: table(rows),
      weights: o.weights ?? ((t) => this.torsoWeights(t)),
      front: FRONT,
      t0: rows[0][0],
      t1: rows[rows.length - 1][0],
      square: o.square ?? 2.5,
      relief: o.relief,
    });
  }
  // The rider's own shape plus cloth. Rows can then be changed by an outfit.
  bodyRows(pad = 0, hem = -0.05, hemPad = pad): number[][] {
    const b = this.b;
    return [
      [hem, b.hip + hemPad, b.hipDepth + hemPad, b.belly * 0.4],
      [0.04, mix(b.hip, b.waist, 0.3) + pad, mix(b.hipDepth, b.waistDepth, 0.3) + pad, b.belly * 0.8],
      [0.15, b.waist + pad, b.waistDepth + pad, b.belly],
      [0.31, b.chest + pad, b.chestDepth + pad, b.belly * 0.4],
      [0.41, b.chest * 0.99 + pad, b.chestDepth * 0.95 + pad, 0],
      [0.49, b.shoulder * 0.84 + pad * 0.5, b.chestDepth * 0.72 + pad * 0.5, -0.008],
      [0.545, b.shoulder * 0.44, 0.075 + pad * 0.2, -0.008],
    ];
  }
  pelvis(color: Color | ((t: number, a: number) => Color), pad = 0.012, top = 0.13): Loft {
    const b = this.b;
    const l = this.torso(
      [
        [-0.1, b.hip * 0.72, b.hipDepth * 0.78],
        [-0.04, b.hip * 0.97 + pad, b.hipDepth + pad],
        [0.03, b.hip * 0.98 + pad, b.hipDepth + pad, b.belly * 0.4],
        [top, b.waist + pad, b.waistDepth + pad, b.belly * 0.9],
      ].map((r) => [r[0], r[1], r[2], r[3] ?? 0]),
    );
    l.emit(this.sc, color, { rows: 8, cols: 24, cap0: 0.05, cap1: 0.01 });
    return l;
  }

  // Cloth that bunches where a body bends. Snug is 0 for a loose fit and 1 for tights.
  private folds(snug: number, out: number, leg: boolean): (t: number, a: number) => number {
    const k = 1 - 0.75 * snug;
    return (t, a) => k * (0.008 * Math.sin(t * 27 + a * 1.5) * Math.exp(-(((t - 1) / 0.2) ** 2)) + (leg ? 0.007 : 0.006) * Math.sin(t * 36 + Math.sin(a * 2 + out) * 1.5) * smooth(1.45, 1.85, t) + 0.003 * Math.sin(a * 3 + t * 6));
  }
  // ---------- limbs ----------
  // Along an arm: 0 is the shoulder, 1 the elbow, 2 the wrist.
  sleeve(s: Side, rows: readonly (readonly number[])[], color: Color | ((t: number, a: number) => Color), o: PieceOptions & { stops?: number[]; cap0?: number; cap1?: number; rows?: number; cols?: number; square?: number; relief?: (t: number, a: number) => number; snug?: number } = {}): Loft {
    const auto = !!this.headShape.real && !o.relief && !o.skin && rows[0][0] < 0.5 && rows[rows.length - 1][0] > 1.3;
    const r = this.rest.at;
    const [a, e, w] = [r[`arm${s}`], r[`fore${s}`], r[`hand${s}`]];
    const l = new Loft({
      path: (t) => (t <= 1 ? a.clone().addScaledVector(e.clone().sub(a), t) : e.clone().addScaledVector(w.clone().sub(e), t - 1)),
      size: table(rows),
      weights: (t) => {
        const u = smooth(-0.12, 0.3, t);
        const f = smooth(0.76, 1.24, t);
        return [[B[`clav${s}`], 1 - u], [B[`arm${s}`], u * (1 - f)], [B[`fore${s}`], u * f]];
      },
      front: FRONT,
      t0: rows[0][0],
      t1: rows[rows.length - 1][0],
      square: o.square,
      relief: auto && fine() ? this.folds(o.snug ?? 0.3, sgn(s), false) : o.relief,
    });
    l.emit(this.sc, color, { rows: auto && fine() ? 40 : 22, cols: auto && fine() ? 22 : 14, ...o, ...(auto && fine() ? { rows: 40, cols: 22 } : {}) });
    if (auto) {
      const w = 0.0034 * (1 - 0.45 * (o.snug ?? 0.3));
      for (const [x, q, n] of [[0.93, 0, 0.9], [1.04, 0.2, 1.1], [1.13, -0.2, 0.7], [1.56, 1.2, 0.9], [1.7, -0.6, 1.0], [0.12, -sgn(s) * 1.5, 0.9], [0.23, -sgn(s) * 1.4, 0.7]]) l.stroke(this.sc, [[x, q - n], [x + 0.05, q], [x, q + n]], w, PEN_INK);
    }
    return l;
  }
  // Along a leg: 0 is the hip, 1 the knee, 2 the ankle.
  trouser(s: Side, rows: readonly (readonly number[])[], color: Color | ((t: number, a: number) => Color), o: PieceOptions & { stops?: number[]; cap0?: number; cap1?: number; rows?: number; cols?: number; relief?: (t: number, a: number) => number; snug?: number } = {}): Loft {
    const auto = !!this.headShape.real && !o.relief && rows[0][0] < 0.5 && rows[rows.length - 1][0] > 1.3;
    const r = this.rest.at;
    const [a, e, w] = [r[`thigh${s}`], r[`shin${s}`], r[`foot${s}`]];
    const l = new Loft({
      path: (t) => (t <= 1 ? a.clone().addScaledVector(e.clone().sub(a), t) : e.clone().addScaledVector(w.clone().sub(e), t - 1)),
      size: table(rows),
      weights: (t) => {
        const u = smooth(-0.2, 0.3, t);
        const f = smooth(0.78, 1.22, t);
        return [[B.hips, 1 - u], [B[`thigh${s}`], u * (1 - f)], [B[`shin${s}`], u * f]];
      },
      front: FRONT,
      t0: rows[0][0],
      t1: rows[rows.length - 1][0],
      relief: auto && fine() ? this.folds(o.snug ?? 0.3, sgn(s), true) : o.relief,
    });
    l.emit(this.sc, color, { rows: 22, cols: 16, ...o, ...(auto && fine() ? { rows: 42, cols: 26 } : {}) });
    if (auto) {
      const w = 0.0038 * (1 - 0.45 * (o.snug ?? 0.3));
      const k = sgn(s);
      for (const [x, y] of [[0.02, 0.2], [0.1, 0.36], [0.2, 0.5]]) l.stroke(this.sc, [[x, -k * 1.5], [x + 0.06, -k * 0.9], [y, -k * 0.1]], w, PEN_INK);
      for (const [x, n] of [[0.9, 0.9], [0.99, 1.2], [1.08, 0.8]]) l.stroke(this.sc, [[x - 0.05, Math.PI - n], [x + 0.02, Math.PI], [x - 0.04, Math.PI + n]], w, PEN_INK);
      for (const [x, q, n] of [[1.58, 0.3, 0.8], [1.68, -0.5, 1.0], [1.66, 2.8, 1.0]]) l.stroke(this.sc, [[x, q - n], [x + 0.04, q], [x - 0.01, q + n]], w, PEN_INK);
    }
    return l;
  }

  hand(s: Side, color: Color, o: { skin?: boolean; fingers?: Color; cuff?: Color; cuffLen?: number; cuffR?: number; fat?: number; trim?: Color } = {}): void {
    const d = ARM_DIR[s];
    const k = sgn(s);
    const g = 0.085 * this.b.hand;
    const at = this.rest.at[`hand${s}`];
    const out = V(-d.y, d.x, 0).multiplyScalar(k); // back of the hand
    const p = (along: number, fwd: number, back = 0) => at.clone().addScaledVector(d, along * g).addScaledVector(FRONT, fwd * g).addScaledVector(out, back * g);
    const fat = o.fat ?? 1;
    const fc = o.fingers ?? color;
    const skin = o.skin || fc === this.look.skin;
    const bone = B[`hand${s}`];
    new Loft({
      path: (t) => p(t, 0.06),
      size: table([[-0.25, g * 0.42, g * 0.46], [0.2, g * 0.42 * fat, g * 0.58 * fat], [0.8, g * 0.42 * fat, g * 0.7 * fat], [1.25, g * 0.33 * fat, g * 0.66 * fat]]),
      weights: () => [[bone, 1]],
      front: FRONT, t0: -0.25, t1: 1.25, square: 2.6,
    }).emit(this.sc, color, { rows: 6, cols: 14, cap0: 0.01, cap1: g * 0.2, skin: o.skin });
    const finger = (fwd: number, r: number, len: number, b1: BoneName, b2: BoneName) => {
      const j = this.rest.at[b2];
      const jt = j.clone().sub(at).dot(d) / g;
      strand(
        this.sc,
        [p(0.95, fwd * 0.9), p(1.3, fwd, 0.03), p(1.3 + len * 0.5, fwd, 0.02), p(1.25 + len, fwd)],
        (u) => [r * g * fat * (1.06 - 0.16 * u), r * g * fat * (1.06 - 0.16 * u)],
        (u) => {
          const along = mix(0.95, 1.25 + len, u);
          const f1 = smooth(0.95, 1.35, along);
          const f2 = smooth(jt - 0.16, jt + 0.16, along);
          return [[bone, 1 - f1], [B[b1], f1 * (1 - f2)], [B[b2], f1 * f2]];
        },
        fc,
        { rows: 8, cols: 9, cap1: r * g * fat * 0.85, cap0: 0, ink: 0.7, skin },
      );
    };
    finger(0.47, 0.235, 0.95, `index${s}`, `index2${s}`);
    finger(0.02, 0.245, 1.02, `rest${s}`, `rest2${s}`);
    finger(-0.42, 0.225, 0.86, `rest${s}`, `rest2${s}`);
    strand(
      this.sc,
      [p(0.2, 0.35), p(0.5, 0.72, -0.05), p(0.86, 0.92, -0.14), p(1.2, 0.98, -0.18)],
      () => [0.24 * g * fat, 0.24 * g * fat],
      (u) => [[bone, 1 - smooth(0.1, 0.5, u)], [B[`thumb${s}`], smooth(0.1, 0.5, u)]],
      fc,
      { rows: 6, cols: 9, cap1: 0.2 * g * fat, ink: 0.7, skin },
    );
    if (o.cuff !== undefined) {
      const len = o.cuffLen ?? 0.8;
      const cr = (o.cuffR ?? 0.062) * this.b.forearm;
      const cuff = new Loft({
        path: (t) => p(t, 0),
        size: table([[-len, cr * 1.18, cr * 1.18], [0.12, cr * 0.94, cr * 0.94]]),
        weights: (t) => [[B[`fore${s}`], 1 - smooth(-0.5, 0.1, t)], [bone, smooth(-0.5, 0.1, t)]],
        front: FRONT, t0: -len, t1: 0.12,
      });
      cuff.emit(this.sc, o.trim === undefined ? o.cuff : (t) => (t < -len + 0.28 ? o.trim! : o.cuff!), { rows: 6, cols: 14, cap0: 0.008, cap1: 0.008, stops: [-len + 0.28] });
    }
  }

  // ---------- feet ----------
  boot(s: Side, color: Color, o: { sole?: Color; cuff?: Color; h?: number; fat?: number; toe?: Color; strap?: Color; lace?: Color } = {}): void {
    const at = this.rest.at[`foot${s}`];
    const f = this.b.foot * (o.fat ?? 1);
    const x = at.x;
    const bone: Weights = [[B[`foot${s}`], 1]];
    const sole = o.sole ?? shade(color, 0.55);
    const size = table([[0, 0.05 * f, 0.06 * f], [0.25, 0.062 * f, 0.07 * f], [0.6, 0.07 * f, 0.058 * f], [1, 0.058 * f, 0.042 * f]]);
    const foot = new Loft({
      path: (t) => V(x, size(t)[1] + 0.004, mix(-0.085, 0.165 * f, t)),
      size,
      weights: () => bone,
      front: UP, t0: 0, t1: 1, square: 2.9,
    });
    foot.emit(this.sc, (t, a) => (Math.cos(a) < -0.42 ? sole : t > 0.72 && o.toe !== undefined ? o.toe : color), { rows: 12, cols: 18, cap0: 0.025, cap1: 0.045, stops: [0.72] });
    const h = o.h ?? 0.13;
    const shaft = new Loft({
      path: (t) => V(x, mix(0.05, ANKLE + h, t), mix(-0.03, -0.022, t)),
      size: table([[0, 0.058 * f, 0.066 * f], [0.5, 0.058 * f, 0.064 * f], [1, 0.07 * f, 0.074 * f]]),
      weights: (t) => [[B[`foot${s}`], 1 - smooth(0.45, 1, t) * 0.65], [B[`shin${s}`], smooth(0.45, 1, t) * 0.65]],
      front: FRONT, t0: 0, t1: 1, square: 2.4,
    });
    shaft.emit(this.sc, (t) => (t > 0.78 ? (o.cuff ?? color) : color), { rows: 9, cols: 16, cap1: 0.012, stops: [0.78] });
    if (o.strap !== undefined) {
      foot.patch(this.sc, 0.5, 0.68, -1.5, 1.5, o.strap, { lift: 0.008, cols: 8, rows: 2 });
      shaft.patch(this.sc, 0.42, 0.62, -1.4, 1.4, o.strap, { lift: 0.01, cols: 8, rows: 2 });
    }
    if (o.lace !== undefined) for (const t of [0.2, 0.36, 0.52]) shaft.patch(this.sc, t, t + 0.06, -0.42, 0.42, o.lace, { lift: 0.008, cols: 4, rows: 1, ink: 0 });
  }

  // ---------- what they ride ----------
  board(o: { top: Color; base: Color; len?: number; wide?: number; paint?: (t: number, across: number) => Color | null; fish?: boolean; fine?: boolean }): Loft {
    const len = o.len ?? 0.8; // half length
    const wide = (o.wide ?? 0.135) * 1;
    const size = (t: number) => {
      const a = Math.abs(t);
      const tip = Math.sqrt(Math.max(0.004, 1 - Math.pow(Math.max(0, (a - 0.74) / 0.262), 2)));
      return [wide * (0.9 + 0.1 * smooth(0, 0.7, a)) * tip, 0.014];
    };
    const l = new Loft({
      path: (t) => V(0, -0.016 + Math.pow(Math.max(0, Math.abs(t) - 0.7) / 0.3, 2) * 0.1, t * len),
      size,
      weights: () => [[B.gearL, 1]],
      front: UP, t0: -1, t1: 1, square: 4,
    });
    l.emit(
      this.sc,
      (t, a) => {
        const c = Math.cos(a);
        if (c < 0.3) return c < -0.3 ? o.base : 0x3a3d48;
        return o.paint?.(t, Math.sin(a)) ?? o.top;
      },
      { rows: o.fine && coarse(100, 0) === 100 ? 130 : 44, cols: o.fine && coarse(100, 0) === 100 ? 72 : 28, cap0: 0.004, cap1: 0.004, ink: 1.1 },
    );
    for (const s of SIDES) {
      const z = sgn(s) * this.b.stance;
      const turn = ((-90 + sgn(s) * 12) * Math.PI) / 180;
      const q: readonly [number, number, number] = [0, turn, 0];
      const back = V(0, 0, -0.085).applyAxisAngle(UP, turn);
      this.box('gearL', V(0, 0.006, z), 0.165, 0.016, 0.25, 0x2b2e39, { rot: q, r: 0.006, ink: 0.6 });
      this.box('gearL', V(back.x, 0.1, z + back.z), 0.13, 0.2, 0.026, 0x2b2e39, { rot: [-0.0, turn, 0], r: 0.012, ink: 0.8 });
    }
    return l;
  }
  skis(o: { top: Color; base: Color; len?: number; paint?: (t: number, across: number) => Color | null }): void {
    const len = o.len ?? 0.9;
    for (const s of SIDES) {
      const x = sgn(s) * 0.12;
      const l = new Loft({
        path: (t) => V(x, -0.014 + Math.pow(Math.max(0, t - 0.78) / 0.22, 2) * 0.13 + Math.pow(Math.max(0, -t - 0.92) / 0.08, 2) * 0.02, t * len + 0.08),
        size: (t) => {
          const tip = Math.sqrt(Math.max(0.01, 1 - Math.pow(Math.max(0, (t - 0.8) / 0.203), 2)));
          return [0.052 * (0.88 + 0.12 * Math.abs(t)) * tip, 0.012];
        },
        weights: () => [[B[`gear${s}`], 1]],
        front: UP, t0: -1, t1: 1, square: 4,
      });
      l.emit(
        this.sc,
        (t, a) => {
          const c = Math.cos(a);
          if (c < 0.3) return c < -0.3 ? o.base : 0x3a3d48;
          return o.paint?.(t, Math.sin(a)) ?? o.top;
        },
        { rows: 40, cols: 12, cap0: 0.004, cap1: 0.004, ink: 0.9 },
      );
      this.box(`gear${s}`, V(x, 0.008, 0.19), 0.085, 0.03, 0.05, 0x2b2e39, { r: 0.008, ink: 0.6 });
      this.box(`gear${s}`, V(x, 0.014, -0.13), 0.08, 0.045, 0.05, 0x2b2e39, { r: 0.008, ink: 0.6 });
    }
  }
  // Ski poles: built around the grip at the pole bone's own origin.
  poles(shaft: Color, grip: Color, o: { len?: number; camera?: boolean; basket?: Color } = {}): void {
    const len = o.len ?? 0.82;
    for (const s of SIDES) {
      const n: BoneName = `pole${s}`;
      this.rod(n, V(0, 0.1, 0), V(0, -len, 0), 0.011, shaft, { ink: 0.8 });
      this.rod(n, V(0, 0.09, 0), V(0, -0.1, 0), 0.02, grip, { ink: 0.8 });
      this.ball(n, V(0, 0.1, 0), 0.024, grip, { ink: 0.8, seg: 8 });
      this.rod(n, V(0, -len + 0.07, 0), V(0, -len + 0.085, 0), 0.042, o.basket ?? grip, { ink: 0.7 });
      if (o.camera) {
        this.box(n, V(0, 0.155, 0.01), 0.078, 0.066, 0.09, 0x2b2e39, { r: 0.014 });
        this.rod(n, V(0, 0.155, 0.05), V(0, 0.155, 0.075), 0.024, 0x565b6b, { ink: 0.5 });
        this.ball(n, V(0, 0.155, 0.072), 0.017, 0x7fe3ff, { ink: 0, unlit: 1, seg: 8 });
        this.ball(n, V(0.027, 0.195, 0.04), 0.008, 0xff2a2a, { ink: 0, unlit: 1, seg: 6 });
      }
    }
  }

  // A swinging chain of cloth, hair or a bag.
  tail(slot: TailSpec['slot'], parent: BoneName, pts: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3], size: (u: number) => number[], color: Color | ((t: number, a: number) => Color), o: PieceOptions & { stiff?: number; drag?: number; weight?: number; cap?: number; rows?: number; cols?: number; front?: THREE.Vector3; bare?: boolean; hair?: Color } = {}): void {
    this.tails.push({ slot, parent, points: pts, stiff: o.stiff ?? 7, drag: o.drag ?? 2.5, weight: o.weight ?? 5 });
    if (o.bare) return;
    const b = [B[`tail${slot}1`], B[`tail${slot}2`], B[`tail${slot}3`]];
    const l = strand(
      this.sc,
      pts,
      size,
      (u) => {
        const x = u * 3;
        const a = smooth(0.75, 1.25, x);
        const c = smooth(1.75, 2.25, x);
        return [[b[0], 1 - a], [b[1], a * (1 - c)], [b[2], a * c]];
      },
      color,
      { rows: o.rows ?? 14, cols: o.cols ?? 10, cap0: o.cap ?? 0.015, cap1: o.cap ?? 0.02, front: o.front, ...o },
    );
    if (this.headShape.real && o.hair !== undefined) this.strands(l, o.hair, 0.003);
  }
}
