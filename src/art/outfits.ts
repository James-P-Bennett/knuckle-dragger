// Nine people: body shape, head shape, painted face, hair and clothes for each rider.

import { B, Build } from './rig';
import { ARM_DIR } from './rig';
import type { Expression, FaceSpec } from './face';
import { HeadShape, Model, PEN_INK, SIDES, V, sgn, shade } from './model';
import { Loft, coarse, mix, smooth, strand, table } from './sculpt';
import type { OutfitId } from './cast';

export interface Outfit {
  build: Partial<Build>;
  head: Partial<HeadShape>;
  face: FaceSpec;
  stoop?: number; // degrees the back curls forward
  stick?: boolean; // carries one stick in both hands instead of two poles
  mood: Expression; // the face at rest
  tint?: number; // what the skin turns in a rage
  dress(m: Model): void;
}

const DARK = 0x2b2e39;
const WHITE = 0xffffff;

// A full jacket: body, both sleeves, collar.
function zip(l: Loft, m: Model, t0: number, t1: number, color: number, w = 0.05): void {
  l.patch(m.sc, t0, t1, -w, w, color, { lift: 0.007, rows: 10, cols: 1, ink: 0.3 });
}
function collar(m: Model, color: number, r = 0.1, h = 0.075, flare = 1.1, y = 0.515): Loft {
  const l = new Loft({
    path: (t) => V(0, m.torsoY(y) + t * h, -0.006 - t * 0.006),
    size: table([[0, r * 1.06, r * 1.0], [1, r * flare, r * 0.98 * flare]]),
    weights: (t) => [[B.chest, 1 - t * 0.45], [B.neck, t * 0.45]],
    front: V(0, 0, 1), t0: 0, t1: 1,
  });
  l.emit(m.sc, color, { rows: 5, cols: 20, cap0: 0.01, cap1: 0.016 });
  return l;
}
// Pen lines across a shirt, jacket or sweater, where the arms pull and the waist folds.
function rumple(m: Model, l: Loft, k = 1): void {
  for (const [t0, a0, t1, a1] of [[0.16, -1.25, 0.24, -0.7], [0.2, 1.35, 0.3, 0.75], [0.31, 1.25, 0.4, 0.8], [0.31, -1.3, 0.39, -0.75], [0.02, 1.9, 0.12, 1.5], [0.04, -2.0, 0.13, -1.55], [0.14, 2.6, 0.2, 3.5], [0.07, 3.8, 0.14, 2.9], [0.36, 2.2, 0.28, 2.8], [0.36, 4.1, 0.27, 3.5]]) l.stroke(m.sc, [[t0, a0], [(t0 + t1) / 2 + 0.014, (a0 + a1) / 2], [t1, a1]], 0.0042 * k, PEN_INK);
}
const puff = (rows: number[][], a: number, b: number, n: number, amp: number): number[][] => {
  // Quilted tubes: swell between seams.
  const f = table(rows);
  const out: number[][] = [];
  const steps = n * 4;
  for (let i = 0; i <= steps; i++) {
    const t = mix(a, b, i / steps);
    const v = f(t);
    const k = Math.abs(Math.sin((i / 4) * Math.PI)) * amp;
    out.push([t, v[0] + k, v[1] + k, v[2] ?? 0]);
  }
  return out;
};

