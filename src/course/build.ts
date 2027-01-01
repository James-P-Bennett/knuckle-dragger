// Turns course data into the functions the game rides on.

import { V3, clamp, norm, smooth, v3 } from '../sim/vec';
import type { Course, Key, Kicker, RailSpec } from './format';

/** The bank and the forest beyond the groomed snow. */
const BANK_RISE = 13;
const BANK_RUN = 30;
const LIP_DROP = 1.2; // meters over which the back of a kicker falls away
const KICKER_SIDE = 3; // meters over which the sides of a kicker slope down
const BEFORE = 240; // snow above the start gate
const AFTER = 520; // snow below the slope
const STEP = 2;
/** Nothing solid is scattered this close to the center line, so there is always a clean way down. */
export const CLEAR_LANE = 5;

/** Something solid on the snow. Trees, rocks and towers all look the same to a rider. */
export interface Solid {
  x: number;
  z: number;
  radius: number;
  size: number; // a rider above 3.5 times this height clears it
}
export type Tree = Solid;

export interface Checkpoint {
  index: number;
  name: string;
  z: number;
  x: number; // world x of the center line there
}

export interface StartSlot {
  x: number;
  z: number;
  yaw: number;
}

/**
 * A rail in world space: points along its top from the uphill end to the downhill end.
 * KD Tricks owns this shape in src/sim/rails.ts. Import it from there once that file is merged.
 */
export interface Rail {
  points: V3[];
  radius: number;
  kind: RailSpec['kind'];
}

const RAIL_RADIUS: Record<RailSpec['kind'], number> = { rail: 0.08, box: 0.3, log: 0.28 };

export interface Terrain {
  course: Course;
  kickers: Kicker[];
  trees: Tree[];
  rocks: Solid[];
  towers: Solid[];
  rails: Rail[];
  checkpoints: Checkpoint[];
  startSlots: StartSlot[];
  finishZ: number;
  centerX(z: number): number;
  centerSlope(z: number): number;
  halfWidth(z: number): number;
  height(x: number, z: number): number;
  /** The same snow with the kickers taken off, for drawing. */
  baseHeight(x: number, z: number): number;
  normal(x: number, z: number): V3;
  solidsNear(z: number): Solid[];
  /** Every rail that passes within a bucket of z. */
  railsNear(z: number): Rail[];
  /** 0 in clear air, 1 in the thick of a fog zone. */
  fogAt(z: number): { amount: number; near: number; far: number };
  sectionAt(z: number): number;
}

/** Deterministic random numbers so the slope is the same on every run. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function keyed(keys: Key[], z: number): number {
  if (z <= keys[0].z) return keys[0].v;
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i];
    if (z < b.z) {
      const a = keys[i - 1];
      return a.v + (b.v - a.v) * smooth((z - a.z) / (b.z - a.z));
    }
  }
  return keys[keys.length - 1].v;
}

/** A natural cubic spline through the points: no sudden change in how hard a bend turns. */
function spline(p: { z: number; x: number }[]): (z: number) => number {
  const n = p.length;
  const m = new Array<number>(n).fill(0); // second derivatives
  const u = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const h0 = p[i].z - p[i - 1].z;
    const h1 = p[i + 1].z - p[i].z;
    const s = h0 / (h0 + h1);
    const k = s * m[i - 1] + 2;
    m[i] = (s - 1) / k;
    const d = (p[i + 1].x - p[i].x) / h1 - (p[i].x - p[i - 1].x) / h0;
    u[i] = ((6 * d) / (h0 + h1) - s * u[i - 1]) / k;
  }
  m[n - 1] = 0;
  for (let i = n - 2; i >= 0; i--) m[i] = m[i] * m[i + 1] + u[i];
  return (z) => {
    if (z <= p[0].z) return p[0].x;
    if (z >= p[n - 1].z) return p[n - 1].x;
    let i = 1;
    while (z > p[i].z) i++;
    const h = p[i].z - p[i - 1].z;
    const a = (p[i].z - z) / h;
    const b = 1 - a;
    return a * p[i - 1].x + b * p[i].x + (((a * a * a - a) * m[i - 1] + (b * b * b - b) * m[i]) * h * h) / 6;
  };
}

