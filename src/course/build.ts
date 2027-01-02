// Turns course data into the functions the game rides on.

import type { Rail } from '../sim/rails';
import { V3, clamp, norm, smooth, v3 } from '../sim/vec';
import { Surface, WALL, buildCuts, edgeAt } from './cuts';
import type { Block, Course, Deck, Key, Kicker, RailSpec, WallSpec } from './format';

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

/** Where a LOST AND FOUND crate hangs, by its middle. */
export interface CrateSpot {
  x: number;
  y: number;
  z: number;
  floor: number; // the snow under it
  row: number; // crates of the same row stand side by side
}

/** Crates in a row, meters between two of them, and how far their middles hang over the snow. */
export const CRATES = { row: 5, apart: 3.2, up: 1.15 };

/** The steps of a podium, in meters. */
export const PODIUM = { width: 2.2, depth: 2.2, tall: [1.3, 0.95, 0.65], camera: 13 };

/** The podium past the finish: first, second and third place, all facing up the slope. */
export interface Podium {
  x: number;
  y: number; // the snow under the middle step
  z: number;
  /** In order of place. Feet go at x, y, z and the rider faces yaw. */
  steps: { place: number; x: number; y: number; z: number; yaw: number }[];
  /** Clear snow in front for a camera, at eye height, looking at the riders' chests. */
  camera: { x: number; y: number; z: number };
  look: { x: number; y: number; z: number };
}

export interface StartSlot {
  x: number;
  z: number;
  yaw: number;
}

const RAIL_RADIUS: Record<RailSpec['kind'], number> = { rail: 0.07, box: 0.25, log: 0.3 };