export const OUTFITS: Record<OutfitId, Outfit> = {
  // ------------------------------------------------------------------ Moss
  // Slow, kind, never washed the hoodie, and fairly sure the trees are listening.
  moss: {
    mood: 'stoned',
    build: { shoulder: 0.192, chest: 0.168, chestDepth: 0.122, waist: 0.152, waistDepth: 0.118, hip: 0.158, hipDepth: 0.125, belly: 0.018, arm: 0.92, forearm: 0.95, leg: 0.95, legLen: 1.04, armLen: 1.05, torsoLen: 1.02, neck: 0.95, hand: 1.02, foot: 1.12, stance: 0.28 },
    head: { w: 0.8, h: 1.13, d: 0.94, jaw: 0.0, square: 0.35, chin: 0.06, cheek: 0, angle: 0.9, real: 1.2 },
    stoop: 15,
    face: {
      comic: 'rgba(176,96,66,0.34)', tired: '#ffe9e2',
      eyeX: 0.37, eyeY: 0.05, eyeW: 0.18, eyeH: 0.118, iris: '#5d9a5a', brow: '#8a6230', browW: 0.085, browLen: 0.25, browY: 0.25,
      mouthY: -0.53, mouthW: 0.25, lips: 'rgba(180,96,76,0.28)', tan: 'rgba(255,226,190,0.4)',
    },
    dress(m) {
      const { look: k } = m;
      const pen = 0x1d1a24;
      const olive = k.pants;
      const close = coarse(100, 0) === 100;
      m.pelvis(olive, close ? 0.004 : -0.014);

      // Baggy snow pants that gave up around the ankles.
      const sag = (t: number, a: number) =>
        0.012 * Math.sin(t * 34 + Math.sin(a * 2) * 1.6) * smooth(1.45, 1.9, t) + 0.008 * Math.sin(t * 26 + a * 1.4) * Math.exp(-(((t - 1) / 0.22) ** 2)) * (1 - Math.cos(a) * 0.5) + 0.006 * Math.sin(a * 3 + t * 5);
      for (const s of SIDES) {
        const out = sgn(s);
        const t = m.trouser(s, [[-0.12, 0.092, 0.1], [0.3, 0.102, 0.108], [0.9, 0.092, 0.098, 0.006], [1.2, 0.094, 0.1], [1.6, 0.1, 0.108, -0.004], [1.84, 0.112, 0.124], [1.98, 0.098, 0.112]], olive, { rows: 46, cols: 28, cap1: 0.012, relief: sag });
        const side = (out * Math.PI) / 2;
        t.patch(m.sc, 0.42, 0.8, side - 0.62, side + 0.5, shade(olive, 0.86), { lift: 0.018, rows: 5, cols: 6, ink: 0.7 });
        if (close) t.patch(m.sc, 0.4, 0.51, side - 0.67, side + 0.55, shade(olive, 0.74), { lift: 0.025, rows: 2, cols: 6, ink: 0.6 });
        if (s === 'L') {
          t.patch(m.sc, 0.86, 1.1, -0.62, 0.5, 0xb5573a, { lift: 0.012, rows: 5, cols: 6, ink: 0.6 });
          for (const [t0, a0, t1, a1] of [[0.84, -0.4, 0.89, -0.4], [0.84, 0.0, 0.89, 0.0], [0.84, 0.35, 0.89, 0.35], [1.07, -0.4, 1.12, -0.4], [1.07, 0.0, 1.12, 0.0], [1.07, 0.35, 1.12, 0.35]]) t.stroke(m.sc, [[t0, a0], [t1, a1]], 0.0035, 0xf0e3c4, { lift: 0.015 });
        }
        // Pen lines where the cloth bunches: crotch, behind the knee, ankle.
        for (const [x, y] of [[0.02, 0.2], [0.1, 0.36], [0.2, 0.5]]) t.stroke(m.sc, [[x, -out * 1.5], [x + 0.06, -out * 0.9], [y, -out * 0.1]], 0.0042, pen);
        for (const [x, l] of [[0.9, 0.9], [0.98, 1.2], [1.06, 0.8]]) t.stroke(m.sc, [[x - 0.05, Math.PI - l], [x + 0.02, Math.PI], [x - 0.04, Math.PI + l]], 0.004, pen);
        for (const [x, q, l] of [[1.52, 0.3, 0.8], [1.63, -0.5, 1.1], [1.73, 0.6, 1.0], [1.82, -0.2, 1.3], [1.68, 2.6, 1.1], [1.79, 3.4, 1.0]]) t.stroke(m.sc, [[x, q - l], [x + 0.045, q], [x - 0.01, q + l]], 0.0045, pen);
        t.stroke(m.sc, [[0.05, side], [0.4, side + 0.04]], 0.0025, pen);
        t.stroke(m.sc, [[0.8, side], [1.9, side - 0.05]], 0.0025, pen, { rows: 24 });
        m.boot(s, k.boots, { sole: 0x2a2622, strap: 0x3a332c, cuff: 0x4a3a2c, h: 0.1, lace: 0xe8dcc0 });
      }

      // The striped hooded pullover. Every stripe is a real band of color, so it stays sharp.
      const cream = 0xe9dcbd;
      const band: [number, number][] = [[0.3, cream], [0.36, 0xb5482f], [0.42, cream], [0.52, 0x2f6f73], [0.57, 0xe0a63c], [0.62, 0x2f6f73], [0.72, cream], [0.78, 0x5a3a2e], [0.84, cream], [0.9, 0xb5482f], [0.95, 0xe0a63c], [1, 0xb5482f]];
      const size = 0.27;
      const weave = (d: number) => {
        const u = ((d / size) % 1 + 1) % 1;
        return band.find(([e]) => u <= e)![1];
      };
      const edges = (from: number, to: number, scale: number) => {
        const out: number[] = [];
        for (let n = Math.floor((from * scale) / size); n * size < to * scale; n++) for (const [e] of band) {
          const t = ((n + e) * size) / scale;
          if (t > from + 0.004 && t < to - 0.004) out.push(t);
        }
        return out;
      };
      // From the hill only a few bold stripes can be read, so race models get just those.
      const bold = (list: [number, number, number][]) => ({ color: (t: number) => list.find(([a, b]) => t > a && t < b)?.[2] ?? cream, stops: list.flatMap(([a, b]) => [a, b]) });
      const wide = bold([[-0.2, -0.065, 0x5a3a2e], [-0.03, 0.02, 0xb5482f], [0.1, 0.17, 0x2f6f73], [0.17, 0.2, 0xe0a63c], [0.28, 0.32, 0xb5482f], [0.37, 0.43, 0x2f6f73]]);
      const armband = bold([[0.35, 0.6, 0x2f6f73], [0.6, 0.72, 0xe0a63c], [1.25, 1.45, 0xb5482f], [1.87, 2.1, 0x5a3a2e]]);
      const rows = m.bodyRows(0.034, -0.1, 0.05);
      const folds = (t: number, a: number) => 0.007 * Math.sin(t * 46 + Math.cos(a) * 2.2 + a) * smooth(0.28, 0.02, t) + 0.006 * Math.sin(a * 5 + t * 9) * smooth(0.3, 0, t) + 0.004 * Math.sin(t * 30 + a * 3);
      const top = m.torso(rows, { relief: folds, square: 2.3 });
      top.emit(m.sc, close ? (t) => (t < -0.065 ? 0x5a3a2e : weave(t)) : wide.color, { rows: close ? 20 : 6, cols: close ? 34 : 19, cap0: 0.012, stops: close ? [-0.065, ...edges(-0.065, 0.545, 1)] : wide.stops.filter((x) => x > -0.1) });
      // Kangaroo pocket with bent corners, and a laced notch at the neck.
      top.patch(m.sc, -0.035, 0.13, (u) => -0.86 + smooth(0.45, 1, u) * 0.28, (u) => 0.86 - smooth(0.45, 1, u) * 0.28, (u) => (u > 0.84 ? 0xb5482f : 0xd9c79d), { lift: 0.022, rows: 16, cols: 12, ink: 0.75 });
      if (close) top.patch(m.sc, 0.465, 0.54, (u) => -0.03 - u * 0.5, (u) => 0.03 + u * 0.5, k.skin, { lift: 0.003, rows: 6, cols: 4, ink: 0.6, skin: true });
      for (const [t0, a0, t1, a1] of [[0.16, -1.25, 0.24, -0.7], [0.2, 1.35, 0.3, 0.75], [0.3, 1.25, 0.4, 0.8], [0.3, -1.3, 0.39, -0.75], [0.0, 1.9, 0.12, 1.5], [0.02, -2.0, 0.13, -1.55], [0.14, 2.6, 0.2, 3.5], [0.07, 3.8, 0.14, 2.9], [0.36, 2.2, 0.28, 2.8], [0.36, 4.1, 0.27, 3.5]]) top.stroke(m.sc, [[t0, a0], [(t0 + t1) / 2 + 0.014, (a0 + a1) / 2], [t1, a1]], 0.0046, pen);

      // Hood lying open on the shoulders.
      const y = m.torsoY(0.53);
      strand(m.sc, [V(0.07, y - 0.075, 0.118), V(0.118, y - 0.02, 0.05), V(0.14, y + 0.01, -0.03), V(0.092, y - 0.0, -0.125), V(0, y - 0.035, -0.17), V(-0.092, y - 0.0, -0.125), V(-0.14, y + 0.01, -0.03), V(-0.118, y - 0.02, 0.05), V(-0.07, y - 0.075, 0.118)], (u) => {
        const r = 0.018 + 0.034 * Math.sin(u * Math.PI);
        return [r, r * 1.45];
      }, [[B.chest, 1]], (_, a) => (Math.cos(a) > 0.2 ? 0xb5482f : cream), { front: V(0, 1, 0.1), cols: 14, rows: 26, cap0: 0.014, cap1: 0.014 });
      for (const n of [1, -1]) {
        const a = V(n * 0.05, y - 0.085, 0.135);
        const e = top.point(n > 0 ? 0.27 : 0.31, n * 0.24, 0.016);
        strand(m.sc, [a, a.clone().lerp(e, 0.5).add(V(n * 0.008, 0, 0.012)), e], () => [0.0065, 0.0065], [[B.chest, 1]], cream, { cols: 6, ink: 0.55 });
        if (close) m.ball('chest', e, 0.012, cream, { ink: 0.55, seg: 7 });
      }

      for (const s of SIDES) {
        const out = sgn(s);
        // Sleeves a size too long, stacked up at the wrist.
        const stack = (t: number, a: number) => 0.009 * Math.sin(t * 42 + Math.sin(a) * 1.5) * smooth(1.35, 1.75, t) + 0.006 * Math.sin(t * 30 + a * 2) * Math.exp(-(((t - 1) / 0.2) ** 2));
        const arm = m.sleeve(s, [[-0.2, 0.062, 0.07], [0.05, 0.078, 0.084], [0.5, 0.068, 0.072], [1.0, 0.066, 0.07], [1.5, 0.068, 0.071], [1.82, 0.072, 0.074], [1.95, 0.052, 0.054]], close ? (t) => (t > 1.87 ? 0x5a3a2e : weave(t * 0.25 + 0.06)) : armband.color, { rows: close ? 26 : 10, cols: 20, cap0: 0.035, cap1: 0.01, relief: stack, stops: close ? [1.87, ...edges(-0.2 + 0.24, 1.87 + 0.24, 0.25).map((x) => x - 0.24)] : armband.stops.filter((x) => x < 1.9) });
        for (const [x, q, l] of [[0.93, 0.0, 0.9], [1.03, 0.2, 1.1], [1.1, -0.2, 0.7], [1.5, 1.2, 1.0], [1.62, -0.6, 1.2], [1.73, 0.8, 1.1], [0.12, -out * 1.5, 0.9], [0.22, -out * 1.4, 0.7]]) arm.stroke(m.sc, [[x, q - l], [x + 0.05, q], [x, q + l]], 0.0028, pen);
        m.hand(s, 0x4b4f45, { fingers: k.skin, cuff: 0x4b4f45, cuffLen: 0.3, cuffR: 0.04 });
      }

      m.neck(k.skin, 0.05);
      m.skull();
      m.ears(0.2, -0.05);

      // Long hair that has only ever met snow. It hangs from under the beanie.
      const h = k.hairColor;
      const h2 = shade(h, 0.78);
      const h3 = shade(h, 1.12);
      m.shell(1.1, Math.PI * 2 - 1.1, 0.5, (a) => -0.8 - 0.1 * Math.sin(a * 7), 0.09, h2, { rows: 8, cols: 26 });
      // Flat ribbons in two layers, each with pen lines running down it.
      const lock = (az: number, y0: number, len: number, flare: number, w: number, c: number, wave: number, r = 1) => {
        const at = (u: number, sway: number): [number, number, number] => {
          const q = az + sway;
          const reach = r + flare * u;
          return [Math.sin(q) * 0.84 * reach, y0 - len * u, Math.cos(q) * 0.92 * reach];
        };
        const side = V(Math.sin(az), 0, Math.cos(az));
        const l = m.lock([at(0, 0), at(0.25, wave), at(0.5, -wave * 0.4), at(0.75, wave * 0.8), at(1, -wave * 0.5)], w, w * 0.12, c, { mid: w * 1.1, flat: 0.34, rows: 18, cols: 10, ink: 0.7, front: side, bare: true });
        for (const [a, u0, u1] of [[-0.75, 0.1, 0.8], [0.1, 0.25, 0.95], [0.85, 0.05, 0.7]]) l.stroke(m.sc, [[u0, a], [(u0 + u1) / 2, a * 0.8], [u1, a * 0.6]], 0.0022, 0x4a3018, { rows: 12 });
      };
      for (const n of [1, -1]) {
        for (const [az, y0, len, fl, w, c, wv] of [
          [1.5, 0.3, 1.5, 0.22, 0.26, 1, 0.07], [1.95, 0.3, 1.62, 0.26, 0.28, 0, -0.07], [2.4, 0.3, 1.7, 0.28, 0.28, 1, 0.08], [2.85, 0.3, 1.66, 0.3, 0.28, 0, -0.07],
        ].filter((_, i) => close || i > 1)) lock(n * az, y0, len, fl, w, c ? h : h2, n * wv);
        for (const [az, y0, len, fl, w, c, wv] of [
          [0.98, 0.42, n > 0 ? 1.42 : 1.6, 0.1, 0.15, 2, 0.1], [1.2, 0.4, n > 0 ? 1.75 : 1.5, 0.2, 0.2, 0, -0.09], [1.72, 0.35, 1.3, 0.24, 0.2, 2, 0.1], [2.2, 0.35, 1.45, 0.26, 0.22, 2, -0.09], [2.65, 0.35, 1.3, 0.28, 0.2, 0, 0.09],
        ].filter((_, i) => close || i < 2)) lock(n * az, y0, len, fl, w, c === 2 ? h3 : h, n * wv, 1.07);
      }
      // One strand that is always in the way.
      lock(0.5, 0.5, 0.95, 0.04, 0.075, h3, 0.07, 1.1);

      // Kitchen foil under the beanie. For safety.
      m.shell(-Math.PI, Math.PI, 0.6, (a) => 0.445 + 0.03 * Math.sin(a * 17) + 0.025 * Math.sin(a * 29 + 1), (a) => 0.1 + 0.02 * Math.sin(a * 23), (_, a) => (Math.sin(a * 31) + Math.sin(a * 13 + 2) > 0.2 ? 0xf2f5fa : 0xaab4c4), { rows: 3, cols: close ? 84 : 16, ink: 0.7, unlit: 0.35 });
      // Ribbed beanie with a fat folded brim and a tired tip.
      const knit = k.accent;
      const rib = (a: number, n: number) => (close ? 0.014 * Math.pow(Math.abs(Math.sin(a * n)), 0.6) : 0);
      m.shell(-Math.PI, Math.PI, Math.PI / 2, 0.66, (a, u) => 0.15 + rib(a, 22) + (0.16 + 0.3 * smooth(0.05, 0.6, u)) * (0.9 - 0.25 * Math.cos(a)), knit, { rows: 18, cols: close ? 88 : 24 });
      m.shell(-Math.PI, Math.PI, 0.78, (a) => 0.45 + 0.05 * Math.cos(a), (a, u) => 0.25 + rib(a, 22) + 0.05 * Math.sin(u * Math.PI), shade(knit, 0.82), { rows: 6, cols: close ? 88 : 24 });
      m.lock([[0, 1.3, -0.1], [0.05, 1.5, -0.6], [0.1, 1.3, -1.15], [0.12, 0.8, -1.4]], 0.72, 0.26, knit, { mid: 0.6, rows: 16, cols: close ? 18 : 14, bare: true });
      goggles(m, 0xffa02e, 1.0, 0.36);

      // Wooden beads.
      for (let i = 0; i < (close ? 9 : 0); i++) {
        const a = -0.72 + (i / 8) * 1.44;
        m.ball('chest', V(Math.sin(a) * 0.085, y - 0.052 - Math.cos(a) * 0.05 + 0.02, 0.055 + Math.cos(a) * 0.055), 0.0115, i === 4 ? 0x3f9a8f : i % 2 ? 0x8a5a34 : 0x5f3b22, { ink: 0.5, seg: 7 });
      }
    },
  },

  // ------------------------------------------------------------------ Serenity
  serenity: {
    mood: 'sweet',
    build: { shoulder: 0.168, chest: 0.168, chestDepth: 0.13, waist: 0.122, waistDepth: 0.096, hip: 0.172, hipDepth: 0.135, arm: 0.82, leg: 0.88, legLen: 1.16, armLen: 1.05, neck: 0.78, hand: 0.9, foot: 0.95 },
    head: { w: 0.79, h: 1.1, d: 0.92, jaw: -0.06, square: 0, chin: 0.03, cheek: 0, angle: 0.55, real: 0.85, nose: 0.85, tuck: 0.9 },
    face: {
      comic: 'rgba(206,120,104,0.24)', eyeX: 0.37, eyeY: 0.04, eyeW: 0.2, eyeH: 0.145, iris: '#2f9c86', lashes: 1, shadow: 'rgba(150,120,220,0.4)', brow: '#a87a34', browW: 0.045, browLen: 0.23, browY: 0.29,
      mouthY: -0.53, mouthW: 0.21, lips: 'rgba(206,84,98,0.85)',
    },
    tint: 0xe2231c,
    dress(m) {
      const { look: k, b } = m;
      m.pelvis(k.pants, 0.01);
      for (const s of SIDES) {
        m.trouser(s, [[-0.12, 0.086, 0.094], [0.3, 0.09, 0.096], [1, 0.062, 0.066, 0.004], [1.3, 0.064, 0.072, -0.008], [1.72, 0.088, 0.096], [1.95, 0.108, 0.116]], (t) => (t > 1.86 ? k.accent : k.pants), { stops: [1.86], cap1: 0.006 });
        m.boot(s, k.boots, { sole: WHITE, strap: k.accent, h: 0.05 });
      }
      const rows = m.bodyRows(0.018, -0.015, 0.04);
      rows[3][2] += 0.014;
      const body = m.torso(rows);
      body.emit(m.sc, (t) => (t < 0.015 ? k.accent : k.jacket), { rows: 26, cols: 24, cap0: 0.008, stops: [0.015] });
      rumple(m, body, 0.8);
      // A wrap front: one panel over the other.
      body.patch(m.sc, 0.5, 0.17, (u) => -0.5 + u * 0.3, (u) => -0.5 + u * 1.5 + 0.26, shade(k.jacket, 1.3), { rows: 10, cols: 4, lift: 0.01 });
      body.patch(m.sc, 0.5, 0.34, (u) => 0.5 - u * 0.5, (u) => 0.72 - u * 0.52, shade(k.jacket, 1.3), { rows: 6, cols: 2, lift: 0.008 });
      const sash = m.torso([[0.1, b.waist + 0.03, b.waistDepth + 0.03], [0.15, b.waist + 0.034, b.waistDepth + 0.034], [0.2, b.waist + 0.03, b.waistDepth + 0.03]]);
      sash.emit(m.sc, k.accent, { rows: 5, cols: 24, cap0: 0.01, cap1: 0.01 });
      m.ball('spine', V(0.12, m.torsoY(0.14), 0.115), 0.034, shade(k.accent, 0.85));
      m.tail('B', 'hips', [V(0.135, m.torsoY(0.13), 0.12), V(0.175, m.torsoY(0.02), 0.15), V(0.2, m.torsoY(-0.1), 0.16), V(0.215, m.torsoY(-0.22), 0.155)], (u) => [0.022 + u * 0.022, 0.008], k.accent, { stiff: 6 });
      for (const s of SIDES) {
        m.sleeve(s, [[-0.14, 0.05, 0.055], [0.05, 0.056, 0.06], [1, 0.048, 0.05], [1.5, 0.056, 0.06], [1.9, 0.078, 0.086]], (t) => (t > 1.8 ? k.accent : k.jacket), { stops: [1.8], cap0: 0.03, cap1: 0.006 });
        m.hand(s, k.boots, { cuff: k.boots, cuffLen: 0.5, cuffR: 0.044 });
        // Beads on the wrist.
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const d = ARM_DIR[s];
          const p = m.rest.at[`hand${s}`].clone().addScaledVector(d, -0.012).add(V(0, 0, Math.cos(a) * 0.046)).add(V(-d.y, d.x, 0).multiplyScalar(Math.sin(a) * 0.046));
          m.ball(`hand${s}`, p, 0.013, i % 2 ? 0xffd76a : 0x9b5de5, { ink: 0.5, seg: 7 });
        }
      }
      m.neck();
      // Scarf, and a crystal far too big for its chain.
      collar(m, k.accent, 0.088, 0.07, 1.12, 0.515);
      for (const x of [1, -1]) m.rod('chest', V(x * 0.075, m.torsoY(0.49), 0.1), V(0, m.torsoY(0.37), 0.172), 0.007, 0xffd76a, { ink: 0.5 });
      m.rod('chest', V(0, m.torsoY(0.375), 0.178), V(0, m.torsoY(0.34), 0.18), 0.024, 0x6ff0ff, { seg: 6, unlit: 0.6, r2: 0.034 });
      m.rod('chest', V(0, m.torsoY(0.34), 0.18), V(0, m.torsoY(0.27), 0.182), 0.034, 0x3fd6ee, { seg: 6, unlit: 0.6, r2: 0.002 });
      m.skull();
      m.ears(0.14);
      m.nose(0.075, 0.1, 0.15, -0.13, 0.93);
      const h = k.hairColor;
      const h2 = shade(h, 0.85);
      hairCap(m, h, 0.66, 0.1, -0.75, 0.09);
      // Center part with two curtains.
      for (const s of [1, -1]) {
        m.lock([[0, 1.0, 0.45], [s * 0.38, 0.92, 0.78], [s * 0.78, 0.45, 0.72], [s * 0.92, -0.12, 0.42]], 0.13, 0.03, h, { mid: 0.17, flat: 0.7, rows: 12 });
        m.lock([[s * 0.8, 0.2, 0.3], [s * 0.96, -0.2, 0.36], [s * 0.86, -0.72, 0.42]], 0.07, 0.02, h2, { rows: 8 });
      }
      m.shell(-Math.PI, Math.PI, (a) => 0.72 - 0.35 * smooth(1, 2.4, Math.abs(a)), (a) => 0.6 - 0.35 * smooth(1, 2.4, Math.abs(a)), 0.15, k.accent, { rows: 2, cols: 32, ink: 0.7 });
      m.ball('head', m.headPoint(0, 0.66, 0.17), 0.1 * m.R, 0xff7ab8, { unlit: 0.4, ink: 0.7 });
      const c = m.onHead(0, 0.42, -1.02);
      m.ball('head', c, 0.19 * m.R, k.accent, { scale: [1.1, 1.1, 0.8] });
      m.tail('A', 'head', [c, c.clone().add(V(0, 0.03, -0.09)), c.clone().add(V(0, -0.15, -0.16)), c.clone().add(V(0, -0.4, -0.15))], (u) => {
        const r = 0.024 + 0.034 * Math.sin(Math.min(1, u * 1.35 + 0.1) * Math.PI * 0.8) - 0.034 * u;
        return [r * 1.1, r];
      }, (t) => (t > 0.86 ? h2 : h), { rows: 18, stiff: 5, cap: 0.008, hair: h });
    },
  },

  // ------------------------------------------------------------------ Vadim
  vadim: {
    mood: 'neutral',
    build: { shoulder: 0.285, chest: 0.285, chestDepth: 0.2, waist: 0.27, waistDepth: 0.2, hip: 0.245, hipDepth: 0.185, belly: 0.045, arm: 1.3, forearm: 1.35, leg: 1.2, legLen: 1.03, armLen: 1.08, torsoLen: 1.08, neck: 1.7, hand: 1.22, foot: 1.2, stance: 0.29 },
    head: { w: 0.87, h: 1.06, d: 0.95, jaw: 0.08, square: 0.7, chin: 0.05, cheek: 0.03, angle: 0.5, real: 1.25, nose: 1.35, tuck: 0.94 },
    face: {
      comic: 'rgba(150,76,54,0.36)', eyeX: 0.37, eyeY: 0.04, eyeW: 0.165, eyeH: 0.1, iris: '#7d8fa3', brow: '#4a4550', browW: 0.12, browLen: 0.26, browY: 0.23, mouthY: -0.55, mouthW: 0.24,
      bags: 'rgba(120,60,60,0.5)', wrinkles: 'rgba(110,56,44,0.55)',
    },
    dress(m) {
      const { look: k, b } = m;
      const suit = 0x3b3f55;
      const suit2 = 0x4b506b;
      m.pelvis(suit, 0.012);
      for (const s of SIDES) {
        const t = m.trouser(s, [[-0.12, 0.118, 0.126], [0.3, 0.126, 0.134], [1, 0.1, 0.106], [1.6, 0.09, 0.098], [1.95, 0.098, 0.11]], suit, { cap1: 0.008 });
        t.patch(m.sc, 0.3, 1.88, -0.05, 0.05, shade(suit, 0.72), { rows: 12, cols: 1, ink: 0, lift: 0.005 });
        m.boot(s, 0x1d1d27, { sole: 0x6b2a1c, toe: 0x3a3a4a, h: 0.05, lace: 0x6b2a1c });
      }
      const rows = m.bodyRows(0.022, -0.13, 0.05);
      const body = m.torso(rows, { square: 2.7 });
      body.emit(m.sc, suit, { rows: 26, cols: 30, cap0: 0.01 });
      rumple(m, body, 1.1);
      // Shirt and tie show in the open front, lapels fold over them.
      body.patch(m.sc, 0.52, 0.17, (u) => -0.34 * (1 - u), (u) => 0.34 * (1 - u), 0xf3f3f8, { rows: 10, cols: 6, lift: 0.005, ink: 0.3 });
      body.patch(m.sc, 0.49, 0.2, (u) => -0.05 - 0.05 * u, (u) => 0.05 + 0.05 * u, 0xc4161f, { rows: 10, cols: 2, lift: 0.018, ink: 0.5 });
      body.patch(m.sc, 0.525, 0.485, -0.09, 0.09, 0xe02430, { rows: 2, cols: 2, lift: 0.03, ink: 0.5 });
      for (const s of [1, -1]) {
        const inner = (u: number) => s * (0.33 * (1 - u) + 0.01);
        const outer = (u: number) => s * (0.33 * (1 - u) + 0.01 + 0.34 * Math.sin(Math.min(1, u * 1.5 + 0.18) * Math.PI) ** 0.8 * (1 - u * 0.4));
        body.patch(m.sc, 0.53, 0.17, s > 0 ? inner : outer, s > 0 ? outer : inner, suit2, { rows: 14, cols: 4, lift: 0.02, ink: 0.6 });
        body.patch(m.sc, 0.06, 0.03, s > 0 ? 0.55 : -1.05, s > 0 ? 1.05 : -0.55, suit2, { rows: 1, cols: 4, lift: 0.014 });
      }
      for (const t of [0.14, 0.05]) m.ball('spine', body.point(t, 0, 0.012), 0.019, 0xffc93c, { scale: [1, 1, 0.5] });
      body.patch(m.sc, 0.375, 0.41, 0.78, 1.0, 0xe02430, { rows: 2, cols: 2, lift: 0.03, ink: 0.6 });
      const c = collar(m, 0xf3f3f8, 0.118, 0.05, 1.05, 0.52);
      void c;
      for (const s of SIDES) {
        m.sleeve(s, [[-0.2, 0.092, 0.1], [0.05, 0.112, 0.118], [0.5, 0.1, 0.106], [1, 0.088, 0.092], [1.9, 0.078, 0.082]], suit, { cap0: 0.05, cap1: 0.008, rows: 24 });
        m.sleeve(s, [[1.84, 0.07, 0.074], [2.0, 0.07, 0.074]], 0xf3f3f8, { rows: 2, cap0: 0.004, cap1: 0.006 });
        m.hand(s, k.skin, { skin: true, fat: 1.15 });
        const d = ARM_DIR[s];
        const ringAt = m.rest.at[`rest${s}`].clone().addScaledVector(d, 0.018);
        m.ring(`rest${s}`, ringAt.add(V(0, 0, 0.02)), 0.03, 0.009, 0xffc93c, { rot: [0, Math.PI / 2, sgn(s) * -0.87], seg: 10, ink: 0.5 });
      }
      m.neck();
      m.skull();
      m.nose(0.17, 0.15, 0.19, -0.14, 0.88);
      // Beard: full along the jaw, with a great wide mustache on top.
      const h = k.hairColor;
      m.shell(-1.75, 1.75, (a) => {
        const x = Math.abs(a);
        return x < 0.45 ? -0.84 + x * 0.1 : x < 1.0 ? mix(-0.8, -0.4, smooth(0.45, 1.0, x)) : mix(-0.4, 0.1, smooth(1.0, 1.6, x));
      }, -1.35, (a, u) => 0.13 + 0.1 * Math.max(0, Math.cos(a)) * (1 - u), h, { rows: 9, cols: 30 });
      for (const s of [1, -1]) m.lock([[s * 0.02, -0.3, 1.0], [s * 0.28, -0.33, 1.02], [s * 0.56, -0.5, 0.84], [s * 0.68, -0.72, 0.66]], 0.13, 0.03, shade(h, 1.12), { mid: 0.13, rows: 10 });
      m.shell(1.9, Math.PI * 2 - 1.9, 0.1, -0.52, 0.05, h, { rows: 5, cols: 16, ink: 0.6 });
      // Fur hat with the flaps down.
      const f = 0x9a8d86;
      const f2 = 0x6d615e;
      m.shell(-Math.PI, Math.PI, Math.PI / 2, 0.5, (a, u) => 0.24 + 0.34 * smooth(0, 0.7, u) * (1 - 0.35 * smooth(0.8, 1, u)) + 0.03 * Math.sin(a * 9) * (1 - u), f, { rows: 10, cols: 40 });
      m.shell(-1.0, 1.0, (a) => 1.02 - a * a * 0.12, 0.4, (a, u) => 0.42 + 0.03 * Math.sin(a * 17 + u * 6), f2, { rows: 6, cols: 26 });
      m.shell(0.95, Math.PI * 2 - 0.95, 0.72, (a) => (Math.abs(a - Math.PI) < 1.0 ? 0.0 : Math.abs(a - Math.PI) < 1.95 ? -0.5 + 0.4 * smooth(1.55, 0.95, Math.abs(a - Math.PI)) : -0.3), (a, u) => 0.24 + 0.028 * Math.sin(a * 15 + u * 7), f2, { rows: 9, cols: 50 });
      m.ball('head', m.headPoint(0, 0.72, 0.46), 0.12 * m.R, 0xffc93c, { scale: [1, 1, 0.5], ink: 0.7 });
      void b;
    },
  },

  // ------------------------------------------------------------------ Bex
  bex: {
    mood: 'sweet',
    build: { shoulder: 0.17, chest: 0.168, chestDepth: 0.136, waist: 0.12, waistDepth: 0.098, hip: 0.18, hipDepth: 0.145, arm: 0.82, leg: 0.95, legLen: 1.08, neck: 0.74, hand: 0.98, foot: 1.12 },
    head: { w: 0.81, h: 1.07, d: 0.93, jaw: -0.06, square: 0, chin: 0.03, cheek: 0.02, angle: 0.55, real: 0.8, nose: 0.75, tuck: 0.9 },
    face: {
      comic: 'rgba(214,112,104,0.24)', eyeX: 0.37, eyeY: 0.03, eyeW: 0.21, eyeH: 0.165, iris: '#8a3fe0', lashes: 2, shadow: 'rgba(40,200,215,0.5)', brow: '#b02f7c', browW: 0.05, browLen: 0.23, browY: 0.3,
      mouthY: -0.53, mouthW: 0.22, lips: 'rgba(222,38,116,0.9)', cheeks: 'rgba(255,90,150,0.25)', mole: [0.36, -0.42],
    },
    dress(m) {
      const { look: k } = m;
      const pants = 0x5a3f96;
      m.pelvis(pants, 0.004, 0.06);
      for (const s of SIDES) {
        const t = m.trouser(s, [[-0.12, 0.09, 0.1], [0.3, 0.095, 0.102], [1, 0.064, 0.069, 0.004], [1.35, 0.066, 0.074, -0.01], [1.9, 0.05, 0.054]], pants);
        const a = sgn(s) * -Math.PI / 2;
        t.patch(m.sc, 0.05, 1.8, a - 0.24, a + 0.24, k.accent, { rows: 14, cols: 2, ink: 0.3 });
        m.boot(s, k.boots, { sole: k.jacket, strap: DARK, cuff: WHITE, h: 0.11, fat: 1.1 });
      }
      const rows = m.bodyRows(0.012, 0.045, 0.012);
      rows[3][2] += 0.02;
      const body = m.torso(rows);
      body.emit(m.sc, (t) => (t < 0.075 ? k.accent : k.jacket), { rows: 24, cols: 26, cap0: 0.01, stops: [0.075] });
      rumple(m, body, 0.7);
      body.patch(m.sc, 0.545, 0.415, (u) => -1.15 * Math.pow(Math.max(0, 1 - u * u), 0.9) - 0.05, (u) => 1.15 * Math.pow(Math.max(0, 1 - u * u), 0.9) + 0.05, k.skin, { rows: 10, cols: 8, lift: 0.005, ink: 0.35, skin: true });
      // Lightning down the front of the top.
      body.patch(m.sc, 0.3, 0.2, (u) => 0.06 - u * 0.24, (u) => 0.3 - u * 0.2, k.accent, { rows: 4, cols: 2, lift: 0.01, ink: 0.5 });
      body.patch(m.sc, 0.225, 0.11, (u) => -0.06 - u * 0.04, (u) => 0.28 - u * 0.36, k.accent, { rows: 4, cols: 2, lift: 0.01, ink: 0.5 });
      for (const s of SIDES) {
        m.sleeve(s, [[-0.14, 0.05, 0.056], [0.05, 0.062, 0.066], [0.5, 0.07, 0.072], [1, 0.064, 0.064], [1.6, 0.074, 0.074], [1.85, 0.05, 0.05]], (t) => (t > 1.72 || (t > 0.5 && t < 0.72) ? k.accent : t > 0.72 ? WHITE : k.jacket), { stops: [0.5, 0.72, 1.72], cap0: 0.03, cap1: 0.006, rows: 26 });
        m.hand(s, k.accent, { fingers: k.skin, cuff: DARK, cuffLen: 0.35, cuffR: 0.046 });
      }
      m.neck();
      m.ring('neck', m.rest.at.neck.clone().add(V(0, 0.035, 0.005)), 0.056, 0.012, DARK, { rot: [Math.PI / 2, 0, 0], ink: 0.5 });
      m.skull();
      m.ears(0.14);
      m.nose(0.07, 0.07, 0.11, -0.15, 0.93);
      const h = k.hairColor;
      const h2 = 0xff5cb4;
      hairCap(m, h, 0.58, 0.12, -0.55, 0.1);
      // Straight fringe cut into chunky locks.
      for (let i = 0; i < 6; i++) {
        const x = -0.55 + i * 0.22;
        m.lock([[x * 0.7, 1.0, 0.55], [x * 1.05, 0.82, 0.9], [x * 1.15, 0.38 + Math.abs(i - 2.5) * -0.02, 1.0]], 0.15, 0.07, i % 2 ? h2 : h, { flat: 0.55, mid: 0.17, rows: 9 });
      }
      for (const s of [1, -1]) m.lock([[s * 0.72, 0.6, 0.55], [s * 0.94, 0.1, 0.55], [s * 0.9, -0.55, 0.52]], 0.12, 0.02, h, { mid: 0.11, rows: 9 });
      // High pigtails that stand well clear of the head.
      for (const s of SIDES) {
        const n = sgn(s);
        const c = m.onHead(n * 0.82, 0.72, -0.25);
        m.ring('head', c, 0.1 * m.R * 1.6, 0.07 * m.R, k.accent, { rot: [0, Math.PI / 2, n * 0.55] });
        m.tail(s === 'L' ? 'A' : 'B', 'head', [c, c.clone().add(V(n * 0.1, 0.06, -0.02)), c.clone().add(V(n * 0.18, -0.08, -0.03)), c.clone().add(V(n * 0.19, -0.31, 0))], (u) => {
          const r = 0.02 + 0.034 * Math.sin(Math.min(1, u * 1.2 + 0.08) * Math.PI * 0.82) - 0.02 * u;
          return [r, r];
        }, (t) => (t > 0.68 ? k.accent : t > 0.5 ? h2 : h), { rows: 20, stiff: 7, cols: 12, cap: 0.008, hair: h2 });
      }
      // Camera rig on a strap: tall enough to be part of her outline.
      m.shell(-Math.PI, Math.PI, (a) => 0.98 - 0.5 * smooth(0.8, 2.4, Math.abs(a)), (a) => 0.8 - 0.5 * smooth(0.8, 2.4, Math.abs(a)), 0.17, DARK, { rows: 2, cols: 32, ink: 0.6 });
      const c = m.onHead(0, 1.3, 0.34);
      const R = m.R;
      m.box('head', c.clone().add(V(0, -0.2 * R, -0.05 * R)), 0.24 * R, 0.24 * R, 0.3 * R, 0x565b6b, { ink: 0.7 });
      m.box('head', c, 0.62 * R, 0.44 * R, 0.5 * R, DARK, { r: 0.07 * R });
      m.rod('head', c.clone().add(V(0.05 * R, 0, 0.24 * R)), c.clone().add(V(0.05 * R, 0, 0.42 * R)), 0.17 * R, 0x565b6b, { seg: 14 });
      m.ball('head', c.clone().add(V(0.05 * R, 0, 0.4 * R)), 0.125 * R, 0x59d8ff, { ink: 0, unlit: 1, scale: [1, 1, 0.4] });
      m.ball('head', c.clone().add(V(0.09 * R, 0.05 * R, 0.45 * R)), 0.035 * R, WHITE, { ink: 0, unlit: 1, seg: 6 });
      m.ball('head', c.clone().add(V(-0.22 * R, 0.13 * R, 0.25 * R)), 0.05 * R, 0xff2a2a, { ink: 0, unlit: 1, seg: 8 });
      m.box('head', c.clone().add(V(-0.18 * R, 0.3 * R, -0.02 * R)), 0.14 * R, 0.16 * R, 0.3 * R, k.accent, { ink: 0.6 });
      m.rod('head', c.clone().add(V(0.22 * R, 0.2 * R, -0.12 * R)), c.clone().add(V(0.3 * R, 0.62 * R, -0.16 * R)), 0.025 * R, DARK, { ink: 0.5 });
      m.ball('head', c.clone().add(V(0.3 * R, 0.64 * R, -0.16 * R)), 0.06 * R, 0xff2a2a, { unlit: 0.8, ink: 0.5, seg: 8 });
      // Big headphones.
      for (const n of [1, -1]) {
        const e = m.headPoint(n * 1.52, 0.02, 0.1);
        m.rod('head', e.clone().add(V(n * -0.05 * R, 0, 0)), e.clone().add(V(n * 0.17 * R, 0, 0)), 0.3 * R, k.jacket, { seg: 18 });
        m.rod('head', e.clone().add(V(n * 0.16 * R, 0, 0)), e.clone().add(V(n * 0.21 * R, 0, 0)), 0.19 * R, k.accent, { seg: 16, ink: 0.4, unlit: 0.5 });
      }
    },
  },

  // ------------------------------------------------------------------ Duke
  duke: {
    mood: 'smug',
    build: { shoulder: 0.232, chest: 0.222, chestDepth: 0.155, waist: 0.155, waistDepth: 0.118, hip: 0.17, hipDepth: 0.135, arm: 1.02, leg: 1, legLen: 1.13, armLen: 1.05, neck: 1.1, hand: 1.08, foot: 1.05 },
    head: { w: 0.82, h: 1.12, d: 0.94, jaw: 0.05, square: 0.6, chin: 0.09, cheek: 0, angle: 1, real: 1.15, tuck: 0.92 },
    face: {
      comic: 'rgba(150,80,48,0.34)', eyeX: 0.37, eyeY: 0.05, eyeW: 0.175, eyeH: 0.115, iris: '#3f74c8', brow: '#23232c', browW: 0.085, browLen: 0.25, browY: 0.25, mouthY: -0.53, mouthW: 0.27,
      squareJaw: 'rgba(90,44,30,0.8)', tan: 'rgba(255,226,196,0.45)',
    },
    dress(m) {
      const { look: k } = m;
      const suit = k.jacket;
      const black = 0x2a2b38;
      m.pelvis(black, 0.008);
      for (const s of SIDES) {
        const t = m.trouser(s, [[-0.12, 0.098, 0.106], [0.35, 0.102, 0.112], [1, 0.072, 0.078, 0.004], [1.35, 0.074, 0.084, -0.012], [1.92, 0.06, 0.066]], (q) => (q < 0.12 ? black : q > 1.1 && q < 1.2 ? WHITE : q < 1.1 ? black : suit), { stops: [0.12, 1.1, 1.2] });
        const a = sgn(s) * -Math.PI / 2;
        t.patch(m.sc, 0.06, 1.06, a - 0.3, a + 0.3, suit, { rows: 10, cols: 3, ink: 0.3 });
        m.boot(s, WHITE, { sole: black, strap: black, cuff: suit, h: 0.1 });
      }
      const rows = m.bodyRows(0.014, -0.045, 0.014);
      const body = m.torso(rows);
      body.emit(m.sc, suit, { rows: 26, cols: 28, cap0: 0.01 });
      rumple(m, body, 0.8);
      // Chevrons across the chest and back. Up close they are clean bands, from the hill small steps do.
      const near = coarse(100, 0) === 100;
      for (const c of [0, Math.PI]) {
        for (const [t, col] of [[0.33, black], [0.27, WHITE], [0.21, black]] as const) {
          for (const n of [1, -1]) {
            if (near) {
              body.stroke(m.sc, [[t + 0.02, c - n * 0.03], [t + 0.075, c + n * 0.72], [t + 0.13, c + n * 1.47]], 0.0215, col, { even: true, unlit: 0, lift: 0.005, rows: 18 });
              continue;
            }
            const r = 7;
            for (let i = 0; i < r; i++) {
              const u0 = (i / r) * 1.45;
              const u1 = ((i + 1.05) / r) * 1.45;
              const rise = ((u0 + u1) / 2) * 0.075;
              body.patch(m.sc, t + rise, t + rise + 0.042, c + (n > 0 ? u0 : -u1), c + (n > 0 ? u1 : -u0), col, { rows: 1, cols: 1, lift: 0.006, ink: 0 });
            }
          }
        }
      }
      zip(body, m, 0.36, 0.53, black, 0.04);
      collar(m, black, 0.1, 0.075, 1.16, 0.515);
      // His own medal. He won it. Ask him about it.
      for (const n of [1, -1]) strand(m.sc, [body.point(0.5, n * 0.75, 0.012), body.point(0.42, n * 0.42, 0.012), body.point(0.34, n * 0.2, 0.014), body.point(0.265, n * 0.05, 0.018)], () => [0.012, 0.006], [[B.chest, 1]], n > 0 ? 0xe2313c : 0xf5f5fa, { ink: 0.5, cols: 8 });
      m.rod('chest', V(0, m.torsoY(0.235), 0.178), V(0, m.torsoY(0.235), 0.2), 0.05, 0xffd02e, { seg: 20 });
      m.rod('chest', V(0, m.torsoY(0.235), 0.198), V(0, m.torsoY(0.235), 0.206), 0.032, 0xfff0a0, { seg: 16, ink: 0 });
      for (const s of SIDES) {
        m.sleeve(s, [[-0.18, 0.068, 0.076], [0.05, 0.082, 0.088], [0.5, 0.072, 0.076], [1, 0.062, 0.066], [1.9, 0.054, 0.058]], (t) => (t > 0.62 && t < 0.74 ? WHITE : t > 0.74 ? black : suit), { stops: [0.62, 0.74], cap0: 0.04, cap1: 0.006, rows: 26 });
        m.hand(s, WHITE, { fingers: suit, cuff: black, trim: suit, cuffLen: 0.75, cuffR: 0.06 });
      }
      m.neck();
      m.skull();
      m.ears(0.15);
      m.nose(0.1, 0.13, 0.2, -0.1, 0.9);
      // A pompadour that arrives before he does: swept locks over a tight base.
      const h = 0x2b2735;
      const h2 = 0x4d4763;
      hairCap(m, h, 0.74, 0.14, -0.5, 0.06);
      for (const n of [1, -1]) m.shell(n > 0 ? 1.0 : -1.45, n > 0 ? 1.45 : -1.0, 0.4, -0.28, 0.045, h, { rows: 5, cols: 4, ink: 0.6 });
      const sweep: [number, number][] = [[-0.5, 0.2], [-0.25, 0.27], [0, 0.3], [0.25, 0.27], [0.5, 0.2]];
      sweep.forEach(([x, r], i) => m.lock([[x * 0.85, 0.72, 0.62], [x * 1.0, 1.02, 1.0], [x * 1.05, 1.32, 0.72], [x * 0.95, 1.24, -0.1], [x * 0.7, 0.85, -0.78]], r * 0.75, 0.05, i % 2 ? h2 : h, { mid: r * 0.95, rows: 14, cols: 10 }));
      m.lock([[0.2, 1.1, 0.9], [0.34, 1.0, 1.16], [0.22, 0.72, 1.12], [0.34, 0.62, 1.0]], 0.07, 0.015, h, { rows: 10 });
    },
  },

  // ------------------------------------------------------------------ Mabel
  mabel: {
    mood: 'sweet',
    build: { shoulder: 0.172, chest: 0.195, chestDepth: 0.165, waist: 0.2, waistDepth: 0.17, hip: 0.215, hipDepth: 0.17, belly: 0.025, arm: 0.92, leg: 0.98, legLen: 0.94, torsoLen: 0.96, neck: 0.85, hand: 1.02, foot: 1.12, stance: 0.27 },
    head: { w: 0.86, h: 1.03, d: 0.94, jaw: 0.0, square: 0.1, chin: 0.06, cheek: 0.05, angle: 0.3, real: 1, nose: 1.15, tuck: 0.95 },
    stoop: 15,
    face: {
      comic: 'rgba(190,104,92,0.3)', eyeX: 0.37, eyeY: 0.03, eyeW: 0.175, eyeH: 0.135, iris: '#3f93b8', lashes: 1, brow: '#a9adbb', browW: 0.05, browLen: 0.2, browY: 0.33, mouthY: -0.53, mouthW: 0.24,
      lips: 'rgba(206,46,98,0.85)', wrinkles: 'rgba(140,70,62,0.7)', cheeks: 'rgba(244,110,130,0.3)', teeth: '#fff9ea',
    },
    dress(m) {
      const { look: k, b } = m;
      const cream = k.accent;
      const pink = k.gear;
      const pants = 0x6a6390;
      m.pelvis(pants, 0.014);
      for (const s of SIDES) {
        m.trouser(s, [[-0.12, 0.1, 0.108], [0.3, 0.108, 0.114], [1, 0.086, 0.09], [1.5, 0.086, 0.092], [1.8, 0.09, 0.1], [1.9, 0.07, 0.076]], pants);
        m.boot(s, k.boots, { sole: cream, h: 0.1, fat: 1.08 });
        // Fluffy boot tops.
        const at = m.rest.at[`foot${s}`];
        const tufts = coarse(9, 5);
        for (let i = 0; i < tufts; i++) {
          const a = (i / tufts) * Math.PI * 2;
          m.ball(`shin${s}`, V(at.x + Math.sin(a) * 0.074, at.y + 0.1 + (i % 2) * 0.008, -0.02 + Math.cos(a) * 0.08), 0.24 / tufts + 0.009, cream, { seg: 9, ink: 0.8 });
        }
        for (let i = 0; i < (coarse(9, 0) === 9 ? 9 : 0); i++) {
          const a = (i / 9) * Math.PI * 2;
          m.ball(`shin${s}`, V(at.x + Math.sin(a) * 0.05, at.y + 0.1, -0.02 + Math.cos(a) * 0.055), 0.036, cream, { seg: 8, ink: 0 });
        }
      }
      // A knitted sweater: every band of the pattern is real geometry, colored stitch by stitch.
      const rows = m.bodyRows(0.03, -0.1, 0.035);
      const body = m.torso(rows, { square: 2.25 });
      const knit = (t: number, a: number): number => {
        const col = Math.floor((a / (Math.PI * 2)) * 48);
        if (t < -0.055) return col % 2 ? shade(k.jacket, 0.82) : k.jacket;
        const band = (t - 0.25) / 0.0125;
        if (band > 0 && band < 11) {
          const r = Math.floor(band);
          if (r === 0 || r === 10) return pink;
          if (r === 1 || r === 9) return cream;
          // Diamonds.
          const d = Math.abs((col % 8) - 3.5) + Math.abs(r - 5);
          return d < 1.6 ? pink : d < 3.6 ? cream : k.jacket;
        }
        const low = Math.floor((t - 0.02) / 0.0125);
        if (low >= 0 && low < 3) return (col + low * 2) % 4 < 2 ? cream : pink;
        return k.jacket;
      };
      body.emit(m.sc, knit, { exact: true, rows: coarse(52, 18), cols: coarse(48, 18), cap0: 0.012, stops: [-0.055] });
      rumple(m, body, 1);
      for (const s of SIDES) {
        const arm = (t: number, a: number) => {
          const r = Math.floor((t - 0.62) / 0.055);
          const col = Math.floor((a / (Math.PI * 2)) * 16);
          if (r === 0 || r === 5) return pink;
          if (r > 0 && r < 5) return (col + r) % 4 < 2 ? cream : k.jacket;
          return k.jacket;
        };
        m.sleeve(s, [[-0.16, 0.062, 0.068], [0.05, 0.074, 0.08], [1, 0.066, 0.068], [1.5, 0.072, 0.074], [1.85, 0.064, 0.066]], arm, { rows: 38, cols: 16, cap0: 0.035, cap1: 0.008 });
        m.hand(s, pink, { cuff: cream, cuffLen: 0.62, cuffR: 0.066, fat: 1.1 });
      }
      m.neck();
      // Scarf: a fat loop and one long end that flies behind her.
      const loop = m.torsoY(0.545);
      m.ring('chest', V(0, loop + 0.02, 0.004), 0.108, 0.05, pink, { rot: [Math.PI / 2 - 0.12, 0, 0], scale: [1, 0.95, 1.05] });
      if (coarse(9, 0) === 9) m.ring('chest', V(0, loop + 0.052, 0.012), 0.096, 0.036, shade(pink, 1.25), { rot: [Math.PI / 2 - 0.2, 0.1, 0] });
      const sc = V(0.11, loop + 0.01, -0.09);
      m.tail('B', 'chest', [sc, V(0.17, loop - 0.1, -0.2), V(0.19, loop - 0.27, -0.24), V(0.2, loop - 0.47, -0.24)], (u) => [0.05 + 0.012 * u, 0.018], (t) => (t > 0.92 || (Math.floor(t * 9) % 2 === 1 && t > 0.45) ? cream : pink), { rows: 26, stiff: 2.6, weight: 4, front: V(0.4, 0, 1) });
      // Her handbag goes where she goes.
      const e = m.rest.at.foreL.clone().addScaledVector(ARM_DIR.L, 0.1);
      m.ring('foreL', e, 0.082, 0.014, 0x8a3b2c, { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1], ink: 0.6, seg: 18 });
      const top = e.clone().add(V(0.0, -0.08, 0));
      m.tail('C', 'foreL', [top, top.clone().add(V(0, -0.05, 0)), top.clone().add(V(0, -0.13, 0)), top.clone().add(V(0, -0.21, 0))], () => [0.01, 0.01], 0x8a3b2c, { bare: true, stiff: 1.2, weight: 9, drag: 1.6 });
      m.box('tailC2', top.clone().add(V(0, -0.11, 0)), 0.1, 0.16, 0.21, 0xa8452f, { r: 0.035 });
      m.box('tailC2', top.clone().add(V(0, -0.055, 0)), 0.108, 0.07, 0.216, 0xc55a3c, { r: 0.03, ink: 0.6 });
      m.ball('tailC2', top.clone().add(V(0.058, -0.075, 0)), 0.02, 0xffd02e, { ink: 0.6, seg: 8 });
      m.ball('tailC2', top.clone().add(V(-0.058, -0.075, 0)), 0.02, 0xffd02e, { ink: 0.6, seg: 8 });

      m.skull();
      m.ears(0.17, -0.06);
      m.nose(0.12, 0.11, 0.17, -0.17, 0.9);
      // Set and curled silver hair: rows of round curls, then the bun with the needles.
      const h = 0xe3e5ee;
      const h2 = 0xc6cad8;
      hairCap(m, h, 0.66, 0.16, -0.45, 0.06);
      const curl = (az: number, el: number, r: number, i: number) => m.ball('head', m.headPoint(az, el, 0.07), r * m.R, i % 3 === 1 ? h2 : h, { seg: 11, scale: [1, 0.92, 1], ink: 0.8 });
      for (let i = 0; i < 9; i++) {
        const az = -1.25 + i * 0.3125;
        curl(az, 0.8 - Math.abs(az) * 0.2, 0.235, i);
      }
      for (const n of [1, -1]) {
        curl(n * 1.5, 0.3, 0.22, 0);
        curl(n * 1.68, -0.02, 0.19, 1);
        curl(n * 2.0, 0.16, 0.22, 2);
        curl(n * 2.5, 0.05, 0.22, 1);
        if (coarse(9, 0) < 9) continue;
        curl(n * 2.1, -0.25, 0.2, 0);
        curl(n * 2.6, -0.38, 0.19, 2);
      }
      curl(Math.PI, -0.1, 0.24, 0);
      curl(Math.PI, -0.45, 0.19, 1);
      const bun = m.onHead(0, 1.12, -0.38);
      m.ball('head', bun, 0.46 * m.R, h, { scale: [1.05, 0.9, 1] });
      m.ring('head', bun.clone().add(V(0, -0.3 * m.R, 0.02)), 0.34 * m.R, 0.09 * m.R, pink, { rot: [Math.PI / 2 - 0.25, 0, 0], ink: 0.7 });
      for (const n of [1, -1]) {
        const d = V(n * 0.78, 0.62, 0.1).normalize();
        const a = bun.clone().addScaledVector(d, -0.72 * m.R);
        const z = bun.clone().addScaledVector(d, 0.95 * m.R);
        m.rod('head', a, z, 0.032 * m.R, 0xffb52e, { ink: 0.7 });
        m.ball('head', z, 0.1 * m.R, pink, { seg: 10, ink: 0.8 });
      }
      // Cat eye glasses.
      const frame = 0xb3164f;
      for (const n of [1, -1]) {
        const c = m.headPoint(n * 0.35, 0.02, 0.13);
        m.ring('head', c, 0.29 * m.R, 0.045 * m.R, frame, { rot: [0, n * 0.3, 0], scale: [1, 0.96, 1], ink: 0.45, seg: 26 });
        const tip = m.headPoint(n * 0.62, 0.26, 0.15);
        m.box('head', tip, 0.2 * m.R, 0.1 * m.R, 0.06 * m.R, frame, { rot: [0, n * 0.5, n * 0.55], ink: 0.45, r: 0.02 * m.R });
        m.rod('head', m.headPoint(n * 0.72, 0.08, 0.13), m.headPoint(n * 1.5, 0.08, 0.1), 0.03 * m.R, frame, { ink: 0.45 });
        // Bead chain.
        const beads = coarse(7, 0) === 7 ? 7 : 0;
        for (let i = 0; i < beads; i++) {
          const u = i / (beads - 1);
          m.ball('head', m.headPoint(n * mix(1.42, 1.75, u), 0.04 - Math.sin(u * 2.6) * 0.5, 0.07), 0.035 * m.R, 0xffd02e, { seg: 6, ink: 0.35 });
        }
      }
      m.rod('head', m.headPoint(-0.08, 0.06, 0.15), m.headPoint(0.08, 0.06, 0.15), 0.035 * m.R, frame, { ink: 0.45 });
      // The phone, for when the family calls.
      const d = ARM_DIR.R;
      const hp = V(d.x * 0.03, d.y * 0.03, 0.045);
      m.box('prop', hp, 0.032, 0.17, 0.085, 0x35384a, { r: 0.012, rot: [0.15, 0, -0.7] });
      m.box('prop', hp.clone().add(V(0.016, -0.012, 0)), 0.012, 0.14, 0.066, 0x8fe3ff, { r: 0.005, rot: [0.15, 0, -0.7], ink: 0, unlit: 1 });
      void b;
    },
  },

  // ------------------------------------------------------------------ Tori
  tori: {
    mood: 'grin',
    build: { shoulder: 0.262, chest: 0.252, chestDepth: 0.172, waist: 0.158, waistDepth: 0.125, hip: 0.2, hipDepth: 0.16, arm: 1.5, forearm: 1.35, leg: 1.28, legLen: 1.06, armLen: 1.04, torsoLen: 1, neck: 1.35, hand: 1.08, foot: 1.1, stance: 0.29 },
    head: { w: 0.81, h: 1.09, d: 0.94, jaw: 0.0, square: 0.35, chin: 0.06, cheek: 0.01, angle: 0.85, real: 1, tuck: 0.87 },
    face: {
      comic: 'rgba(130,62,28,0.34)', eyeX: 0.37, eyeY: 0.04, eyeW: 0.185, eyeH: 0.13, iris: '#3fae5a', lashes: 1, shadow: 'rgba(90,40,30,0.4)', brow: '#8a5a24', browW: 0.065, browLen: 0.24, browY: 0.27,
      mouthY: -0.53, mouthW: 0.27, lips: 'rgba(160,62,46,0.8)', teeth: '#ffffff', squareJaw: 'rgba(90,40,16,0.6)',
    },
    dress(m) {
      const { look: k, b } = m;
      const skin = k.skin;
      const line = shade(skin, 0.68);
      const cloth = 0x343747;
      m.pelvis(cloth, 0.006, 0.115);
      for (const s of SIDES) {
        // Quads and calves.
        const t = m.trouser(s, [[-0.12, 0.118, 0.13], [0.25, 0.132, 0.146, 0.008], [0.6, 0.118, 0.13, 0.012], [0.92, 0.08, 0.088, 0.008], [1.05, 0.078, 0.084, 0.004], [1.35, 0.09, 0.1, -0.016], [1.7, 0.066, 0.07, -0.006], [1.92, 0.058, 0.062]], (q) => (q > 0.98 && q < 1.08 ? k.accent : cloth), { stops: [0.98, 1.08], rows: 26 });
        const a = sgn(s) * -Math.PI / 2;
        t.patch(m.sc, 0.1, 0.9, (u) => a - 0.16 - 0.16 * Math.sin(u * Math.PI), (u) => a + 0.16 + 0.16 * Math.sin(u * Math.PI), k.accent, { rows: 10, cols: 3, ink: 0.35 });
        m.boot(s, WHITE, { sole: k.accent, strap: k.accent, cuff: cloth, h: 0.09 });
      }
      // Bare waist with a real V shape, then a cropped gym top.
      const rows = m.bodyRows(0, -0.02, 0);
      rows[5][1] = b.shoulder * 0.9;
      const skinBody = m.torso(rows);
      skinBody.emit(m.sc, skin, { rows: 26, cols: 30, skin: true });
      for (const t of [0.13, 0.18, 0.225]) for (const n of [1, -1]) skinBody.patch(m.sc, t, t + 0.036, n > 0 ? 0.05 : -0.42, n > 0 ? 0.42 : -0.05, shade(skin, 1.1), { rows: 3, cols: 4, lift: 0.011, ink: 0.32, skin: true });
      for (const n of [1, -1]) skinBody.patch(m.sc, 0.12, 0.25, (u) => n * (0.62 + u * 0.25) - 0.03, (u) => n * (0.62 + u * 0.25) + 0.03, line, { rows: 5, cols: 1, lift: 0.003, ink: 0, skin: true });
      const topRows = m.bodyRows(0.014, 0, 0).filter((r) => r[0] > 0.3);
      topRows[0][0] = 0.275;
      topRows[2][1] = b.shoulder * 0.78;
      const top = m.torso(topRows.slice(0, 3));
      top.emit(m.sc, (t) => (t < 0.302 ? k.accent : cloth), { rows: 12, cols: 30, cap0: 0.008, cap1: 0.03, stops: [0.302] });
      // Racer straps, front and back.
      for (const c of [0, Math.PI]) for (const n of [1, -1]) skinBody.patch(m.sc, 0.42, 0.545, (u) => c + n * (0.62 + u * 0.25) - 0.15, (u) => c + n * (0.62 + u * 0.25) + 0.15, cloth, { rows: 6, cols: 3, lift: 0.014, ink: 0.5 });
      // A dumbbell on the chest.
      const d = (x: number, y: number, w: number, h: number) => m.box('chest', top.point(y, x, 0.006), w, h, 0.016, k.accent, { ink: 0.35, r: 0.006, rot: [0, x, 0] });
      d(0, 0.365, 0.1, 0.014);
      for (const n of [1, -1]) {
        d(n * 0.3, 0.365, 0.02, 0.062);
        d(n * 0.42, 0.365, 0.018, 0.04);
      }
      // Lifting belt.
      const belt = m.torso([[0.03, mix(b.hip, b.waist, 0.45) + 0.018, mix(b.hipDepth, b.waistDepth, 0.45) + 0.018], [0.11, b.waist + 0.02, b.waistDepth + 0.02]]);
      belt.emit(m.sc, 0x8a5630, { rows: 4, cols: 26, cap0: 0.01, cap1: 0.01 });
      belt.patch(m.sc, 0.04, 0.1, -0.24, 0.24, 0xe3c25a, { rows: 2, cols: 3, lift: 0.018 });
      belt.patch(m.sc, 0.056, 0.084, -0.12, 0.12, 0x8a5630, { rows: 1, cols: 1, lift: 0.022, ink: 0.3 });
      for (const s of SIDES) {
        // Shoulders, biceps, triceps and forearms, all visible in outline.
        const flesh = m.sleeve(s, [[-0.32, 0.06, 0.07], [-0.1, 0.098, 0.104], [0.12, 0.11, 0.116], [0.34, 0.088, 0.09, 0.004], [0.56, 0.1, 0.108, 0.014], [0.76, 0.088, 0.094, 0.01], [0.97, 0.064, 0.066], [1.2, 0.082, 0.086, 0.004], [1.45, 0.076, 0.078], [1.95, 0.046, 0.05]], skin, { rows: 34, cols: 18, cap0: 0.04, skin: true });
        for (const [t0, a0, t1, a1] of [[0.3, 1.9, 0.42, 0.9], [0.4, 0.9, 0.82, 0.75], [0.42, 2.2, 0.8, 2.4], [1.06, 0.3, 1.45, 0.8], [0.3, -1.9, 0.42, -0.9], [0.4, -0.9, 0.82, -0.75]]) flesh.stroke(m.sc, [[t0, a0], [(t0 + t1) / 2, (a0 + a1) / 2 + 0.1], [t1, a1]], 0.0034, shade(skin, 0.28));
        m.sleeve(s, [[1.62, 0.066, 0.068], [1.96, 0.056, 0.06]], (t) => (t > 1.74 && t < 1.82 ? WHITE : k.accent), { rows: 6, cap0: 0.008, cap1: 0.006, stops: [1.74, 1.82] });
        m.hand(s, cloth, { fingers: skin, fat: 1.06 });
      }
      m.neck(skin, 0.07);
      m.skull();
      m.ears(0.14);
      m.nose(0.09, 0.11, 0.17, -0.12, 0.88);
      const h = k.hairColor;
      const h2 = shade(h, 0.82);
      hairCap(m, h, 0.6, 0.14, -0.45, 0.07);
      m.shell(-Math.PI, Math.PI, (a) => 0.68 - 0.3 * smooth(1, 2.4, Math.abs(a)), (a) => 0.48 - 0.3 * smooth(1, 2.4, Math.abs(a)), 0.1, (u) => (u > 0.35 && u < 0.65 ? WHITE : k.accent), { rows: 4, cols: 32, ink: 0.7 });
      const c = m.onHead(0, 0.98, -0.5);
      m.ball('head', c, 0.24 * m.R, k.accent, { scale: [1, 0.8, 1] });
      m.tail('A', 'head', [c, c.clone().add(V(0, 0.09, -0.09)), c.clone().add(V(0, -0.02, -0.21)), c.clone().add(V(0, -0.26, -0.26))], (u) => {
        const r = 0.026 + 0.036 * Math.sin(Math.min(1, u * 1.25 + 0.1) * Math.PI * 0.8) - 0.034 * u;
        return [r * 1.15, r];
      }, (t) => (t > 0.8 ? h2 : h), { rows: 20, stiff: 9, cap: 0.008, hair: h });
      for (const n of [1, -1]) m.lock([[n * 0.7, 0.55, 0.62], [n * 0.95, 0.15, 0.62], [n * 0.86, -0.4, 0.58]], 0.07, 0.015, h, { rows: 8 });
    },
  },

  // ------------------------------------------------------------------ Joe
  joe: {
    mood: 'eager',
    build: { shoulder: 0.252, chest: 0.25, chestDepth: 0.18, waist: 0.225, waistDepth: 0.17, hip: 0.215, hipDepth: 0.17, belly: 0.015, arm: 1.15, forearm: 1.2, leg: 1.1, legLen: 1.06, armLen: 1.08, torsoLen: 1.05, neck: 1.3, hand: 1.15, foot: 1.18 },
    head: { w: 0.85, h: 1.09, d: 0.94, jaw: 0.06, square: 0.6, chin: 0.08, cheek: 0.02, angle: 0.8, real: 1.2, nose: 1.2, tuck: 0.93 },
    stick: true,
    face: {
      comic: 'rgba(180,90,66,0.32)', eyeX: 0.37, eyeY: 0.04, eyeW: 0.18, eyeH: 0.125, iris: '#4a8ad4', brow: '#a8381e', browW: 0.1, browLen: 0.25, browY: 0.25, mouthY: -0.54, mouthW: 0.3,
      stubble: 'rgba(150,70,40,0.22)', gap: true, squareJaw: 'rgba(110,48,32,0.55)', bags: 'rgba(150,70,70,0.4)',
    },
    dress(m) {
      const { look: k, b } = m;
      const white = 0xf6f6fa;
      const orange = k.boots;
      const navy = 0x262c48;
      // Short padded hockey pants over striped shin pads.
      m.pelvis(navy, 0.03);
      for (const s of SIDES) {
        m.trouser(s, [[-0.14, 0.12, 0.13], [0.2, 0.15, 0.158], [0.6, 0.152, 0.16], [0.84, 0.138, 0.146]], navy, { rows: 10, cap1: 0.012 }).patch(m.sc, 0.0, 0.8, sgn(s) * -Math.PI / 2 - 0.22, sgn(s) * -Math.PI / 2 + 0.22, orange, { rows: 8, cols: 2, ink: 0.3 });
        m.trouser(s, [[0.7, 0.088, 0.092], [0.95, 0.096, 0.108, 0.01], [1.15, 0.098, 0.112, 0.012], [1.5, 0.092, 0.1, 0.004], [1.94, 0.082, 0.09]], (t) => (t < 1.16 ? k.jacket : t < 1.3 ? white : t < 1.46 ? orange : t < 1.6 ? white : k.jacket), { stops: [1.16, 1.3, 1.46, 1.6], rows: 18 });
        m.boot(s, 0x2b2e39, { sole: orange, h: 0.06, lace: white, toe: 0x454a5c });
      }
      // Jersey: big, boxy, worn over shoulder pads.
      const rows = [
        [-0.13, b.hip + 0.066, b.hipDepth + 0.05, 0.006], [0.05, b.hip + 0.052, b.hipDepth + 0.04, 0.008], [0.2, b.chest + 0.024, b.chestDepth + 0.026, 0.006],
        [0.38, b.chest + 0.04, b.chestDepth + 0.03, 0], [0.45, b.shoulder + 0.02, b.chestDepth + 0.012, 0], [0.505, b.shoulder * 0.84, 0.128, -0.006], [0.55, 0.1, 0.09, -0.006],
      ];
      const body = m.torso(rows, { square: 2.8 });
      body.emit(m.sc, (t) => (t < -0.085 ? white : t < -0.03 ? orange : t < 0.025 ? white : t > 0.47 ? white : k.jacket), { rows: 34, cols: 32, cap0: 0.012, stops: [-0.085, -0.03, 0.025, 0.47] });
      rumple(m, body, 1.2);
      body.patch(m.sc, 0.53, 0.44, (u) => -0.42 * (1 - u), (u) => 0.42 * (1 - u), navy, { rows: 5, cols: 4, lift: 0.006, ink: 0.4 });
      // Crest: a grinning puck with one tooth out.
      const c = body.point(0.285, 0, 0.004);
      m.rod('chest', c.clone().add(V(0, 0, -0.03)), c.clone().add(V(0, 0, 0.012)), 0.098, white, { seg: 26, ink: 0.6 });
      m.rod('chest', c, c.clone().add(V(0, 0, 0.018)), 0.08, 0x2b2e39, { seg: 26, ink: 0.3 });
      for (const n of [1, -1]) m.ball('chest', c.clone().add(V(n * 0.03, 0.026, 0.018)), 0.015, white, { scale: [1, 1.2, 0.4], ink: 0, seg: 8, unlit: 0.5 });
      for (const i of [-2, -1, 1, 2]) m.box('chest', c.clone().add(V(i * 0.018 - 0.0, -0.028 + Math.abs(i) * 0.006, 0.018)), 0.016, 0.026, 0.01, white, { ink: 0, r: 0.003, unlit: 0.5 });
      // Number 13 on the back.
      const back = (x0: number, x1: number, y0: number, y1: number) => body.patch(m.sc, y0, y1, Math.PI + x0, Math.PI + x1, white, { lift: 0.007, rows: 3, cols: 2, ink: 0.35 });
      back(-0.48, -0.3, 0.14, 0.38);
      back(0.3, 0.48, 0.14, 0.38);
      for (const y of [0.14, 0.241, 0.342]) back(0.02, 0.31, y, y + 0.038);
      for (const s of SIDES) {
        m.sleeve(s, [[-0.24, 0.1, 0.11], [0.05, 0.118, 0.124], [0.5, 0.1, 0.104], [1, 0.092, 0.096], [1.5, 0.098, 0.1], [1.82, 0.1, 0.104]], (t) => (t < 0.02 ? white : t > 0.78 && t < 0.92 ? white : t > 0.92 && t < 1.12 ? orange : t > 1.12 && t < 1.26 ? white : k.jacket), { stops: [0.02, 0.78, 0.92, 1.12, 1.26], cap0: 0.05, cap1: 0.01, rows: 30, cols: 18 });
        // Hockey gloves: a big boxy cuff and padded rolls on the back of the hand.
        m.hand(s, orange, { fingers: shade(orange, 0.86), cuff: white, trim: orange, cuffLen: 1.0, cuffR: 0.074, fat: 1.22 });
        const d = ARM_DIR[s];
        const out = V(-d.y, d.x, 0).multiplyScalar(sgn(s));
        const g = 0.085 * b.hand;
        for (let i = 0; i < 3; i++) {
          const p = m.rest.at[`hand${s}`].clone().addScaledVector(d, g * (0.18 + i * 0.4)).addScaledVector(out, g * 0.56);
          m.rod(`hand${s}`, p.clone().add(V(0, 0, -0.55 * g)), p.clone().add(V(0, 0, 0.62 * g)), 0.2 * g, i % 2 ? white : orange, { ink: 0.55, seg: 8 });
        }
      }
      m.neck();
      m.skull();
      m.ears(0.13, -0.1);
      // A nose that has been broken before, and is taped.
      m.nose(0.14, 0.13, 0.2, -0.12, 0.88);
      m.box('head', m.headPoint(0, -0.05, 0.17), 0.34 * m.R, 0.11 * m.R, 0.07 * m.R, white, { ink: 0.45, r: 0.02 * m.R, rot: [-0.25, 0, 0.06] });
      // Red mullet under the helmet, and sideburns.
      const h = k.hairColor;
      m.shell(1.5, Math.PI * 2 - 1.5, 0.2, (a) => -0.55 - 0.1 * Math.sin(a * 11), (a, u) => 0.1 + 0.12 * (1 - u) * Math.max(0, -Math.cos(a)), h, { rows: 7, cols: 30 });
      for (const [x, z, tx, ty, tz] of [[0.55, -0.6, 0.72, -1.05, -0.86], [0.2, -0.85, 0.26, -1.18, -1.14], [-0.2, -0.85, -0.26, -1.14, -1.14], [-0.55, -0.6, -0.72, -1.05, -0.86], [0, -0.85, 0, -1.28, -1.02]]) m.lock([[x, -0.2, z], [x * 1.15, -0.68, z * 1.16], [tx, ty, tz]], 0.24, 0.03, h, { mid: 0.2, rows: 9 });
      for (const n of [1, -1]) {
        m.shell(n > 0 ? 1.12 : -1.45, n > 0 ? 1.45 : -1.12, 0.35, -0.42, 0.06, h, { rows: 5, cols: 4, ink: 0.6 });
        m.lock([[n * 0.25, 0.75, 0.72], [n * 0.5, 0.66, 0.88], [n * 0.66, 0.44, 0.84]], 0.1, 0.02, h, { rows: 7 });
      }
      // Helmet: shell, ridges, ear guards, strap.
      const hl = 0x2f3c86;
      m.shell(-Math.PI, Math.PI, Math.PI / 2, (a) => 0.66 - 0.5 * smooth(0.9, 1.5, Math.abs(a)) - 0.14 * smooth(2, 2.8, Math.abs(a)), (_, u) => 0.2 + 0.03 * smooth(0, 0.3, u), hl, { rows: 12, cols: 40 });
      for (const a of [-0.42, 0.42]) {
        m.shell(a - 0.11, a + 0.11, 1.5, 0.74, 0.29, white, { rows: 8, cols: 2, ink: 0.5 });
        m.shell(Math.PI + a - 0.11, Math.PI + a + 0.11, 1.5, 0.2, 0.28, white, { rows: 8, cols: 2, ink: 0.5 });
      }
      m.shell(-0.13, 0.13, 1.5, 0.78, 0.25, orange, { rows: 8, cols: 2, ink: 0.5 });
      for (const n of [1, -1]) {
        const e = m.headPoint(n * 1.5, 0.0, 0.14);
        m.ball('head', e, 0.3 * m.R, hl, { scale: [0.45, 1.1, 0.95] });
        m.ball('head', e.clone().add(V(n * 0.1 * m.R, 0, 0)), 0.12 * m.R, 0x1e2136, { scale: [0.45, 1, 1], ink: 0 });
        // Chin strap hangs loose on one side only.
        if (n > 0) m.lock([[0.98, -0.25, 0.1], [0.9, -0.72, 0.42], [0.4, -1.05, 0.74], [0, -1.1, 0.8]], 0.045, 0.045, white, { flat: 0.5, rows: 10 });
        else m.lock([[-0.98, -0.25, 0.1], [-1.0, -0.72, 0.25], [-0.92, -1.15, 0.3]], 0.045, 0.045, white, { flat: 0.5, rows: 8 });
      }
      // Two ski poles taped into one hockey stick, with a blade of tape on the end.
      for (const x of [-0.013, 0.013]) m.rod('poleR', V(x, -0.62, 0), V(x, 0.64, 0), 0.014, x < 0 ? 0xb9bfd0 : 0x8f96ab, { ink: 0.8 });
      for (const y of [0.56, 0.3, 0.02, -0.25, -0.5]) m.rod('poleR', V(0, y - 0.035, 0), V(0, y + 0.035, 0), 0.033, white, { ink: 0.7 });
      m.ball('poleR', V(0, 0.65, 0), 0.04, white, { ink: 0.8 });
      strand(m.sc, [V(0, -0.58, 0), V(0, -0.7, 0.02), V(0, -0.745, 0.12), V(0, -0.74, 0.3)], (u) => [0.018, 0.034 + 0.022 * Math.sin(u * 2.6)], [[B.poleR, 1]], (t) => (Math.floor(t * 9) % 2 ? 0x2b2e39 : white), { front: V(0, 1, 0.3), rows: 18, cols: 10, cap0: 0.01, cap1: 0.02 });
    },
  },

  // ------------------------------------------------------------------ Brayden
  // The shortest rider on the mountain and the only one who has not noticed. Lean, wired and grown.
  brayden: {
    mood: 'smug',
    build: { shoulder: 0.196, chest: 0.178, chestDepth: 0.13, waist: 0.136, waistDepth: 0.108, hip: 0.15, hipDepth: 0.122, arm: 0.9, forearm: 0.96, leg: 0.92, legLen: 1.06, armLen: 1.03, torsoLen: 1, neck: 1.0, hand: 1.04, foot: 1.1, stance: 0.27 },
    head: { w: 0.8, h: 1.12, d: 0.94, jaw: 0.02, square: 0.45, chin: 0.09, cheek: 0, angle: 1, real: 1.2, nose: 1.1, tuck: 0.93 },
    face: {
      comic: 'rgba(170,88,60,0.34)', eyeX: 0.37, eyeY: 0.05, eyeW: 0.175, eyeH: 0.112, iris: '#3b86b8', brow: '#6e4f24', browW: 0.085, browLen: 0.25, browY: 0.24,
      mouthY: -0.53, mouthW: 0.27, squareJaw: 'rgba(104,52,34,0.75)', tan: 'rgba(255,228,200,0.45)',
    },
    dress(m) {
      const { look: k, b } = m;
      const close = coarse(100, 0) === 100;
      const red = k.jacket;
      const gold = k.accent;
      const tee = 0xe9e6df;
      m.pelvis(k.pants, 0.006);
      for (const s of SIDES) {
        const t = m.trouser(s, [[-0.12, 0.088, 0.096], [0.3, 0.094, 0.1], [1, 0.076, 0.082, 0.004], [1.5, 0.08, 0.088], [1.84, 0.09, 0.1], [1.97, 0.08, 0.09]], k.pants, { cap1: 0.01, snug: 0.15 });
        const a = (sgn(s) * Math.PI) / 2;
        t.patch(m.sc, 0.1, 1.84, a - 0.16, a + 0.16, red, { rows: 14, cols: 2, ink: 0.3, lift: 0.008 });
        m.boot(s, k.boots, { sole: red, strap: DARK, cuff: DARK, h: 0.08 });
      }

      // A long shirt under a puffer vest that he leaves open at the neck.
      const shirt = m.torso(m.bodyRows(0.01, -0.09, 0.022));
      shirt.emit(m.sc, tee, { rows: 14, cols: 20, cap0: 0.01 });
      const body = m.torso(puff([[-0.02, b.hip + 0.03, b.hipDepth + 0.03], [0.14, b.waist + 0.034, b.waistDepth + 0.034], [0.31, b.chest + 0.034, b.chestDepth + 0.034], [0.42, b.chest + 0.028, b.chestDepth + 0.022]], -0.02, 0.42, 4, 0.014).concat([[0.49, b.shoulder * 0.84 + 0.022, b.chestDepth * 0.72 + 0.026, -0.008], [0.54, 0.1, 0.092, -0.008]]));
      body.emit(m.sc, (t) => (t > 0.42 ? DARK : red), { rows: 36, cols: 26, cap0: 0.012, cap1: 0.01, stops: [0.42] });
      rumple(m, body, 0.8);
      body.patch(m.sc, 0.3, 0.535, (u) => -0.03 - u * 0.42, (u) => 0.03 + u * 0.42, tee, { lift: 0.006, rows: 8, cols: 4, ink: 0.6 });
      zip(body, m, -0.015, 0.3, gold, 0.035);
      for (const n of [1, -1]) body.patch(m.sc, 0.06, 0.1, n > 0 ? 0.42 : -0.95, n > 0 ? 0.95 : -0.42, DARK, { lift: 0.012, rows: 2, cols: 4, ink: 0.5 });

      // The crown he awarded himself, across the whole back.
      const c = Math.PI;
      body.patch(m.sc, 0.14, 0.19, c - 0.6, c + 0.6, gold, { lift: 0.018, rows: 2, cols: 8, ink: 0.6 });
      for (const [x, h] of [[-0.42, 0.13], [0, 0.17], [0.42, 0.13]]) {
        body.patch(m.sc, 0.195, 0.195 + h, (u) => c + x * (1 + u * 0.25) - 0.2 * (1 - u) - 0.01, (u) => c + x * (1 + u * 0.25) + 0.2 * (1 - u) + 0.01, gold, { lift: 0.018, rows: 5, cols: 2, ink: 0.6 });
        if (close) m.ball('chest', body.point(0.2 + h, c + x * 1.25, 0.02), 0.014, WHITE, { ink: 0.5, seg: 8 });
      }
      collar(m, red, 0.1, 0.06, 1.3, 0.505);

      // Gold chain, thicker than it needs to be.
      const y = m.torsoY(0.5);
      strand(m.sc, [V(0.078, y + 0.02, 0.06), body.point(0.43, 0.3, 0.014), body.point(0.385, 0, 0.018), body.point(0.43, -0.3, 0.014), V(-0.078, y + 0.02, 0.06)], () => [0.0085, 0.0085], [[B.chest, 1]], gold, { cols: 6, rows: 20, ink: 0.5 });

      for (const s of SIDES) {
        // Sleeves shoved up to show off the ink.
        const flesh = m.sleeve(s, [[1.0, 0.05, 0.052], [1.22, 0.056, 0.058], [1.6, 0.046, 0.048], [1.97, 0.036, 0.039]], k.skin, { skin: true, rows: 14, cols: 14, cap1: 0.01 });
        for (const [t0, t1] of s === 'L' ? [[1.4, 1.47], [1.51, 1.535]] : [[1.62, 1.66]]) flesh.patch(m.sc, t0, t1, -Math.PI, Math.PI, 0x39465a, { lift: 0.0025, rows: 1, cols: 12, ink: 0 });
        if (s === 'R') for (const q of [0, 1.05, 2.1, 3.14, 4.19, 5.24]) flesh.patch(m.sc, 1.44, 1.6, (u) => q - 0.3 * (1 - u), (u) => q + 0.3 * (1 - u), 0x39465a, { lift: 0.0025, rows: 3, cols: 1, ink: 0 });
        for (const [t0, a0, t1, a1] of [[1.12, 0.9, 1.5, 0.6], [1.14, -1.0, 1.46, -0.7]]) flesh.stroke(m.sc, [[t0, a0], [(t0 + t1) / 2, (a0 + a1) / 2 + 0.1], [t1, a1]], 0.0028, shade(k.skin, 0.3));
        m.sleeve(s, [[-0.18, 0.056, 0.064], [0.05, 0.068, 0.074], [0.5, 0.06, 0.064], [0.95, 0.06, 0.064], [1.1, 0.07, 0.073], [1.2, 0.064, 0.067]], tee, { rows: 20, cols: 16, cap0: 0.035, cap1: 0.01 });
        m.hand(s, DARK, { fingers: k.skin, cuff: red, cuffLen: 0.35, cuffR: 0.046 });
      }

      m.neck();
      m.skull();
      m.ears(0.17, -0.05);
      if (close) m.ball('head', m.headPoint(1.52, -0.22, 0.1), 0.035 * m.R * 2, gold, { ink: 0.5, seg: 8 });

      // Bleached on top and slicked back hard, dark and short at the sides.
      const h = k.hairColor;
      const h2 = shade(h, 0.82);
      const dark = 0x6b4d26;
      hairCap(m, dark, 0.72, 0.1, -0.5, 0.035);
      for (const n of [1, -1]) m.shell(n > 0 ? 1.08 : -1.42, n > 0 ? 1.42 : -1.08, 0.4, -0.2, 0.03, dark, { rows: 5, cols: 4, ink: 0.5 });
      const comb: [number, number][] = [[-0.5, 0.2], [-0.26, 0.25], [0, 0.27], [0.26, 0.25], [0.5, 0.2]];
      comb.forEach(([x, r], i) => {
        const low = Math.abs(x) * 0.28;
        m.lock([[x * 0.9, 0.84 - low, 0.6], [x * 1.0, 1.08 - low, 0.42], [x * 1.08, 1.14 - low, -0.05], [x * 1.0, 0.92 - low, -0.6], [x * 0.7 + 0.03, 0.5, -0.98 - (i % 2) * 0.08]], r * 0.8, 0.04, i % 2 ? h2 : h, { mid: r * 1.15, flat: 0.6, rows: 16, cols: 10 });
      });
      // One strand that broke loose.
      m.lock([[0.2, 0.92, 0.66], [0.33, 0.88, 0.92], [0.4, 0.58, 0.98]], 0.07, 0.012, h, { rows: 9, bare: true });
    },
  },
};

