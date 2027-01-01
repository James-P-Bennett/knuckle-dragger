// Rails: the data a course fills in, and the questions the simulation asks about it.
// A rail is a line of points along its top edge. Order does not matter, riders can take it either way.

import { RAILS } from './terrain';
import { V3, add, len, scale, sub } from './vec';

export type RailKind = 'rail' | 'log' | 'box';

export interface Rail {
  kind: RailKind; // looks and sound, and how wide it draws
  points: V3[]; // world positions along the top, start to end, two or more, at least 1 m apart
  radius: number; // how thick it draws, the simulation rides the top line
  natural?: 'rock' | 'ice' | 'tree'; // a natural edge, not metal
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

// The loaded course supplies the rails. After loadCourse, call setRails(RAILS) again.
setRails(RAILS);