export interface Terrain {
  course: Course;
  kickers: Kicker[];
  trees: Tree[];
  rocks: Solid[];
  towers: Solid[];
  rails: Rail[];
  checkpoints: Checkpoint[];
  startSlots: StartSlot[];
  crates: CrateSpot[];
  podium: Podium | null;
  finishZ: number;
  centerX(z: number): number;
  centerSlope(z: number): number;
  halfWidth(z: number): number;
  /**
   * The highest surface here. With fromY, the highest one a rider at that height could stand on,
   * so somebody under a bridge gets the floor and not the bridge.
   */
  height(x: number, z: number, fromY?: number): number;
  /** The same snow with the kickers taken off, for drawing. */
  baseHeight(x: number, z: number): number;
  normal(x: number, z: number, fromY?: number): V3;
  surfaceAt(x: number, z: number, fromY?: number): Surface;
  /** Meters below the rim inside a crevasse, 0 everywhere else. */
  gapDepth(x: number, z: number): number;
  /** Is this inside a rock spine, or something built? Riders have to go around, or over. */
  barrierAt(x: number, z: number): boolean;
  /** Where to put back a rider who fell in: the nearest clear snow beside or below, never uphill. */
  rescueAt(x: number, z: number): { x: number; z: number };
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
const NONE: never[] = [];

/** The parts of a list that reach z, looked up by how far down the hill it is. */
function byZ<T>(list: T[], from: (t: T) => number, to: (t: T) => number): (z: number) => T[] {
  const buckets = new Map<number, T[]>();
  for (const t of list) {
    for (let i = Math.floor(from(t) / BUCKET); i <= Math.floor(to(t) / BUCKET); i++) {
      const at = buckets.get(i);
      if (at) at.push(t);
      else buckets.set(i, [t]);
    }
  }
  return (z) => buckets.get(Math.floor(z / BUCKET)) ?? NONE;
}

export function buildTerrain(course: Course): Terrain {
  const { length, runout } = course;
  const z0 = -BEFORE;
  const z1 = length + runout + AFTER;

  const line = new Table(z0, z1, spline(course.line));
  const width = new Table(z0, z1, (z) => keyed(course.halfWidth, z));
  const bank = course.bank && new Table(z0, z1, (z) => keyed(course.bank!, z));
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
    // On the big mountain the run ends in a low crest, with the valley behind it.
    if (course.look) return -0.12 * smooth((t - 1) / 0.25) * smooth((1.6 - t) / 0.3) + 0.45 * smooth((t - 1.6) / 0.35);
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
    return t / 9 + (course.tilt ? keyed(course.tilt, z) : 0);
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

  const cuts = buildCuts(course);

  const gullies = (course.gullies ?? []).map((g) => {
    const from = g.path[0].z;
    const to = g.path[g.path.length - 1].z;
    return { ...g, from, to, blend: Math.min(40, (to - from) / 3), at: new Table(from - 4, to + 4, spline(g.path)) };
  });

  const gulliesAt = byZ(gullies, (g) => g.from, (g) => g.to);
  const driftsAt = byZ(course.drifts ?? [], (q) => Math.min(...q.edge.map((p) => p.z)) - q.run, (q) => Math.max(...q.edge.map((p) => p.z)) + q.fall);
  const wallsAt = byZ(course.walls ?? [], (w) => w.from, (w) => w.to);

  const spines = (course.spines ?? []).map((s) => {
    const from = s.path[0].z;
    const to = s.path[s.path.length - 1].z;
    return { ...s, from, to, at: new Table(from - 4, to + 4, spline(s.path)) };
  });

  /** Meters inside the rock of a spine, below 0 outside it. It comes to a point at both ends. */
  function spineIn(xr: number, z: number): { deep: number; height: number } | null {
    for (const s of spines) {
      if (z < s.from - 12 || z > s.to + 12) continue;
      const ends = Math.min(1, Math.max(0, Math.min(z - s.from, s.to - z)) / 30);
      const half = s.halfWidth * Math.sqrt(ends) * (0.85 + 0.15 * Math.sin(z * 0.23));
      return { deep: half - Math.abs(xr - s.at.at(clamp(z, s.from, s.to))), height: s.height * (0.45 + 0.55 * smooth(ends)) * (0.85 + 0.15 * Math.sin(z * 0.11)) };
    }
    return null;
  }

  /** Meters past the rim of anything solid and built or standing in the run, or below 0 outside it. */
  function barrier(xr: number, z: number): number {
    let in0 = spineIn(xr, z)?.deep ?? -Infinity;
    for (const b of course.blocks ?? []) in0 = Math.max(in0, Math.min(b.halfWidth - Math.abs(xr - b.x), z - b.z, b.z + b.length - z));
    return in0;
  }

  /** Gullies and wind drifts: the snow's own shapes, on top of the slope. */
  function shaped(xr: number, z: number): number {
    let y = 0;
    for (const g of gulliesAt(z)) {
      if (z <= g.from || z >= g.to) continue;
      const d = Math.abs(xr - g.at.at(z)) / (g.halfWidth * Math.hypot(1, g.at.slope(z)));
      if (d < 1) y -= g.depth * (1 - d * d) ** 2 * smooth((z - g.from) / g.blend) * smooth((g.to - z) / g.blend);
    }
    for (const q of driftsAt(z)) {
      const a = q.edge[0];
      const b = q.edge[q.edge.length - 1];
      if (xr <= a.x || xr >= b.x) continue;
      const d = z - edgeAt(q.edge, xr);
      if (d <= -q.run || d >= q.fall) continue;
      const ends = smooth((xr - a.x) / 9) * smooth((b.x - xr) / 9);
      y += q.height * ends * (d < 0 ? (1 + d / q.run) ** 2 : 1 - smooth(d / q.fall));
    }
    return y;
  }

  function baseHeight(x: number, z: number): number {
    const y = wholeHeight(x, z);
    return cuts.any ? y - cuts.depth(x - rowAt(z).line, z) : y;
  }

  // What only depends on z is the same all the way across the hill, and the snow is asked for row by
  // row with a second row one step down, so the last two rows are kept.
  interface Row { z: number; line: number; width: number; fall: number; tilt: number; bank: number; roll: number; walls: WallSpec[] }
  const blank = (): Row => ({ z: NaN, line: 0, width: 0, fall: 0, tilt: 0, bank: 1, roll: 0, walls: [] });
  let newer = blank();
  let older = blank();
  function rowAt(z: number): Row {
    if (newer.z === z) return newer;
    const q = older;
    older = newer;
    newer = q;
    if (q.z === z) return q;
    q.z = z;
    q.line = line.at(z);
    q.width = width.at(z);
    q.fall = fall.at(z);
    q.tilt = tilt.at(z);
    q.bank = bank ? bank.at(z) : 1;
    q.roll = roll.at(z);
    q.walls = wallsAt(z);
    return q;
  }

  /** The snow before any cliff or crevasse is cut into it. */
  function wholeHeight(x: number, z: number): number {
    const row = rowAt(z);
    const xr = x - row.line;
    const w = row.width;
    const off = Math.abs(xr);
    let y = top - row.fall;
    // Tilt holds across the groomed snow and levels out past it.
    const reach = w + 12;
    y -= row.tilt * reach * Math.tanh(xr / reach);
    // Banks keep riders on the course.
    const past = off - w;
    if (past > 0) {
      const rise = row.bank;
      y += BANK_RISE * rise * smooth(past / BANK_RUN);
      // Beyond the bank the mountain climbs on one side and drops away on the other.
      const out = off - w - BANK_RUN;
      if (out > 0) {
        const hill = (out * out) / (out + 60);
        y += hill * (xr < 0 ? -0.45 + 0.95 * clamp(rise, 0, 1) : -0.45);
        y += Math.min(1, out / 30) * 3 * Math.sin(x * 0.045 + 1.7) * Math.sin(z * 0.031);
      }
    }
    y += shaped(xr, z);
    const rock = spines.length ? spineIn(xr, z) : null;
    if (rock && rock.deep > 0) y += rock.height * Math.min(1, rock.deep / 1.2);
    for (const wall of row.walls) {
      if (z < wall.from || z > wall.to || xr * wall.side < w - 10) continue;
      // The ends come down as snow slopes, so the rock never shows its thin side.
      const run = Math.min(Math.max(25, wall.height * 1.7), (wall.to - wall.from) / 2);
      const ends = smooth((z - wall.from) / run) * smooth((wall.to - z) / run);
      // Snow drifted up against the foot of it, which can be ridden like a bank.
      const foot = clamp((off - w - wall.out + 14) / 14, 0, 1);
      y += 5 * ends * foot * foot;
      const rise = wall.sheer ? clamp((z - wall.from) / 1.5, 0, 1) * smooth((wall.to - z) / run) : ends;
      y += wall.height * rise * (0.82 + 0.18 * Math.sin(z * 0.075 + wall.from) * Math.sin(z * 0.031 + wall.side)) * clamp((off - w - wall.out - 1.5 * Math.sin(z * 0.17)) / 1.5, 0, 1);
    }
    // Rollers and a little variation across the slope.
    const r = row.roll;
    y += r * Math.sin(z * 0.052) * (0.75 + 0.25 * Math.sin(z * 0.011 + 1.3));
    y += 0.3 * r * Math.sin(x * 0.06 + z * 0.02);
    return y;
  }

  function height(x: number, z: number, fromY = Infinity): number {
    const xr = x - line.at(z);
    const y = baseHeight(x, z) + kickerHeight(xr, z);
    if (!cuts.any) return y;
    let best = y;
    for (const b of course.blocks ?? []) {
      if (z < b.z || z > b.z + b.length || Math.abs(xr - b.x) > b.halfWidth) continue;
      best = Math.max(best, blockTop(b, xr, z));
    }
    for (const d of cuts.decks(xr, z)) {
      const top = deckTop(x, z, d);
      if (top > best && top <= fromY + WALL) best = top;
    }
    return best;
  }

  /** Roofs and containers are straight from end to end, whatever the snow under them does. */
  function blockTop(b: Block, xr: number, z: number): number {
    const at = (q: number): number => baseHeight(line.at(q) + b.x, q);
    const a = at(b.z);
    return a + ((at(b.z + b.length) - a) * (z - b.z)) / b.length + b.height + (b.ridge ?? 0) * (1 - Math.abs(xr - b.x) / b.halfWidth);
  }

  /** A deck is laid across from end to end, and rides level with the snow that leads onto it. */
  function deckTop(x: number, z: number, d: Deck): number {
    const a = d.z - 1;
    const b = d.z + d.length + 1;
    const at = (q: number): number => wholeHeight(line.at(q) + x - line.at(z), q) - cuts.depth(x - line.at(z), q);
    return at(a) + ((at(b) - at(a)) * (z - a)) / (b - a) + d.rise;
  }

  function normal(x: number, z: number, fromY?: number): V3 {
    const e = 0.25;
    if (cuts.any) return cutNormal(x, z, fromY);
    const dx = height(x + e, z) - height(x - e, z);
    // Looks uphill only. A kicker ends in a sharp drop, and sampling across that lip would
    // tilt the board downward just before takeoff and kill the jump.
    const dz = 2 * (height(x, z) - height(x, z - e));
    return norm(v3(-dx, 2 * e, -dz));
  }

  /** The same, next to cliffs: a neighbor a wall's height away is another surface and does not count. */
  function cutNormal(x: number, z: number, fromY?: number): V3 {
    const e = 0.25;
    const y = height(x, z, fromY);
    const near = (qx: number, qz: number): number | null => {
      const h = height(qx, qz, fromY === undefined ? undefined : y);
      return Math.abs(h - y) < WALL * 0.6 ? h - y : null;
    };
    const right = near(x + e, z);
    const left = near(x - e, z);
    const dx = right !== null && left !== null ? right - left : right !== null ? 2 * right : left !== null ? -2 * left : 0;
    const back = near(x, z - e);
    const ahead = back === null ? near(x, z + e) : null;
    const dz = back !== null ? -2 * back : ahead !== null ? 2 * ahead : 0;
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
      let lift = s.height + ((s.endHeight ?? s.height) - s.height) * t;
      // A low front end that riders can slide onto without a jump.
      if (s.rideOn) lift = 0.3 + (lift - 0.3) * smooth((s.length * t) / 8);
      points.push(v3(x, baseHeight(x, z) + lift, z));
    }
    if (s.span || s.cable !== undefined) {
      const a = points[0].y;
      const b = points[n].y;
      points.forEach((p, i) => (p.y = a + ((b - a) * i) / n - (s.cable ?? 0) * 4 * (i / n) * (1 - i / n)));
    }
    if (s.on === 'block') {
      points.forEach((p) => (p.y = height(p.x, p.z) + s.height));
    }
    return { points, radius: RAIL_RADIUS[s.kind], kind: s.kind, ...(s.natural && { natural: s.natural }) };
  });
  // Natural edges follow the lip itself, a hand above it.
  for (const s of course.edges ?? []) {
    let spots: { x: number; z: number }[];
    if (s.on === 'gap') spots = cuts.rim(course.gaps![s.index], s.side, s.from, s.to);
    else {
      const c = course.cliffs![s.index];
      const long = Math.hypot(s.toX - s.fromX, cuts.lip(c, s.toX).z - cuts.lip(c, s.fromX).z);
      const n = Math.max(1, Math.round(long / 2.5));
      spots = Array.from({ length: n + 1 }, (_, i) => cuts.lip(c, s.fromX + ((s.toX - s.fromX) * i) / n));
    }
    if (spots[0].z > spots[spots.length - 1].z) spots.reverse();
    rails.push({
      kind: 'log',
      radius: 0.2,
      natural: s.natural,
      points: spots.map((p) => {
        const x = line.at(p.z) + p.x;
        return v3(x, baseHeight(x, p.z) + 0.15, p.z);
      }),
    });
  }

  /** True if something solid here would block a jump, its landing or a rail. */
  function blocked(xr: number, z: number): boolean {
    if (Math.abs(xr) < CLEAR_LANE || nearCut(xr, z)) return true;
    for (const k of course.kickers) {
      if (z > k.z - 45 && z < k.z + k.length + 60 + k.height * 14 && Math.abs(xr - k.x) < k.halfWidth + 7) return true;
    }
    for (const s of course.rails) {
      const x1 = s.endX ?? s.x;
      if (z > s.z - 30 && z < s.z + s.length + 30 && xr > Math.min(s.x, x1) - 5 && xr < Math.max(s.x, x1) + 5) return true;
    }
    return false;
  }

  /** Nothing grows on a cliff face, in a crevasse or right at the edge of one. */
  function nearCut(xr: number, z: number): boolean {
    if (!cuts.any) return false;
    if (barrier(xr, z) > -9) return true;
    const d = cuts.depth(xr, z);
    return [[4, 0], [-4, 0], [0, 6], [0, -6]].some(([a, b]) => Math.abs(cuts.depth(xr + a, z + b) - d) > WALL * 2) || cuts.surface(xr, z) !== 'snow';
  }

  /** Too steep for a trunk to stand, which would leave its roots in the air. */
  const steep = (x: number, z: number): boolean =>
    !!course.tallTrees && Math.hypot(baseHeight(x + 1.5, z) - baseHeight(x - 1.5, z), baseHeight(x, z + 1.5) - baseHeight(x, z - 1.5)) > 2.7;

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
      let thin = 0.55 + 0.45 * Math.sin(z * 0.013 + side * 1.9) * Math.sin(z * 0.0047 + side);
      if (course.tallTrees) thin = clamp(Math.sin(z * 0.071 + side * 1.3) + 0.6 * Math.sin(z * 0.19 + side) - 0.35, 0, 1) * 0.8;
      if (r() > (thin * keyed(course.forest, z)) / 3) continue;
      const xr = side * (width.at(z) + 11 + Math.pow(r(), 1.5) * 80);
      const x = line.at(z) + xr;
      if (towers.some((t) => Math.abs(t.z - z) < 7 && Math.abs(t.x - x) < 7)) continue;
      const size = (0.9 + r() * 1.1) * (course.tallTrees ?? 1);
      if (!nearCut(xr, z) && !steep(x, z)) trees.push({ x, z, radius: course.tallTrees ? 0.8 : 0.55, size });
    }
  }
  for (const s of course.stands) {
    for (let i = 0; i < s.count; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * s.spread;
      const z = s.z + Math.cos(a) * d * 1.6;
      const xr = s.x + Math.sin(a) * d;
      const size = (0.8 + r() * 0.6) * (course.tallTrees ?? 1);
      if (blocked(xr, z)) continue;
      const x = line.at(z) + xr;
      if (trees.some((t) => Math.abs(t.z - z) < 2.2 && Math.abs(t.x - x) < 2.2)) continue;
      trees.push({ x, z, radius: 0.55, size });
    }
  }

  // Taken out afterwards, so every other tree and rock stays where it was.
  const views = course.views ?? [];
  const seen = (s: Solid): boolean => views.some((v) => s.z > v.z && s.z < v.z + v.length && Math.abs(s.x - line.at(s.z) - v.x) < v.halfWidth);
  if (views.length) trees.splice(0, trees.length, ...trees.filter((s) => !seen(s)));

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
    if (!nearCut(xr, z) && !steep(line.at(z) + xr, z)) rocks.push({ x: line.at(z) + xr, z, radius, size: radius * 0.3 });
  }

  function surfaceAt(x: number, z: number, fromY = Infinity): Surface {
    const xr = x - line.at(z);
    // On a bridge it is snow, whatever lies below.
    if (cuts.any && cuts.decks(xr, z).some((d) => deckTop(x, z, d) <= fromY + WALL)) return 'snow';
    return cuts.surface(xr, z);
  }

  function rescueAt(x: number, z: number): { x: number; z: number } {
    const xr = clamp(x - line.at(z), -width.at(z), width.at(z));
    const clear = (qr: number, q: number): boolean => {
      const qx = line.at(q) + qr;
      for (let a = -2; a <= 8; a++) {
        for (const b of [-1.5, 0, 1.5]) if (cuts.surface(qr + b, q + a) === 'gap' || cuts.surface(qr + b, q + a) === 'rock') return false;
      }
      for (let a = 0; a <= 30; a += 2) if (barrier(qr, q + a) > -2) return false;
      return ![...trees, ...rocks].some((s) => Math.abs(s.z - q - 3) < 7 && Math.abs(s.x - qx) < s.radius + 2);
    };
    let best = { x: line.at(z), z: z + 200 };
    let cost = Infinity;
    for (let dz = 0; dz <= 200 && dz < cost; dz += 1) {
      for (let dx = -60; dx <= 60; dx += 2) {
        // Going sideways counts double, so a crevasse across the run is passed and not walked around.
        const c = dz + 2 * Math.abs(dx);
        if (c >= cost || Math.abs(xr + dx) > width.at(z + dz) || !clear(xr + dx, z + dz)) continue;
        cost = c;
        best = { x: line.at(z + dz) + xr + dx, z: z + dz };
      }
    }
    return best;
  }

  function podiumAt(xr: number, z: number): Podium {
    const x = line.at(z) + xr;
    const y = baseHeight(x, z);
    // Seen from up the slope, second place is on the left and third on the right.
    const steps = [0, 1, -1].map((side, i) => ({ place: i + 1, x: x + side * PODIUM.width, y: y + PODIUM.tall[i], z, yaw: Math.PI }));
    const cz = z - PODIUM.camera;
    return { x, y, z, steps, camera: { x, y: baseHeight(x, cz) + 1.6, z: cz }, look: { x, y: y + 2, z } };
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

  const crates: CrateSpot[] = (course.crates ?? []).flatMap((c, row) =>
    Array.from({ length: c.up === undefined ? CRATES.row : 1 }, (_, i, n = c.up === undefined ? CRATES.row : 1) => {
      const x = line.at(c.z) + c.x + (i - (n - 1) / 2) * CRATES.apart;
      const floor = baseHeight(x, c.z);
      return { x, y: floor + (c.up ?? CRATES.up), z: c.z, floor, row };
    }),
  );

  return {
    course,
    crates,
    podium: course.podium ? podiumAt(course.podium.x, course.podium.z) : null,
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
    surfaceAt,
    gapDepth: (x, z) => cuts.gapDepth(x - line.at(z), z),
    barrierAt: (x, z) => barrier(x - line.at(z), z) > -1,
    rescueAt,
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