// Hair that covers the crown and the back. Front sets the hairline, back how low it goes.
function hairCap(m: Model, color: number, front: number, side: number, back: number, thick: number): void {
  m.shell(
    -Math.PI,
    Math.PI,
    Math.PI / 2,
    (a) => {
      const x = Math.abs(a);
      return x < 0.7 ? front : x < 1.35 ? mix(front, side, smooth(0.7, 1.35, x)) : x < 1.7 ? side : mix(side, back, smooth(1.7, 2.5, x));
    },
    thick,
    color,
    { rows: 12, cols: 36 },
  );
}

// Goggles pushed up on the forehead, hugging whatever is under them.
function goggles(m: Model, lens: number, el: number, over: number): void {
  m.shell(-Math.PI, Math.PI, (a) => el + 0.1 - 0.35 * smooth(0.9, 2.6, Math.abs(a)), (a) => el - 0.07 - 0.35 * smooth(0.9, 2.6, Math.abs(a)), over + 0.09, DARK, { rows: 2, cols: 36, ink: 0.6 });
  const sag = (a: number) => 0.1 * Math.exp(-((a / 0.16) ** 2));
  m.shell(-0.86, 0.86, (a) => el + 0.27 - a * a * 0.12, (a) => el - 0.2 + sag(a) + a * a * 0.06, over + 0.2, 0xf4f4f8, { rows: 5, cols: 24 });
  m.shell(-0.75, 0.75, (a) => el + 0.2 - a * a * 0.12, (a) => el - 0.13 + sag(a) + a * a * 0.06, over + 0.25, (_, a) => ((a > 0.3 && a < 0.46) || (a > 0.52 && a < 0.58) ? shade(lens, 1.6) : lens), { rows: 8, cols: 26, ink: 0.3, unlit: 0.55 });
}

