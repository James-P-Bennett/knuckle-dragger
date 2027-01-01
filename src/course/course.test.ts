import { describe, expect, it } from 'vitest';
import { createRider, stepRider } from '../sim/rider';
import { COURSES, RAILS, TERRAIN, loadCourse, treesNear } from '../sim/terrain';
import { buildTerrain, CLEAR_LANE } from './build';
import { FIRST_CHAIR } from './first-chair';
import { pilot } from './pilot';

const DT = 1 / 120;
// Set to true to print where each line down the mountain jumps and crashes.
const REPORT = false;

interface Report {
  time: number;
  crashes: { z: number; x: number }[];
  airs: { z: number; air: number }[];
  splits: number[];
  top: number;
  worstOff: number;
}

function ride(offset = 0, tuck = true): Report {
  const r = createRider();
  const out: Report = { time: 0, crashes: [], airs: [], splits: [], top: 0, worstOff: 0 };
  let takeoff = 0;
  while (!r.finished && r.time < 300) {
    stepRider(r, pilot(r, offset, tuck), DT);
    const speed = Math.hypot(r.vel.x, r.vel.y, r.vel.z);
    out.top = Math.max(out.top, speed);
    out.worstOff = Math.max(out.worstOff, Math.abs(r.pos.x - TERRAIN.centerX(r.pos.z)) - TERRAIN.halfWidth(r.pos.z));
    for (const e of r.events) {
      if (e === 'air') takeoff = r.pos.z;
      if (e === 'land' && r.lastAir > 0.5) out.airs.push({ z: takeoff, air: r.lastAir });
      if (e === 'crash') out.crashes.push({ z: Math.round(r.pos.z), x: Math.round(r.pos.x - TERRAIN.centerX(r.pos.z)) });
    }
    const cp = TERRAIN.checkpoints[out.splits.length];
    if (cp && r.pos.z > cp.z) out.splits.push(r.time);
  }
  out.time = r.finished ? r.time : Infinity;
  return out;
}

describe('First Chair', () => {
  it('takes two to three minutes at race speed, with no crash down the middle', () => {
    const fast = ride(0, true);
    if (REPORT) for (const o of [-20, -14, -11, 0, 11, 14, 20]) console.log(o, JSON.stringify(ride(o, true)));
    if (REPORT) console.log('no tuck', JSON.stringify(ride(0, false)));
    expect(fast.time).toBeGreaterThan(115);
    expect(fast.time).toBeLessThan(180);
    expect(fast.crashes).toEqual([]);
    expect(fast.splits.length).toBe(TERRAIN.checkpoints.length);
  });

  it('ends on the biggest air of the run', () => {
    const { airs } = ride();
    const best = airs.reduce((a, b) => (b.air > a.air ? b : a));
    expect(best.z).toBeGreaterThan(4500);
    expect(best.air).toBeGreaterThan(2);
  });

  it('keeps the middle of the course clear of anything solid', () => {
    for (let z = 0; z < TERRAIN.finishZ; z += 10) {
      for (const s of treesNear(z)) expect(Math.abs(s.x - TERRAIN.centerX(s.z)) - s.radius).toBeGreaterThan(CLEAR_LANE - 1);
    }
  });

  it('has rails a rider can slide onto without jumping', () => {
    const rail = RAILS.find((l) => l.points[0].z > 3580)!;
    const r = createRider();
    const start = rail.points[0];
    const z = start.z - 30;
    const x = TERRAIN.centerX(z) + start.x - TERRAIN.centerX(start.z);
    r.pos = { x, y: TERRAIN.height(x, z), z };
    r.vel = { x: 0, y: 0, z: 24 };
    const seen: string[] = [];
    for (let i = 0; i < 480; i++) {
      stepRider(r, pilot(r, start.x - TERRAIN.centerX(start.z)), DT);
      seen.push(...r.events);
    }
    expect(seen).toContain('rail');
    expect(seen).not.toContain('crash');
  });

  it('has a start gate for eight riders, side by side on groomed snow', () => {
    expect(TERRAIN.startSlots.length).toBe(8);
    for (const s of TERRAIN.startSlots) expect(Math.abs(s.x - TERRAIN.centerX(s.z))).toBeLessThan(TERRAIN.halfWidth(s.z) - 3);
  });

  it('has smooth snow: no step or sharp crease outside the kickers', () => {
    for (let z = -50; z < 5300; z += 1) {
      for (const xr of [-50, -25, 0, 25, 50]) {
        const x = TERRAIN.centerX(z) + xr;
        const a = TERRAIN.baseHeight(x, z - 1);
        const b = TERRAIN.baseHeight(x, z);
        const c = TERRAIN.baseHeight(x, z + 1);
        expect(Math.abs(a - 2 * b + c)).toBeLessThan(0.05);
      }
    }
  });
});

describe('course system', () => {
  it('gives the same mountain every time', () => {
    const again = buildTerrain(FIRST_CHAIR);
    expect(again.trees).toEqual(buildTerrain(FIRST_CHAIR).trees);
  });

  it('can switch courses', () => {
    loadCourse({ ...FIRST_CHAIR, id: 'short', length: 1000, kickers: [], rails: [], lifts: [], stands: [], rocks: [] });
    expect(TERRAIN.course.length).toBe(1000);
    expect(TERRAIN.kickers).toEqual([]);
    loadCourse(COURSES['first-chair']);
    expect(TERRAIN.course.length).toBe(FIRST_CHAIR.length);
  });
});
