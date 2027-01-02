// Faces are painted onto the head each time they change: eyes, brows, mouth and fight damage.
// Painting them keeps the ink lines crisp up close and lets an expression be any mix of others.
// Units: the middle of the face is 0, 0 and the head radius is 1. Up is positive.

import * as THREE from 'three';

export const FACE_SPAN = 1.3;
export const MAX_DAMAGE = 4;
const INK = '#15151d';

export interface FaceSpec {
  eyeX?: number;
  eyeY?: number;
  eyeW?: number;
  eyeH?: number;
  iris?: string; // no iris means a plain black pupil
  lashes?: number; // 0 none, 1 flicks, 2 heavy
  shadow?: string; // eye makeup
  brow: string;
  browW?: number; // thickness
  browLen?: number;
  browY?: number;
  mouthY?: number;
  mouthW?: number;
  lips?: string;
  freckles?: string;
  stubble?: string;
  wrinkles?: string;
  bags?: string;
  cheeks?: string;
  mole?: readonly [number, number];
  gap?: boolean; // one tooth already gone
  teeth?: string;
  squareJaw?: string; // chin line
  tan?: string; // goggle tan
  comic?: string; // pen and ink face with smaller eyes. The color is the painted skin shadow.
  tired?: string; // red eyes
}

// Every number eases from one expression to the next.
export interface Mood {
  browY: number;
  browTilt: number; // above zero is angry
  browArch: number;
  browSkew: number; // one brow up, one down
  lid: number; // 0 wide open, 1 shut
  wink: number; // shuts the eye on the rider's right
  lidTilt: number;
  low: number; // lower lid pushed up
  eye: number; // size
  pupil: number;
  open: number;
  wide: number;
  smile: number;
  smirk: number;
  teeth: number; // clenched teeth showing
  tongue: number;
  blush: number;
  sweat: number;
}

const calm: Mood = {
  browY: 0, browTilt: 0, browArch: 0.3, browSkew: 0, lid: 0.12, wink: 0, lidTilt: 0, low: 0, eye: 1, pupil: 1,
  open: 0, wide: 1, smile: 0.12, smirk: 0, teeth: 0, tongue: 0, blush: 0, sweat: 0,
};
const mood = (m: Partial<Mood>): Mood => ({ ...calm, ...m });

export const EXPRESSIONS = {
  neutral: calm,
  smug: mood({ browSkew: 0.75, browTilt: 0.15, lid: 0.34, low: 0.18, smile: 0.35, smirk: 1, wide: 1.05 }),
  angry: mood({ browTilt: 1, browY: -0.5, lid: 0.22, lidTilt: 0.8, low: 0.15, pupil: 0.75, smile: -0.55, teeth: 1, open: 0.34, wide: 1.15 }),
  shocked: mood({ browY: 1, browTilt: -0.35, browArch: 1, lid: 0, eye: 1.22, pupil: 0.5, open: 0.95, wide: 0.66, smile: -0.1, sweat: 1 }),
  hurt: mood({ browTilt: -0.9, browY: 0.1, lid: 0.72, low: 0.45, smile: -0.7, teeth: 1, open: 0.3, wide: 1.1, sweat: 1 }),
  grin: mood({ browY: 0.55, browArch: 0.9, low: 0.34, lid: 0.08, open: 0.62, wide: 1.3, smile: 1, tongue: 0.6, blush: 0.5 }),
  focus: mood({ browTilt: 0.6, browY: -0.25, lid: 0.28, lidTilt: 0.35, low: 0.16, smile: -0.05, smirk: 0.25, wide: 0.9 }),
  scream: mood({ browTilt: 1, browY: -0.4, lid: 0.08, lidTilt: 0.7, eye: 1.1, pupil: 0.55, open: 1.2, wide: 1.2, smile: -0.35, tongue: 1 }),
  dizzy: mood({ browY: 0.5, browTilt: -0.6, lid: 0.35, low: 0.1, eye: 1.05, pupil: 0.6, open: 0.35, wide: 0.9, smile: -0.35, tongue: 1, sweat: 1 }),
  eager: mood({ browTilt: 0.75, browY: 0.05, browArch: 0.5, lid: 0.12, lidTilt: 0.5, low: 0.22, open: 0.52, wide: 1.25, smile: 0.85 }),
  stoned: mood({ browY: 0.55, browTilt: -0.45, browArch: 0.7, lid: 0.58, low: 0.14, smile: 0.5, smirk: 0.45, wide: 1.05 }),
  paranoid: mood({ browY: 0.95, browTilt: -0.55, browArch: 0.9, browSkew: 0.25, lid: 0, eye: 1.22, pupil: 0.45, teeth: 1, open: 0.22, wide: 0.95, smile: -0.45, sweat: 1 }),
  sleep: mood({ browY: 0.3, lid: 1, low: 0, open: 0.16, wide: 0.5, smile: 0.1 }),
  peek: mood({ browSkew: 0.9, browY: 0.15, lid: 0.16, wink: 1, smile: 0.25, smirk: 0.5, wide: 0.95 }),
  sweet: mood({ browY: 0.45, browTilt: -0.35, browArch: 0.8, lid: 0.15, low: 0.4, smile: 0.9, wide: 1, blush: 1 }),
} satisfies Record<string, Mood>;
export type Expression = keyof typeof EXPRESSIONS;

