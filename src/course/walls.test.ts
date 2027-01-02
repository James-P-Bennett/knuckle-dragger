import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { setRails } from '../sim/rails';
import { createRider, stepRider } from '../sim/rider';
import { RAILS, TERRAIN, height, loadCourse } from '../sim/terrain';
import { BIG_MOUNTAIN } from './big-mountain';
import { FIRST_CHAIR } from './first-chair';
import { pilot } from './pilot';

vi.setConfig({ testTimeout: 60000 });

/** Ride one lane for some seconds and say what went wrong, if anything did. */
function ride(z: number, lane: number, speed: number, up: number): string | null {
  const r = createRider();
  const s = TERRAIN.centerSlope(z);
  const k = speed / Math.hypot(s, 1);
  const x = TERRAIN.centerX(z) + lane;
  Object.assign(r, { pos: { x, y: height(x, z) + up, z }, vel: { x: s * k, y: up, z: k }, yaw: Math.atan2(s, 1), grounded: up === 0 });
  let under = 0;
  let still = 0;
  for (let i = 0; i < 120 * 6 && !r.pit && !r.finished; i++) {
    const before = r.pos.z;
    stepRider(r, pilot(r, lane), 1 / 120);
    under = r.pos.y < height(r.pos.x, r.pos.z, r.pos.y + 1) - 2 ? under + 1 : 0;
    still = Math.hypot(r.vel.x, r.vel.z) > 8 && Math.abs(r.pos.z - before) < 0.002 ? still + 1 : 0;
    if (under > 30 || still > 60) return `${under > 30 ? 'under the snow' : 'frozen'} at ${r.pos.z.toFixed(0)} from ${z} lane ${lane}`;
  }
  return null;
}

describe('walls beside the run', () => {
  beforeAll(() => {
    loadCourse(BIG_MOUNTAIN);
    setRails(RAILS);
  });
  afterAll(() => {
    loadCourse(FIRST_CHAIR);
    setRails(RAILS);
  });

  it.each([['the rock spine', 1100, 1290], ['the steel ramp and the sheds', 4540, 4710]])('nobody falls through the snow or sticks at %s', (_, from, to) => {
    const wrong: string[] = [];
    for (let z = from; z < to; z += 10) for (let lane = 6; lane <= 26; lane += 2) for (const [speed, up] of [[20, 0], [38, 3]]) {
      const w = ride(z, lane, speed, up);
      if (w) wrong.push(w);
    }
    expect(wrong).toEqual([]);
  });
});
