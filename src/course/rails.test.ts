import { describe, expect, it } from 'vitest';
import { createRider, stepRider } from '../sim/rider';
import { RAILS, TERRAIN } from '../sim/terrain';
import { BIG_MOUNTAIN } from './big-mountain';
import { buildTerrain } from './build';
import { FIRST_CHAIR } from './first-chair';

const DT = 1 / 120;
// Set to true to print how each rail rides.
const REPORT = false;

interface Result {
  caught: boolean;
  ridden: number; // share of the rail that was ridden
  crashed: boolean;
}

/** Aim straight down a rail from 45 m above it, jump if asked, then ride on for 4 seconds. */
function tryRail(i: number, speed: number, jumpAt: number | null): Result {
  const pts = RAILS[i].points;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const sx = (b.x - a.x) / (b.z - a.z);
  const r = createRider();
  const z = a.z - 45;
  const x = a.x - sx * 45;
  const k = speed / Math.hypot(1, sx);
  r.pos = { x, y: TERRAIN.height(x, z), z };
  r.vel = { x: sx * k, y: 0, z: k };
  r.yaw = Math.atan2(sx, 1);
  let from = 0;
  let to = 0;
  let caught = false;
  let crashed = false;
  let after = 4;
  while (after > 0 && r.time < 20) {
    const ahead = 18;
    const tz = r.pos.z + ahead;
    const tx = tz < b.z ? a.x + sx * (tz - a.z) : b.x + sx * Math.min(40, tz - b.z);
    const err = Math.atan2(tx - r.pos.x, ahead) - r.yaw;
    // On the snow, hold the line. On a rail, lean against the wobble.
    const want = r.rail ? -r.rail.balance * 4 : r.grounded ? -err * 3 : 0;
    const steer = Math.max(-1, Math.min(1, want));
    const jump = jumpAt !== null && !caught && r.pos.z > a.z - jumpAt - 12 && r.pos.z < a.z - jumpAt;
    stepRider(r, { steer, tuck: false, brake: false, jump, trick: 0, super: false }, DT);
    if (r.rail?.index === i) {
      if (!caught) from = r.pos.z;
      caught = true;
      to = r.pos.z;
    } else if (r.pos.z > b.z) after -= DT;
    if (r.events.includes('crash')) {
      crashed = true;
      break;
    }
  }
  return { caught, ridden: (to - from) / (b.z - a.z), crashed };
}

describe('rails on First Chair', () => {
  FIRST_CHAIR.rails.forEach((s, i) => {
    it(`${s.kind} at ${s.z} can be ridden and left cleanly`, () => {
      const jumps = s.rideOn ? [null] : [4, 8, 12, 16, 20];
      for (const speed of [18, 26, 34]) {
        const tries = jumps.map((j) => tryRail(i, speed, j));
        if (REPORT) console.log(s.kind, s.z, `x${s.x}`, speed, JSON.stringify(tries.map((t) => [t.caught, +t.ridden.toFixed(2), t.crashed])));
        expect(tries.some((t) => t.caught && t.ridden > 0.6 && !t.crashed)).toBe(true);
      }
    });
  });
});

describe('every rail', () => {
  it.each([FIRST_CHAIR, BIG_MOUNTAIN])('lies above the snow from end to end on $name', (course) => {
    const t = buildTerrain(course);
    for (const r of t.rails) for (let i = 0; i + 1 < r.points.length; i++) for (let f = 0; f <= 1; f += 0.25) {
      const [a, b] = [r.points[i], r.points[i + 1]];
      const y = a.y + (b.y - a.y) * f;
      const z = a.z + (b.z - a.z) * f;
      expect(y - t.height(a.x + (b.x - a.x) * f, z, y), `${r.kind} at ${z.toFixed(0)}`).toBeGreaterThan(0);
    }
  });
});
