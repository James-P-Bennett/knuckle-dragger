import { describe, expect, it } from 'vitest';
import { createRider, stepRider } from '../sim/rider';
import { KICKERS, TERRAIN, treesNear } from '../sim/terrain';
import { pilot } from './pilot';

const DT = 1 / 120;
// Set to true to print where each jump lands.
const REPORT = false;

/** Ride one ramp at speed, with or without a full jump off the lip. */
function launch(i: number, speed: number, jump: boolean): { land: number; air: number; crashed: boolean } {
  const k = KICKERS[i];
  const r = createRider();
  const z = k.z - 30;
  const x = TERRAIN.centerX(z) + k.x;
  const s = TERRAIN.centerSlope(z);
  const c = speed / Math.hypot(1, s);
  r.pos = { x, y: TERRAIN.height(x, z), z };
  r.vel = { x: s * c, y: 0, z: c };
  r.yaw = Math.atan2(s, 1);
  const lip = k.z + k.length;
  while (r.time < 8) {
    const input = pilot(r, k.x, false);
    input.jump = jump && r.grounded && r.pos.z + r.vel.z * DT * 2 < lip;
    stepRider(r, input, DT);
    if (r.events.includes('crash')) return { land: r.pos.z, air: r.lastAir, crashed: true };
    if (r.events.includes('land') && r.pos.z > lip) return { land: r.pos.z, air: r.lastAir, crashed: false };
  }
  return { land: Infinity, air: 0, crashed: false };
}

describe('jumps on First Chair', () => {
  it('has nothing solid where riders come down', () => {
    for (const k of KICKERS) {
      for (let z = k.z + k.length; z < k.z + k.length + 105; z += 20) {
        for (const s of treesNear(z)) {
          const d = s.z - k.z - k.length;
          if (d < 0 || d > 105) continue;
          const gap = Math.abs(s.x - TERRAIN.centerX(s.z) - k.x) - k.halfWidth - s.radius;
          expect(gap, `ramp ${k.z} has something solid at ${Math.round(s.z)}`).toBeGreaterThan(1);
        }
      }
    }
  });

  KICKERS.forEach((k, i) => {
    it(`the ramp at ${k.z} lands clean, with room before the next one`, () => {
      const lip = k.z + k.length;
      // The next ramp in the same lane.
      const next = KICKERS.find((o) => o.z > lip && Math.abs(o.x - k.x) < o.halfWidth + k.halfWidth);
      for (const speed of [26, 34, 42]) {
        for (const jump of [false, true]) {
          const t = launch(i, speed, jump);
          if (REPORT) console.log(`ramp ${k.z} x${k.x} v${speed} ${jump ? 'jump' : 'roll'}: air ${t.air.toFixed(2)} flies ${Math.round(t.land - lip)} m, room ${next ? Math.round(next.z - t.land) : 'open'}`);
          expect(t.crashed).toBe(false);
          expect(t.air).toBeGreaterThan(0.3);
          if (next) expect(next.z - t.land).toBeGreaterThan(20);
        }
      }
    });
  });
});
