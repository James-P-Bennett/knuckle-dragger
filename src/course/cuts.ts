// Cliffs, crevasses, snow bridges and ice: the places where the snow is not one smooth sheet.
// Everything here works in course coordinates, an offset from the center line and a distance down.

import { clamp, smooth } from '../sim/vec';
import type { Cliff, Course, Deck, Gap } from './format';

export type Surface = 'snow' | 'ice' | 'rock' | 'gap';

/** A step up taller than this is a wall to a rider, not a slope. */
export const WALL = 1.2;
const FACE = 0.8; // meters over which a cliff or a crevasse wall falls
const BUCKET = 20;

/** Uneven, but the same every time. Between -1 and 1. */
const rough = (t: number, seed: number): number => 0.6 * Math.sin(t * 0.43 + seed * 2.1) + 0.4 * Math.sin(t * 1.17 + seed * 5.3);

export interface Cuts {
  any: boolean;
  /** Meters the snow is cut down here. */
  depth(xr: number, z: number): number;
  /** The same for crevasses alone. */
  gapDepth(xr: number, z: number): number;
  /** Decks that cover this spot. */
  decks(xr: number, z: number): Deck[];
  surface(xr: number, z: number): Surface;
  /** The very lip of a cliff at this offset, on the high side. */
  lip(cliff: Cliff, x: number): { x: number; z: number };
  /** The rim of a crevasse as course points, in the order of its path. side -1 is the lower x. */
  rim(gap: Gap, side: -1 | 1, from?: number, to?: number): { x: number; z: number }[];
}

/** Where a cliff edge runs at this offset. Straight on past its ends. */
export function edgeAt(edge: { x: number; z: number }[], x: number): number {
  let i = 1;
  while (i < edge.length - 1 && x > edge[i].x) i++;
  const a = edge[i - 1];
  const b = edge[i];
  return a.z + (b.z - a.z) * clamp((x - a.x) / (b.x - a.x), 0, 1);
}

