// Rails: the data a course fills in, and the questions the simulation asks about it.
// A rail is a line of points along its top edge. Order does not matter, riders can take it either way.

import * as terrain from './terrain';
import { HALF_WIDTH, KICKERS, TREES, centerX, height } from './terrain';
import { V3, add, len, scale, sub, v3 } from './vec';

export type RailKind = 'rail' | 'log' | 'box';

export interface Rail {
  kind: RailKind; // looks and sound, and how wide it draws
  points: V3[]; // world positions along the top, start to end, two or more, at least 1 m apart
  radius: number; // how thick it draws, the simulation rides the top line
}

/** Course friendly form: x is meters from the center line, lift is meters above the snow. */
export interface RailSpot {
  x: number;
  z: number;
  lift: number;
}

/**
 * Build a rail from spots on the course. Between spots the rail is straight, so add a spot
 * every 10 m or so where it should follow the slope. A first spot with lift up to 0.4 can be
 * ridden onto. Anything higher needs a jump.
 */
export function railOnSnow(kind: RailKind, spots: RailSpot[]): Rail {
  return {
    kind,
    radius: kind === 'rail' ? 0.07 : kind === 'log' ? 0.3 : 0.25,
    points: spots.map((s) => {
      const x = centerX(s.z) + s.x;
      return v3(x, height(x, s.z) + s.lift, s.z);
    }),
  };
}

let rails: Rail[] = [];
let bounds: { lo: number; hi: number }[] = [];

/** Put a set of rails on the mountain. Replaces any set from before. */
export function setRails(list: Rail[]): void {
  rails = list;
  bounds = list.map((r) => {
    const zs = r.points.map((p) => p.z);
    return { lo: Math.min(...zs), hi: Math.max(...zs) };
  });
}

export const getRails = (): readonly Rail[] => rails;

export function railLength(r: Rail): number {
  let l = 0;
  for (let i = 1; i < r.points.length; i++) l += len(sub(r.points[i], r.points[i - 1]));
  return l;
}

/** Position and direction at a distance along the rail. Distances past the ends are clamped. */
export function railAt(r: Rail, s: number): { pos: V3; dir: V3 } {
  let left = Math.max(0, s);
  for (let i = 1; i < r.points.length; i++) {
    const d = sub(r.points[i], r.points[i - 1]);
    const l = len(d);
    if (left <= l || i === r.points.length - 1) {
      const dir = scale(d, 1 / l);
      return { pos: add(r.points[i - 1], scale(dir, Math.min(left, l))), dir };
    }
    left -= l;
  }
  throw new Error('a rail needs at least two points');
}

export interface RailHit {
  index: number;
  s: number;
  side: number; // meters sideways from the rail, level
  drop: number; // meters above the rail, negative below
  past: boolean; // the closest point is one of the ends
}

/** The closest rail to a position, looking only at rails within reach meters sideways. */
export function nearestRail(p: V3, reach: number, skip = -1): RailHit | null {
  let best: RailHit | null = null;
  for (let i = 0; i < rails.length; i++) {
    if (i === skip || p.z < bounds[i].lo - reach || p.z > bounds[i].hi + reach) continue;
    const pts = rails[i].points;
    let before = 0;
    for (let j = 1; j < pts.length; j++) {
      const d = sub(pts[j], pts[j - 1]);
      const l = len(d);
      const flat = d.x * d.x + d.z * d.z;
      const q = sub(p, pts[j - 1]);
      const t = Math.max(0, Math.min(1, (q.x * d.x + q.z * d.z) / flat));
      const off = sub(p, add(pts[j - 1], scale(d, t)));
      const side = Math.hypot(off.x, off.z);
      if (side <= reach && (!best || side < best.side)) {
        const past = (j === 1 && t === 0) || (j === pts.length - 1 && t === 1);
        best = { index: i, s: before + t * l, side, drop: off.y, past };
      }
      before += l;
    }
  }
  return best;
}

/** Rails for the gray box slope, until a real course brings its own. */
export function testRails(): Rail[] {
  const out: Rail[] = [];
  const kinds: RailKind[] = ['rail', 'box', 'log'];
  KICKERS.forEach((k, i) => {
    const next = KICKERS[i + 1];
    if (!next) return;
    // Level with the kicker but well off to the side, so it is a second choice of line.
    const side = k.x > 0 ? -1 : 1;
    const x = Math.max(-HALF_WIDTH * 0.4, Math.min(HALF_WIDTH * 0.4, k.x + side * 17));
    const length = 30 + (i % 3) * 16;
    const spots: RailSpot[] = [];
    for (let d = 0; d <= length; d += length / 5) spots.push({ x, z: k.z + 20 + d, lift: d === 0 ? 0.3 : 0.9 });
    const rail = railOnSnow(kinds[i % 3], spots);
    const blocked = TREES.some((t) => {
      const c = centerX(t.z) + x;
      return t.z > k.z && t.z < k.z + 30 + length && Math.abs(t.x - c) < 5;
    });
    if (!blocked) out.push(rail);
  });
  return out;
}
// The course brings its own rails as RAILS in terrain.ts. Until it does, use the test set.
const course = (terrain as { RAILS?: Rail[] }).RAILS;
setRails(course ?? testRails());
