// The test slope. Downhill is +z, up is +y. Everything here is a pure function of position,
// so the simulation, the renderer and the tests all agree on where the snow is.

import { V3, clamp, norm, smooth, v3 } from './vec';

export const SLOPE = 0.3; // meters of drop per meter traveled
export const COURSE_LENGTH = 2400;
export const RUNOUT = 120;
export const HALF_WIDTH = 55;

export interface Kicker {
  x: number; // offset from the course center line
  z: number; // where the ramp starts
  halfWidth: number;
  length: number;
  height: number;
}

export interface Tree {
  x: number;
  z: number;
  radius: number;
  size: number;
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

/** The course winds left and right. This is the x of its center line at a given z. */
export function centerX(z: number): number {
  return 20 * Math.sin(z * 0.0075) + 7 * Math.sin(z * 0.019 + 1.1);
}

export const KICKERS: Kicker[] = (() => {
  const r = rng(7);
  const out: Kicker[] = [];
  for (let z = 160; z < COURSE_LENGTH - 150; z += 150 + r() * 70) {
    out.push({
      x: (r() - 0.5) * 36,
      z,
      halfWidth: 5 + r() * 3,
      length: 14 + r() * 8,
      height: 2.2 + r() * 2.4,
    });
  }
  return out;
})();

const LIP_DROP = 1.2; // meters over which the back of a kicker falls away

function kickerHeight(xr: number, z: number): number {
  let y = 0;
  for (const k of KICKERS) {
    const dz = z - k.z;
    if (dz < 0 || dz > k.length + LIP_DROP) continue;
    const side = smooth(1 - (Math.abs(xr - k.x) - k.halfWidth) / 3);
    if (side <= 0) continue;
    if (dz <= k.length) {
      const t = dz / k.length;
      y += k.height * t * t * side;
    } else {
      y += k.height * side * (1 - (dz - k.length) / LIP_DROP);
    }
  }
  return y;
}

/** Distance traveled down the fall line, easing to flat over the runout. */
function fall(z: number): number {
  if (z <= COURSE_LENGTH) return z;
  const t = clamp((z - COURSE_LENGTH) / RUNOUT, 0, 1);
  return COURSE_LENGTH + RUNOUT * (t - t * t * t + (t * t * t * t) / 2);
}

export function height(x: number, z: number): number {
  const xr = x - centerX(z);
  let y = -SLOPE * fall(z);
  // Banked walls keep riders in the course.
  const w = Math.max(0, Math.abs(xr) / HALF_WIDTH - 0.55);
  y += 45 * w * w;
  // Rollers and gentle cross slope variation.
  y += 0.9 * Math.sin(z * 0.045) * Math.sin(z * 0.011 + 1.3);
  y += 0.5 * Math.sin(x * 0.06 + z * 0.02);
  y += kickerHeight(xr, z);
  return y;
}

export function normal(x: number, z: number): V3 {
  const e = 0.25;
  const dx = height(x + e, z) - height(x - e, z);
  // Looks uphill only. A kicker ends in a sharp drop, and sampling across that lip would
  // tilt the board downward just before takeoff and kill the jump.
  const dz = 2 * (height(x, z) - height(x, z - e));
  return norm(v3(-dx, 2 * e, -dz));
}

export const TREES: Tree[] = (() => {
  const r = rng(99);
  const out: Tree[] = [];
  // Dense forest on the banks.
  for (let i = 0; i < 900; i++) {
    const z = -40 + r() * (COURSE_LENGTH + RUNOUT + 80);
    const side = r() < 0.5 ? -1 : 1;
    const off = HALF_WIDTH * (0.92 + r() * 0.9);
    out.push({ x: centerX(z) + side * off, z, radius: 0.55, size: 0.8 + r() * 0.9 });
  }
  // A few small stands inside the course to steer around.
  for (let i = 0; i < 26; i++) {
    const z = 120 + r() * (COURSE_LENGTH - 260);
    const cx = (r() - 0.5) * HALF_WIDTH * 1.1;
    const nearKicker = KICKERS.some((k) => z > k.z - 30 && z < k.z + 110 && Math.abs(cx - k.x) < 18);
    if (nearKicker) continue;
    const count = 2 + Math.floor(r() * 3);
    for (let j = 0; j < count; j++) {
      const tz = z + (r() - 0.5) * 10;
      out.push({ x: centerX(tz) + cx + (r() - 0.5) * 8, z: tz, radius: 0.55, size: 0.7 + r() * 0.6 });
    }
  }
  return out;
})();

// Trees sorted into buckets along z so a rider only checks the ones nearby.
const BUCKET = 20;
const buckets = new Map<number, Tree[]>();
for (const t of TREES) {
  const key = Math.floor(t.z / BUCKET);
  let list = buckets.get(key);
  if (!list) buckets.set(key, (list = []));
  list.push(t);
}

export function treesNear(z: number): Tree[] {
  const k = Math.floor(z / BUCKET);
  return [...(buckets.get(k - 1) ?? []), ...(buckets.get(k) ?? []), ...(buckets.get(k + 1) ?? [])];
}
