import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { setRails } from '../sim/rails';
import { createRider, stepRider } from '../sim/rider';
import { RAILS, TERRAIN, loadCourse, surfaceAt } from '../sim/terrain';
import { BIG_MOUNTAIN } from './big-mountain';
import { FIRST_CHAIR } from './first-chair';
import { pilot } from './pilot';

vi.setConfig({ testTimeout: 30000 });
// Set to true to print every jump.
const REPORT = false;

interface Air {
  lip: number;
  speed: number;
  time: number;
  far: number;
  high: number;
}

/** Ride the whole course. With jump on, the rider crouches before each lip and lets go at it. */
function ride(jump: boolean, offset = 0, tuck = true): { airs: Air[]; time: number; fell: number; top: number } {
  const r = createRider();
  const airs: Air[] = [];
  let open: Air | null = null;
  let fell = 0;
  let top = 0;
  while (!r.finished && r.time < 120) {
    const input = pilot(r, offset, tuck);
    const k = TERRAIN.kickers.find((q) => r.pos.z > q.z - 15 && r.pos.z < q.z + q.length && Math.abs(r.pos.x - TERRAIN.centerX(r.pos.z) - q.x) < q.halfWidth);
    if (jump && k && r.grounded) input.jump = r.pos.z + r.vel.z * 0.03 < k.z + k.length;
    const before = r.pos;
    stepRider(r, input, 1 / 120);
    const speed = Math.hypot(r.vel.x, r.vel.y, r.vel.z);
    top = Math.max(top, speed);
    if (!r.grounded && !r.rail) {
      open ??= { lip: before.z, speed, time: 0, far: 0, high: 0 };
      open.time = r.airTime;
      open.far = r.pos.z - open.lip;
      open.high = Math.max(open.high, r.pos.y - TERRAIN.height(r.pos.x, r.pos.z));
    } else if (open) {
      if (open.time > 0.6) airs.push(open);
      open = null;
    }
    if (r.events.includes('fell') || (r.grounded && surfaceAt(r.pos.x, r.pos.z, r.pos.y) === 'gap')) fell++;
  }
  if (REPORT) {
    console.log(`jump ${jump} offset ${offset} tuck ${tuck}: ${r.time.toFixed(1)} s, top ${top.toFixed(0)} m/s, air ${airs.reduce((a, b) => a + b.time, 0).toFixed(1)} s, steps in a gap ${fell}`);
    for (const a of airs) console.log(`  lip ${a.lip.toFixed(0)} at ${a.speed.toFixed(0)} m/s: ${a.time.toFixed(2)} s, ${a.far.toFixed(0)} m long, ${a.high.toFixed(0)} m above the snow`);
  }
  return { airs, time: r.time, fell, top };
}

describe('big mountain', () => {
  beforeAll(() => {
    loadCourse(BIG_MOUNTAIN);
    setRails(RAILS);
  });
  afterAll(() => {
    loadCourse(FIRST_CHAIR);
    setRails(RAILS);
  });

  it('gives bigger and bigger air, and seconds of it at the end', () => {
    const { airs, fell } = ride(true);
    expect(fell).toBe(0);
    expect(Math.max(...airs.map((a) => a.time))).toBeGreaterThan(4);
  });

  it('lets a rider who never jumps clear the crevasse, even without tucking', () => {
    expect(ride(false).fell).toBe(0);
    expect(ride(false, 0, false).fell).toBe(0);
  });

  it('has a way across the crevasse on the bridge', () => {
    expect(ride(false, 25).fell).toBe(0);
  });
});