/** Values stored every few meters and read back with smooth interpolation, so lookups are cheap. */
class Table {
  private readonly v: Float64Array;
  constructor(private readonly z0: number, z1: number, f: (z: number) => number) {
    const n = Math.ceil((z1 - z0) / STEP) + 1;
    this.v = new Float64Array(n);
    for (let i = 0; i < n; i++) this.v[i] = f(z0 + i * STEP);
  }
  at(z: number): number {
    const v = this.v;
    const t = clamp((z - this.z0) / STEP, 1, v.length - 2.001);
    const i = Math.floor(t);
    const f = t - i;
    const p0 = v[i - 1], p1 = v[i], p2 = v[i + 1], p3 = v[i + 2] ?? p2;
    return p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
  }
  slope(z: number): number {
    return (this.at(z + 1) - this.at(z - 1)) / 2;
  }
}

const BUCKET = 20;

export function buildTerrain(course: Course): Terrain {
  const { length, runout } = course;
  const z0 = -BEFORE;
  const z1 = length + runout + AFTER;

  const line = new Table(z0, z1, spline(course.line));
  const width = new Table(z0, z1, (z) => keyed(course.halfWidth, z));
  const roll = new Table(z0, z1, (z) => keyed(course.rollers, z));

  // Drop from the start gate, added up from the grade. Flat behind the gate, easing to flat at
  // the bottom, then a gentle rise that brings riders to a stop.
  let sum = 0;
  let last = z0;
  const gradeAt = (z: number): number => {
    if (z < -12) return 0.02;
    if (z <= length) return keyed(course.grade, z) * smooth((z + 12) / 14) + 0.02 * (1 - smooth((z + 12) / 14));
    const t = (z - length) / runout;
    if (t < 1) return keyed(course.grade, length) * (1 - smooth(t));
    return -0.16 * smooth((t - 1) / 0.5) * smooth((2.4 - t) / 0.6);
  };
  const fall = new Table(z0, z1, (z) => {
    for (let s = last; s < z - 1e-9; s += 0.5) sum += gradeAt(s + 0.25) * 0.5;
    last = z;
    return sum;
  });
  const top = fall.at(0);

  // The snow tilts into each bend like a banked road.
  const rawTilt = (z: number): number => {
    const e = 12;
    const bend = (line.at(z + e) - 2 * line.at(z) + line.at(z - e)) / (e * e);
    return 0.2 * Math.tanh((bend * course.bankGain) / 0.2);
  };
  const tilt = new Table(z0, z1, (z) => {
    let t = 0;
    for (let i = -4; i <= 4; i++) t += rawTilt(z + i * 6);
    return t / 9;
  });

  const kickerBuckets = new Map<number, Kicker[]>();
  for (const k of course.kickers) {
    const a = Math.floor(k.z / BUCKET);
    const b = Math.floor((k.z + k.length + LIP_DROP) / BUCKET);
    for (let i = a; i <= b; i++) {
      const list = kickerBuckets.get(i);
      if (list) list.push(k);
      else kickerBuckets.set(i, [k]);
    }
  }

  function kickerHeight(xr: number, z: number): number {
    const list = kickerBuckets.get(Math.floor(z / BUCKET));
    if (!list) return 0;
    let y = 0;
    for (const k of list) {
      const dz = z - k.z;
      if (dz < 0 || dz > k.length + LIP_DROP) continue;
      const side = smooth(1 - (Math.abs(xr - k.x) - k.halfWidth) / KICKER_SIDE);
      if (side <= 0) continue;
      const t = dz / k.length;
      const h = dz <= k.length ? k.height * t * t : k.height * (1 - (dz - k.length) / LIP_DROP);
      y = Math.max(y, h * side);
    }
    return y;
  }

  function baseHeight(x: number, z: number): number {
    const xr = x - line.at(z);
    const w = width.at(z);
    const off = Math.abs(xr);
    let y = top - fall.at(z);
    // Tilt holds across the groomed snow and levels out past it.
    const reach = w + 12;
    y -= tilt.at(z) * reach * Math.tanh(xr / reach);
    // Banks keep riders on the course.
    const past = off - w;
    if (past > 0) {
      y += BANK_RISE * smooth(past / BANK_RUN);
      // Beyond the bank the mountain climbs on one side and drops away on the other.
      const out = off - w - BANK_RUN;
      if (out > 0) {
        const hill = (out * out) / (out + 60);
        y += xr < 0 ? hill * 0.5 : hill * -0.45;
        y += Math.min(1, out / 30) * 3 * Math.sin(x * 0.045 + 1.7) * Math.sin(z * 0.031);
      }
    }
    // Rollers and a little variation across the slope.
    const r = roll.at(z);
    y += r * Math.sin(z * 0.052) * (0.75 + 0.25 * Math.sin(z * 0.011 + 1.3));
    y += 0.3 * r * Math.sin(x * 0.06 + z * 0.02);
    return y;
  }

  function height(x: number, z: number): number {
    return baseHeight(x, z) + kickerHeight(x - line.at(z), z);
  }

  function normal(x: number, z: number): V3 {
    const e = 0.25;
    const dx = height(x + e, z) - height(x - e, z);
    // Looks uphill only. A kicker ends in a sharp drop, and sampling across that lip would
    // tilt the board downward just before takeoff and kill the jump.
    const dz = 2 * (height(x, z) - height(x, z - e));
    return norm(v3(-dx, 2 * e, -dz));
  }

  // ---------- things standing on the snow ----------
  const r = rng(course.seed);

  const rails: Rail[] = course.rails.map((s) => {
    const points: V3[] = [];
    const n = Math.max(1, Math.round(s.length / 2));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const z = s.z + s.length * t;
      const x = line.at(z) + s.x + ((s.endX ?? s.x) - s.x) * t;
      points.push(v3(x, baseHeight(x, z) + s.height + ((s.endHeight ?? s.height) - s.height) * t, z));
    }
    return { points, radius: RAIL_RADIUS[s.kind], kind: s.kind };
  });

  /** True if something solid here would block a jump, its landing or a rail. */
  function blocked(xr: number, z: number): boolean {
    if (Math.abs(xr) < CLEAR_LANE) return true;
    for (const k of course.kickers) {
      if (z > k.z - 45 && z < k.z + k.length + 60 + k.height * 14 && Math.abs(xr - k.x) < k.halfWidth + 7) return true;
    }
    for (const s of course.rails) {
      const x1 = s.endX ?? s.x;
      if (z > s.z - 30 && z < s.z + s.length + 30 && xr > Math.min(s.x, x1) - 5 && xr < Math.max(s.x, x1) + 5) return true;
    }
    return false;
  }

  const towers: Solid[] = [];
  for (const l of course.lifts) {
    const n = Math.max(1, Math.round((l.to - l.from) / 85));
    const xa = line.at(l.from) + l.x;
    const xb = line.at(l.to) + l.endX;
    for (let i = 0; i <= n; i++) {
      towers.push({ x: xa + ((xb - xa) * i) / n, z: l.from + ((l.to - l.from) * i) / n, radius: 0.7, size: 4 });
    }
  }

  const trees: Tree[] = [];
  // Forest on the banks, thinning out with distance and broken up by clearings.
  const rows = Math.floor((length + runout + 300) / 2.4);
  for (let i = 0; i < rows; i++) {
    const z = -120 + i * 2.4 + r() * 2.4;
    for (const side of [-1, 1, -1, 1, -1, 1]) {
      const thin = 0.55 + 0.45 * Math.sin(z * 0.013 + side * 1.9) * Math.sin(z * 0.0047 + side);
      if (r() > (thin * keyed(course.forest, z)) / 3) continue;
      const xr = side * (width.at(z) + 11 + Math.pow(r(), 1.5) * 80);
      const x = line.at(z) + xr;
      if (towers.some((t) => Math.abs(t.z - z) < 7 && Math.abs(t.x - x) < 7)) continue;
      trees.push({ x, z, radius: 0.55, size: 0.9 + r() * 1.1 });
    }
  }
  for (const s of course.stands) {
    for (let i = 0; i < s.count; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * s.spread;
      const z = s.z + Math.cos(a) * d * 1.6;
      const xr = s.x + Math.sin(a) * d;
      const size = 0.8 + r() * 0.6;
      if (blocked(xr, z)) continue;
      const x = line.at(z) + xr;
      if (trees.some((t) => Math.abs(t.z - z) < 2.2 && Math.abs(t.x - x) < 2.2)) continue;
      trees.push({ x, z, radius: 0.55, size });
    }
  }

  const rocks: Solid[] = [];
  for (const s of course.rocks) {
    rocks.push({ x: line.at(s.z) + s.x, z: s.z, radius: s.radius, size: s.radius * 0.3 });
  }
  // Loose rocks on the banks, out of the way.
  for (let i = 0; i < length / 32; i++) {
    const z = r() * length;
    const side = r() < 0.5 ? -1 : 1;
    const radius = 0.9 + r() * 2;
    const xr = side * (width.at(z) + 9 + r() * 30);
    rocks.push({ x: line.at(z) + xr, z, radius, size: radius * 0.3 });
  }

  const solidBuckets = new Map<number, Solid[]>();
  for (const s of [...trees, ...rocks, ...towers]) {
    const key = Math.floor(s.z / BUCKET);
    const list = solidBuckets.get(key);
    if (list) list.push(s);
    else solidBuckets.set(key, [s]);
  }

  const railBuckets = new Map<number, Rail[]>();
  for (const rail of rails) {
    const a = Math.floor(rail.points[0].z / BUCKET) - 1;
    const b = Math.floor(rail.points[rail.points.length - 1].z / BUCKET) + 1;
    for (let i = a; i <= b; i++) {
      const list = railBuckets.get(i);
      if (list) list.push(rail);
      else railBuckets.set(i, [rail]);
    }
  }

  const checkpoints: Checkpoint[] = course.sections
    .slice(1)
    .map((s, index) => ({ index, name: s.name, z: s.z, x: line.at(s.z) }));

  const startSlots: StartSlot[] = Array.from({ length: course.startSlots }, (_, i) => ({
    x: line.at(6) + (i - (course.startSlots - 1) / 2) * course.slotSpacing,
    z: 6,
    yaw: 0,
  }));

  return {
    course,
    kickers: course.kickers,
    trees,
    rocks,
    towers,
    rails,
    checkpoints,
    startSlots,
    finishZ: length + runout * 0.5,
    centerX: (z) => line.at(z),
    centerSlope: (z) => line.slope(z),
    halfWidth: (z) => width.at(z),
    height,
    baseHeight,
    normal,
    solidsNear(z) {
      const k = Math.floor(z / BUCKET);
      return [...(solidBuckets.get(k - 1) ?? []), ...(solidBuckets.get(k) ?? []), ...(solidBuckets.get(k + 1) ?? [])];
    },
    railsNear: (z) => railBuckets.get(Math.floor(z / BUCKET)) ?? [],
    fogAt(z) {
      let best = { amount: 0, near: 180, far: 900 };
      for (const f of course.fog) {
        const amount = Math.min(smooth((z - f.from) / f.blend), smooth((f.to - z) / f.blend));
        if (amount > best.amount) best = { amount, near: f.near, far: f.far };
      }
      return best;
    },
    sectionAt(z) {
      let i = 0;
      while (i + 1 < course.sections.length && z >= course.sections[i + 1].z) i++;
      return i;
    },
  };
}