export class Face {
  readonly texture: THREE.Texture;
  private ctx: CanvasRenderingContext2D | null = null;
  private now: Mood = { ...calm };
  private want: Mood = calm;
  private drawn = '';
  private blinkIn = 2;
  private blink = 0;
  private hold = 0; // time until the next repaint is allowed
  private look = new THREE.Vector2();
  private lookWant = new THREE.Vector2();
  private dice: () => number = Math.random;
  damage = 0;
  talk = 0; // 0 shut, 1 wide open, set by the voice while a line plays

  constructor(private spec: FaceSpec, size = 1024) {
    if (typeof document === 'undefined') {
      this.texture = new THREE.Texture();
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    this.ctx = canvas.getContext('2d')!;
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.premultiplyAlpha = true;
    t.anisotropy = 4;
    this.texture = t;
    this.paint();
  }

  set(e: Expression, instant = false): void {
    this.want = EXPRESSIONS[e];
    if (instant) {
      this.now = { ...this.want };
      this.paint();
    }
  }
  /** The same blinks every time. */
  steady(seed: number): void {
    let n = seed;
    this.dice = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 5; i++) this.dice();
    this.blinkIn = 1.5 + this.dice() * 4;
  }
  lookAt(x: number, y: number): void {
    this.lookWant.set(x, y);
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-16 * dt);
    for (const key in this.now) {
      const c = key as keyof Mood;
      this.now[c] += (this.want[c] - this.now[c]) * k;
    }
    this.look.lerp(this.lookWant, 1 - Math.exp(-20 * dt));
    this.blinkIn -= dt;
    if (this.blinkIn < 0) this.blinkIn = 1.5 + this.dice() * 4;
    this.blink = this.blinkIn < 0.12 ? 1 : 0;
    this.hold -= dt;
    if (this.hold <= 0) this.paint();
  }

  dispose(): void {
    this.texture.dispose();
  }

  paint(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const m = this.now;
    const key = [...Object.values(m), this.look.x, this.look.y, this.blink, this.talk, this.damage].map((n) => Math.round(n * 30)).join();
    if (key === this.drawn) return;
    this.drawn = key;
    this.hold = 1 / 40;
    const size = ctx.canvas.width;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const s = size / (2 * FACE_SPAN);
    ctx.setTransform(s, 0, 0, -s, size / 2, size / 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    this.skin(ctx, m);
    this.eye(ctx, m, 1);
    this.eye(ctx, m, -1);
    this.mouth(ctx, m);
    this.wounds(ctx);
    this.brows(ctx, m);
    this.texture.needsUpdate = true;
  }

  private blob(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, turn = 0): void {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  private line(ctx: CanvasRenderingContext2D, pts: number[], color: string, width: number): void {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    if (pts.length === 6) ctx.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
    else for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  private skin(ctx: CanvasRenderingContext2D, m: Mood): void {
    const f = this.spec;
    const ex = f.eyeX ?? 0.34;
    const ey = f.eyeY ?? 0.05;
    const my = f.mouthY ?? -0.52;
    if (f.tan) {
      ctx.beginPath();
      // The pale shape goggles leave behind: a dip over the nose, and a strap running to the ears.
      ctx.moveTo(0, ey - 0.06);
      for (const k of [1, -1]) {
        ctx.moveTo(0, ey - 0.06);
        ctx.bezierCurveTo(k * 0.12, ey - 0.1, k * 0.12, ey - 0.27, k * 0.34, ey - 0.27);
        ctx.bezierCurveTo(k * 0.6, ey - 0.27, k * 0.72, ey - 0.16, k * 0.76, ey - 0.04);
        ctx.lineTo(k * 1.25, ey - 0.02);
        ctx.lineTo(k * 1.25, ey + 0.13);
        ctx.lineTo(k * 0.77, ey + 0.13);
        ctx.bezierCurveTo(k * 0.7, ey + 0.34, k * 0.4, ey + 0.35, 0, ey + 0.34);
        ctx.closePath();
      }
      ctx.fillStyle = f.tan;
      ctx.fill();
    }
    if (f.stubble) {
      ctx.beginPath();
      ctx.moveTo(-0.95, -0.25);
      ctx.quadraticCurveTo(-0.5, -0.38, -0.3, -0.33);
      ctx.quadraticCurveTo(0, -0.24, 0.3, -0.33);
      ctx.quadraticCurveTo(0.5, -0.38, 0.95, -0.25);
      ctx.lineTo(0.9, -1.25);
      ctx.lineTo(-0.9, -1.25);
      ctx.fillStyle = f.stubble;
      ctx.fill();
    }
    if (f.comic) this.pen(ctx, f.comic, ex, ey, my);
    for (const k of [1, -1]) {
      const pink = f.cheeks ?? 'rgba(240,80,90,0.35)';
      if (f.cheeks || m.blush > 0.05) {
        ctx.globalAlpha = f.cheeks ? 1 : m.blush;
        this.blob(ctx, k * 0.62, -0.25, 0.2, 0.13, pink);
        ctx.globalAlpha = 1;
      }
      if (f.freckles) {
        for (const [x, y] of [[0.42, -0.2], [0.52, -0.28], [0.6, -0.18], [0.34, -0.27], [0.7, -0.26], [0.2, -0.19]]) this.blob(ctx, k * x, y, 0.022, 0.022, f.freckles);
      }
      if (f.wrinkles) {
        const w = f.wrinkles;
        this.line(ctx, [k * 0.3, -0.27, k * 0.46, -0.38, k * 0.47, -0.62], w, 0.025);
        for (const d of [0.09, 0, -0.09]) this.line(ctx, [k * (ex + 0.31), ey + d * 0.8, k * (ex + 0.38), ey + d * 1.3, k * (ex + 0.45), ey + d * 2], w, 0.02);
        this.line(ctx, [k * 0.14, ey - 0.32, k * ex, ey - 0.4, k * 0.54, ey - 0.3], w, 0.02);
      }
      if (f.bags) this.line(ctx, [k * (ex - 0.15), ey - 0.32, k * ex, ey - 0.39, k * (ex + 0.18), ey - 0.3], f.bags, 0.03);
    }
    if (f.squareJaw) {
      this.line(ctx, [0, my - 0.36, 0, my - 0.46], f.squareJaw, 0.03);
      for (const k of [1, -1]) this.line(ctx, [k * 0.42, -0.34, k * 0.5, -0.44, k * 0.5, -0.56], f.squareJaw, 0.022);
    }
    if (f.mole) this.blob(ctx, f.mole[0], f.mole[1], 0.03, 0.03, '#4a2a20');
    if (m.sweat > 0.3) {
      for (const [x, y] of [[0.78, 0.42], [-0.84, 0.3]]) {
        ctx.beginPath();
        ctx.moveTo(x, y + 0.13 * m.sweat);
        ctx.quadraticCurveTo(x + 0.1, y - 0.06, x, y - 0.07);
        ctx.quadraticCurveTo(x - 0.1, y - 0.06, x, y + 0.13 * m.sweat);
        ctx.fillStyle = '#bfeaff';
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 0.018;
        ctx.stroke();
      }
    }
  }

  // Painted shadows and pen hatching that follow a sculpted face.
  private pen(ctx: CanvasRenderingContext2D, shadow: string, ex: number, ey: number, my: number): void {
    for (const k of [1, -1]) {
      this.blob(ctx, k * ex, ey + 0.05, 0.25, 0.15, shadow);
      // Hollow of the cheek, one solid shape and a few strokes that thin out.
      ctx.beginPath();
      ctx.moveTo(k * 1.05, -0.22);
      ctx.quadraticCurveTo(k * 0.72, -0.4, k * 0.56, -0.62);
      ctx.quadraticCurveTo(k * 0.84, -0.66, k * 1.1, -0.56);
      ctx.fillStyle = shadow;
      if (!this.spec.lashes) ctx.fill();
      // Under the eye, beside the nose, the nostril and the smile line.
      if (!this.spec.lashes || this.spec.wrinkles) this.line(ctx, [k * (ex - 0.13), ey - 0.15, k * ex, ey - 0.215, k * (ex + 0.16), ey - 0.14], INK, 0.013);
      if (!this.spec.lashes) for (let i = 0; i < 2; i++) this.line(ctx, [k * (ex + 0.02 + i * 0.05), ey - 0.215 + i * 0.012, k * (ex + 0.045 + i * 0.05), ey - 0.26 + i * 0.012], INK, 0.009);
      this.line(ctx, [k * 0.04, -0.285, k * 0.085, -0.25, k * 0.12, -0.285], INK, 0.018);
      this.line(ctx, [k * 0.15, -0.17, k * 0.215, -0.23, k * 0.16, -0.3], INK, 0.018);
    }
    // One side of the nose bridge, as if the light came from the other.
    this.line(ctx, [-0.1, ey + 0.09, -0.06, -0.02, -0.085, -0.13], INK, 0.016);
    for (let i = 0; i < 3; i++) this.line(ctx, [-0.09, -0.02 - i * 0.04, -0.14, -0.05 - i * 0.04], INK, 0.009);
    // Below the lip.
    this.line(ctx, [-0.09, my - 0.15, 0, my - 0.175, 0.1, my - 0.145], INK, 0.014);
  }

  private eye(ctx: CanvasRenderingContext2D, m: Mood, k: number): void {
    const f = this.spec;
    const x0 = k * (f.eyeX ?? 0.34);
    const y0 = f.eyeY ?? 0.05;
    const w = (f.eyeW ?? 0.235) * (0.5 + 0.5 * m.eye);
    const h = (f.eyeH ?? 0.285) * m.eye;
    const z = f.comic ? 0.5 : 1; // a comic eye is smaller, so every detail in it shrinks too
    const bruised = this.damage >= 1 && k === 1;
    if (bruised) {
      this.blob(ctx, x0 + 0.01, y0 - 0.05, w * 1.5, h * 1.35, 'rgba(96,48,140,0.62)');
      this.blob(ctx, x0 + 0.02, y0 - 0.12, w * 1.25, h * 1.05, 'rgba(66,26,104,0.6)');
    } else if (this.damage >= 4) {
      this.blob(ctx, x0, y0 - 0.16, w * 1.2, h * 0.9, 'rgba(120,60,140,0.4)');
    }
    const lid = Math.min(1, Math.max(m.lid + (bruised ? 0.34 : 0), k < 0 ? m.wink : 0, this.blink));
    const low = Math.min(0.9, m.low + (bruised ? 0.12 : 0)) * (1 - this.blink * 0.5);
    // The open part of the eye: an oval cut by the two lids. Skin shows where the lids are.
    const topAt = (u: number) => h * (1 - 2 * lid) + z * (m.lidTilt * 0.14 * u * k + (1 - u * u) * 0.15 * Math.min(1, lid * 3) - 0.04);
    const lowAt = (u: number) => -h * (1 - 1.1 * low) + (u * u - 0.35) * Math.min(1, low * 4) * 0.07 * z - (low > 0.02 ? 0 : 1);
    const upper: [number, number][] = [];
    const lower: [number, number][] = [];
    for (let i = 0; i <= 28; i++) {
      const u = -Math.cos((i / 28) * Math.PI);
      const arc = h * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.1)), 1 / 2.1);
      const top = Math.min(arc, topAt(u));
      const bot = Math.max(-arc, lowAt(u));
      upper.push([x0 + u * w, y0 + Math.max(top, bot)]);
      lower.push([x0 + u * w, y0 + Math.min(bot, top)]);
    }
    if (f.shadow) {
      ctx.beginPath();
      ctx.ellipse(x0, y0 + h * 0.25, w * 1.16, h * 1.02, 0, 0, Math.PI);
      ctx.fillStyle = f.shadow;
      ctx.fill();
    }
    const shape = new Path2D();
    upper.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
    for (let i = lower.length - 1; i >= 0; i--) shape.lineTo(...lower[i]);
    shape.closePath();
    ctx.save();
    ctx.clip(shape);
    ctx.fillStyle = f.tired ?? (bruised ? '#ffe3de' : '#ffffff');
    ctx.fillRect(x0 - 1, y0 - 1, 2, 2);
    if (f.tired) for (const [a, b, c] of [[-0.95, 0.15, -0.5], [-0.9, -0.3, -0.55], [0.95, 0.1, 0.52], [0.9, -0.35, 0.5]]) this.line(ctx, [x0 + a * w, y0 + b * h, x0 + (a + c) * 0.5 * w, y0 + b * h * 0.4, x0 + c * w, y0 + b * h * 0.9], '#d2605a', 0.009);
    const px = x0 - k * 0.025 + this.look.x * w * 0.5;
    const py = y0 - 0.01 + this.look.y * h * 0.45;
    const pr = (f.comic ? 0.085 : 0.118) * (0.45 + 0.55 * m.pupil);
    if (f.iris) {
      const r = f.comic ? 0.56 : 1;
      this.blob(ctx, px, py, 0.15 * r, 0.17 * r, INK);
      this.blob(ctx, px, py, 0.125 * r, 0.145 * r, f.iris);
      this.blob(ctx, px, py, pr * 0.68, pr * 0.78, INK);
    } else {
      this.blob(ctx, px, py, pr, pr * 1.15, INK);
    }
    this.blob(ctx, px + 0.045 * z, py + 0.06 * z, 0.034 * z, 0.04 * z, '#ffffff');
    // The lid casts a thin shadow on the eye.
    ctx.beginPath();
    upper.forEach(([x, y], i) => (i ? ctx.lineTo(x, y - 0.012) : ctx.moveTo(x, y - 0.012)));
    ctx.strokeStyle = 'rgba(60,70,120,0.35)';
    ctx.lineWidth = 0.075 * z;
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = f.comic ? 0.011 : 0.026;
    ctx.stroke(shape);
    ctx.beginPath();
    upper.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineWidth = f.comic ? 0.036 : f.lashes ? 0.062 : 0.048;
    ctx.stroke();
    if (f.comic) this.line(ctx, [x0 - w * 0.85, y0 + h * 0.75, x0, y0 + h * 1.65, x0 + w * 0.9, y0 + h * 0.7], INK, 0.014);
    if (f.lashes) {
      const n = f.lashes === 2 ? [0, 3, 6] : [0, 3];
      for (const i of n) {
        const [x, y] = k > 0 ? upper[28 - i] : upper[i];
        const out = (0.11 - i * 0.006) * (f.comic ? 0.62 : 1);
        this.line(ctx, [x, y, x + k * out * 0.6, y + out * 0.35, x + k * out, y + out * (0.75 + i * 0.09)], INK, f.comic ? 0.018 : 0.036);
      }
    }
  }

  private brows(ctx: CanvasRenderingContext2D, m: Mood): void {
    const f = this.spec;
    const ex = f.eyeX ?? 0.34;
    for (const k of [1, -1]) {
      const y = (f.browY ?? 0.45) + m.browY * 0.11 + k * m.browSkew * 0.1 + (m.eye - 1) * 0.25;
      const half = (f.browLen ?? 0.25);
      const tilt = m.browTilt * 0.14 - k * m.browSkew * 0.02;
      const inner = [k * (ex - half * 0.95), y - tilt];
      const outer = [k * (ex + half * 0.95), y + tilt * 0.8 - 0.03];
      const mid = [k * (ex + half * 0.15), y + 0.05 + m.browArch * 0.08];
      const t = f.browW ?? 0.07;
      // A tapered shape, thick near the nose.
      const path = (grow: number) => {
        ctx.beginPath();
        ctx.moveTo(inner[0], inner[1] + t * 0.6 + grow);
        ctx.quadraticCurveTo(mid[0], mid[1] + t * 0.75 + grow, outer[0] + k * grow, outer[1]);
        ctx.quadraticCurveTo(mid[0], mid[1] - t * 0.6 - grow, inner[0], inner[1] - t * 0.6 - grow);
        ctx.quadraticCurveTo(inner[0] - k * (t * 0.5 + grow), inner[1], inner[0], inner[1] + t * 0.6 + grow);
        ctx.closePath();
      };
      path(f.comic ? 0.01 : 0.022);
      ctx.fillStyle = INK;
      ctx.fill();
      path(0);
      ctx.fillStyle = f.brow;
      ctx.fill();
      if (f.comic) for (let i = 0; i < 7; i++) {
        const u = i / 6;
        const x = inner[0] + (outer[0] - inner[0]) * u;
        const yb = inner[1] + (outer[1] - inner[1]) * u + (mid[1] - (inner[1] + outer[1]) / 2) * 2 * u * (1 - u);
        this.line(ctx, [x, yb - t * 0.35, x + k * 0.035, yb + t * 0.5], INK, 0.009);
      }
    }
  }

  private mouth(ctx: CanvasRenderingContext2D, m: Mood): void {
    const f = this.spec;
    const cy = f.mouthY ?? -0.52;
    const w = (f.mouthW ?? 0.3) * m.wide * (1 - this.talk * 0.12);
    const open = Math.max(0, m.open * 0.34 + this.talk * 0.26);
    const lift = m.smile * 0.12;
    const L = [-w, cy + lift - m.smirk * 0.05];
    const R = [w * (1 + m.smirk * 0.1), cy + lift + m.smirk * 0.1];
    const topY = cy - lift * 0.9 + open * 0.55;
    const botY = cy - lift * 1.1 - open * 1.5;
    const flat = open < 0.03;
    if (flat) {
      if (f.lips) {
        ctx.beginPath();
        ctx.moveTo(L[0] * 0.75, L[1]);
        ctx.quadraticCurveTo(0, topY + 0.12, R[0] * 0.75, R[1]);
        ctx.quadraticCurveTo(0, botY - 0.16, L[0] * 0.75, L[1]);
        ctx.fillStyle = f.lips;
        ctx.fill();
      }
      this.line(ctx, [L[0], L[1], 0, cy - lift * 1.6, R[0], R[1]], INK, f.comic ? 0.026 : 0.05);
      // Small creases at the corners.
      this.line(ctx, [L[0] - 0.02, L[1] + 0.035, L[0] + 0.012, L[1] - 0.03], INK, 0.036);
      this.line(ctx, [R[0] + 0.02, R[1] + 0.045, R[0] - 0.012, R[1] - 0.04], INK, 0.036);
      return;
    }
    const shape = new Path2D();
    const bulge = 0.86;
    shape.moveTo(L[0], L[1]);
    shape.bezierCurveTo(L[0] * 0.5, topY + (topY - L[1]) * 0.3, R[0] * 0.5, topY + (topY - R[1]) * 0.3, R[0], R[1]);
    shape.bezierCurveTo(R[0] * bulge, botY, L[0] * bulge, botY, L[0], L[1]);
    shape.closePath();
    if (f.lips) {
      ctx.strokeStyle = f.lips;
      ctx.lineWidth = 0.14;
      ctx.stroke(shape);
    }
    ctx.save();
    ctx.clip(shape);
    ctx.fillStyle = '#4d0f1c';
    ctx.fillRect(-1, -1.3, 2, 2);
    const talk = Math.min(1, m.tongue + this.talk * 0.7);
    if (talk > 0.05) this.blob(ctx, 0.02, botY + open * 0.12, w * 0.62, open * 0.75 * talk, '#e8606e');
    const tooth = f.teeth ?? '#ffffff';
    const tw = 0.128;
    const edgeTop = Math.max(L[1], R[1], topY) + 0.03;
    const clench = m.teeth * (1 - Math.min(1, this.talk * 1.5));
    const midY = (Math.min(topY, edgeTop) + cy - open * 0.55) / 2;
    const topLow = clench > 0.5 ? midY : Math.min(topY, cy + open * 0.4) - 0.095;
    for (let i = -4; i < 4; i++) {
      const out = (i === -1 && (f.gap || this.damage >= 4)) || (i === 1 && this.damage >= 4);
      if (out) continue;
      ctx.beginPath();
      ctx.roundRect(i * tw + 0.006, topLow, tw - 0.012, edgeTop - topLow + 0.1, 0.026);
      ctx.fillStyle = tooth;
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,30,60,0.55)';
      ctx.lineWidth = 0.014;
      ctx.stroke();
    }
    if (clench > 0.5) {
      for (let i = -4; i < 4; i++) {
        if (i === -2 && this.damage >= 4) continue;
        ctx.beginPath();
        ctx.roundRect(i * tw + 0.02, -1.2, tw - 0.012, 1.2 + midY - 0.018, 0.026);
        ctx.fillStyle = tooth;
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = f.comic ? 0.026 : 0.044;
    ctx.stroke(shape);
  }

  private wounds(ctx: CanvasRenderingContext2D): void {
    const f = this.spec;
    const my = f.mouthY ?? -0.52;
    if (this.damage >= 2) {
      // Comic nosebleed: one drip and a drop.
      ctx.beginPath();
      ctx.moveTo(0.035, -0.2);
      ctx.lineTo(0.03, my + 0.17);
      ctx.quadraticCurveTo(0.075, my + 0.07, 0.12, my + 0.17);
      ctx.lineTo(0.115, -0.2);
      ctx.closePath();
      ctx.fillStyle = '#d5202c';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.018;
      ctx.stroke();
      for (const d of [0, 0.06, 0.12]) this.line(ctx, [-0.72 + d, -0.1 - d * 0.3, -0.6 + d, -0.24 - d * 0.3], '#c8484a', 0.022);
    }
    if (this.damage >= 3) {
      const strip = (x: number, y: number, turn: number, len: number) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(turn);
        ctx.beginPath();
        ctx.roundRect(-len, -0.065, len * 2, 0.13, 0.05);
        ctx.fillStyle = '#f2d3a2';
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 0.024;
        ctx.stroke();
        ctx.beginPath();
        ctx.rect(-0.07, -0.052, 0.14, 0.104);
        ctx.fillStyle = '#fff3dc';
        ctx.fill();
        ctx.restore();
      };
      strip(-0.58, -0.36, 0.65, 0.19);
      strip(-0.58, -0.36, -0.65, 0.19);
      strip(0.12, 0.66, -0.25, 0.2);
    }
    if (this.damage >= 4) this.line(ctx, [0.2, my - 0.1, 0.23, my - 0.17, 0.2, my - 0.22], '#d5202c', 0.035);
  }
}