// What each rider stands on.
export function gear(id: OutfitId, m: Model): void {
  const k = m.look;
  const white = 0xffffff;
  switch (id) {
    case 'moss':
      // A faded sunset, two watching eyes and a strip of tape over the crack.
      m.board({ top: 0x27505a, base: 0xe0a63c, len: 0.88, fine: true, paint: (t, x) => {
        if (Math.abs(t + 0.44 + x * 0.05) < 0.045) return 0xb9bdc4;
        const d = Math.hypot((t - 0.6) * 6.2, x);
        if (d < 0.2) return 0x17151c;
        if (d < 0.42) return 0xe0a63c;
        if (Math.hypot((t - 0.6) * 4.4, x * 1.35) < 0.85) return 0xf2e6c8;
        const w = t + 0.05 * Math.sin(x * 4);
        return w < -0.6 ? 0xb5482f : w < -0.52 ? 0xe0a63c : w > 0.1 && w < 0.17 ? 0xe0a63c : w > 0.2 && w < 0.3 ? 0xb5482f : null;
      } });
      break;
    case 'brayden':
      // His own name for it is the Throne: a crown on the nose, teeth on the tail.
      m.board({ top: 0xc8202f, base: 0xf2c230, len: 0.82, fine: true, paint: (t, x) => {
        if (t > 0.42 && t < 0.78) {
          const u = (t - 0.5) / 0.22;
          const peak = 1 - Math.abs((((x + 0.75) / 0.5) % 1 + 1) % 1 - 0.5) * 2;
          if (Math.abs(x) < 0.75 && u > -0.3 && u < 0.3 + peak * 0.75) return 0xf2c230;
        }
        if (t < -0.5) return Math.abs((((x * 2.5) % 1) + 1) % 1 - 0.5) * 0.16 > -0.5 - t ? 0xc8202f : 0x24262e;
        return Math.abs(x) < 0.07 && Math.abs(t) < 0.4 ? 0x24262e : null;
      } });
      break;
    case 'vadim':
      m.board({ top: 0x8c1826, base: 0xffc93c, len: 0.86, wide: 0.15, paint: (t, x) => (Math.abs(x) > 0.86 && Math.abs(t) < 0.8 ? 0xffc93c : Math.abs(t) > 0.66 && Math.abs(t) < 0.7 ? 0xffc93c : null) });
      break;
    case 'mabel':
      m.board({ top: k.gear, base: 0xfff1c9, len: 0.85, paint: (t, x) => {
        // Crochet flowers.
        for (const [z, y] of [[0.62, 0], [0, 0.35], [-0.62, 0], [0.05, -0.5]]) {
          const d = Math.hypot((t - z) * 5.5, (x - y) * 0.95);
          if (d < 0.17) return 0xffc93c;
          if (d < 0.55) return 0xfff1c9;
        }
        return null;
      } });
      break;
    case 'tori':
      m.board({ top: 0x343747, base: k.accent, len: 0.86, wide: 0.146, paint: (t, x) => (Math.abs(((t * 6 + x * 0.55) % 2) + (t < 0 ? 2 : 0)) % 2 < 0.55 && Math.abs(t) > 0.42 ? k.accent : null) });
      break;
    case 'serenity':
      m.skis({ top: k.gear, base: 0xbfa6f2, len: 0.94, paint: (t) => (t > 0.5 && t < 0.56 ? white : t > 0.6 && t < 0.63 ? white : t < -0.6 ? 0xbfa6f2 : null) });
      m.poles(0xe9e4f5, k.boots, { basket: k.accent });
      break;
    case 'bex':
      m.skis({ top: k.gear, base: k.accent, len: 0.86, paint: (t) => (Math.floor((t + 1) * 11) % 4 === 0 ? k.accent : null) });
      m.poles(0x454a5c, k.accent, { camera: true, basket: k.gear });
      break;
    case 'duke':
      m.skis({ top: k.gear, base: 0x2a2b38, len: 0.95, paint: (t, x) => {
        // His own face on the tips: hair, skin, two eyes and a grin.
        if (t > 0.52 && t < 0.78) {
          if (t > 0.72) return 0x2b2735;
          if (t > 0.655 && t < 0.68 && Math.abs(Math.abs(x) - 0.45) < 0.25) return 0x15151d;
          if (t > 0.575 && t < 0.6 && Math.abs(x) < 0.55) return white;
          return k.skin;
        }
        return t > 0.48 || (t < -0.5 && t > -0.56) ? 0x2a2b38 : null;
      } });
      m.poles(white, 0x2a2b38, { basket: k.gear });
      break;
    case 'joe':
      m.skis({ top: k.gear, base: white, len: 0.94, paint: (t) => (t > 0.45 && t < 0.52 ? white : t > 0.55 && t < 0.62 ? k.boots : t > 0.65 && t < 0.7 ? white : t < -0.55 && t > -0.62 ? k.boots : null) });
      break;
  }
}