/** How far a spot is from the middle of a crevasse, and how wide the crevasse is there. */
function inside(g: Gap, x: number, z: number): number {
  let best = -Infinity;
  let run = 0;
  for (let i = 1; i < g.path.length; i++) {
    const a = g.path[i - 1];
    const b = g.path[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l = Math.hypot(dx, dz);
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (l * l), 0, 1);
    const half = (a.width + (b.width - a.width) * t) / 2;
    const ragged = (g.ragged ?? 0) * rough(run + t * l, i) * Math.min(1, half);
    best = Math.max(best, half + ragged - Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
    run += l;
  }
  return best;
}

export function buildCuts(course: Course): Cuts {
  const cliffs = course.cliffs ?? [];
  const gaps = course.gaps ?? [];
  const decks = course.decks ?? [];
  const ice = course.ice ?? [];

  const sort = <T>(list: T[], from: (t: T) => number, to: (t: T) => number): Map<number, T[]> => {
    const out = new Map<number, T[]>();
    for (const t of list) {
      for (let k = Math.floor(from(t) / BUCKET); k <= Math.floor(to(t) / BUCKET); k++) out.set(k, [...(out.get(k) ?? []), t]);
    }
    return out;
  };
  const gapsAt = sort(
    gaps,
    (g) => Math.min(...g.path.map((p) => p.z - p.width)) - 2,
    (g) => Math.max(...g.path.map((p) => p.z + p.width)) + 2,
  );
  const decksAt = sort(decks, (d) => d.z, (d) => d.z + d.length);

  // A cliff far up the hill has lowered everything by now, and one further down has done nothing yet.
  const reach = cliffs.map((c) => {
    const zs = c.edge.map((p) => p.z);
    const lo = Math.min(...zs);
    return { c, lo: lo - (c.ragged ?? 0) - 1, hi: Math.max(lo + c.around, Math.max(...zs) + (c.ragged ?? 0) + 2) };
  });
  const cliffsAt = sort(reach, (q) => q.lo, (q) => q.hi);
  const passed = (z: number): number => reach.reduce((sum, q) => sum + (Math.floor(q.hi / BUCKET) < z ? q.c.drop : 0), 0);
  const fallen = new Map<number, number>();

  const at = <T>(m: Map<number, T[]>, z: number): T[] => m.get(Math.floor(z / BUCKET)) ?? [];

  /** How much a cliff has lowered this spot, and whether the spot is on its face. */
  function cliffs01(xr: number, z: number): { down: number; face: boolean } {
    const k = Math.floor(z / BUCKET);
    let down = fallen.get(k);
    if (down === undefined) fallen.set(k, (down = passed(k)));
    let face = false;
    for (const { c } of at(cliffsAt, z)) {
      const past = z - edgeAt(c.edge, xr) - (c.ragged ?? 0) * rough(xr, 1);
      const sheer = clamp(past / FACE, 0, 1);
      // Outside the cliff the same drop is a slope, which is the easy way around.
      const a = c.edge[0];
      const b = c.edge[c.edge.length - 1];
      const out = Math.max(a.x - xr, xr - b.x);
      const around = smooth(out / (c.side ?? 6));
      const slope = smooth((z - Math.min(a.z, b.z)) / c.around);
      const full = c.grows ? slope : 1;
      down += c.drop * (sheer * full * (1 - around) + slope * around);
      if (sheer > 0 && sheer < 1 && around < 0.5 && full * c.drop > 2) face = true;
    }
    return { down, face };
  }

  function gapDepth(xr: number, z: number): number {
    let d = 0;
    for (const g of at(gapsAt, z)) d = Math.max(d, g.depth * clamp(inside(g, xr, z) / FACE, 0, 1));
    return d;
  }

  return {
    any: cliffs.length + gaps.length + decks.length > 0,
    depth: (xr, z) => cliffs01(xr, z).down + gapDepth(xr, z),
    gapDepth,
    decks: (xr, z) => at(decksAt, z).filter((d) => z >= d.z && z <= d.z + d.length && Math.abs(xr - d.x) <= d.halfWidth),
    surface(xr, z) {
      if (gapDepth(xr, z) > WALL) return 'gap';
      if (cliffs01(xr, z).face) return 'rock';
      return ice.some((p) => z >= p.z && z <= p.z + p.length && Math.abs(xr - p.x) <= p.halfWidth) ? 'ice' : 'snow';
    },
    lip: (c, x) => ({ x, z: edgeAt(c.edge, x) + (c.ragged ?? 0) * rough(x, 1) - 0.1 }),
    rim(gap, side, from = 0, to = 1) {
      const out: { x: number; z: number }[] = [];
      const lengths = gap.path.slice(1).map((p, i) => Math.hypot(p.x - gap.path[i].x, p.z - gap.path[i].z));
      const total = lengths.reduce((a, b) => a + b, 0);
      const n = Math.max(1, Math.round((total * (to - from)) / 2));
      for (let k = 0; k <= n; k++) {
        let s = total * (from + ((to - from) * k) / n);
        let i = 0;
        while (i < lengths.length - 1 && s > lengths[i]) s -= lengths[i++];
        const a = gap.path[i];
        const b = gap.path[i + 1];
        const t = s / lengths[i];
        const nx = (b.z - a.z) / lengths[i];
        const nz = -(b.x - a.x) / lengths[i];
        const k2 = Math.sign(nx || 1) * side;
        // Walk out from the middle until the ground is whole again, so ragged rims are followed.
        let d = 0;
        const x0 = a.x + (b.x - a.x) * t;
        const z0 = a.z + (b.z - a.z) * t;
        while (d < 60 && inside(gap, x0 + nx * k2 * d, z0 + nz * k2 * d) > 0) d += 0.1;
        out.push({ x: x0 + nx * k2 * (d + 0.15), z: z0 + nz * k2 * (d + 0.15) });
      }
      return out;
    },
  };
}
