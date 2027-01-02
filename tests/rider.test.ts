import { describe, expect, it } from 'vitest';
import { Input, NO_INPUT, Rider, createRider, stepRider } from '../src/sim/rider';
import { COURSES, COURSE_LENGTH, KICKERS, TERRAIN, centerX, height, loadCourse } from '../src/sim/terrain';

const DT = 1 / 120;

function run(r: Rider, seconds: number, input: (r: Rider) => Input): string[] {
  const seen: string[] = [];
  for (let i = 0; i < seconds / DT; i++) {
    stepRider(r, input(r), DT);
    seen.push(...r.events);
    if (![r.pos.x, r.pos.y, r.pos.z, r.vel.x, r.vel.y, r.vel.z, r.yaw].every(Number.isFinite)) {
      throw new Error(`state went bad at ${r.time.toFixed(2)} s`);
    }
  }
  return seen;
}

/** A simple pilot that steers back toward the middle of the course. */
function pilot(offset = 0): (r: Rider) => Input {
  return (r) => {
    const target = centerX(r.pos.z + 25) + offset;
    const wantYaw = Math.atan2(target - r.pos.x, 25);
    const err = wantYaw - r.yaw;
    return { steer: r.grounded ? Math.max(-1, Math.min(1, -err * 3)) : 0, tuck: true, brake: false, jump: false, trick: 0, super: false };
  };
}

describe('rider', () => {
  it('picks up speed downhill from a standstill and stays on the snow', () => {
    const r = createRider();
    run(r, 5, () => NO_INPUT);
    const speed = Math.hypot(r.vel.x, r.vel.y, r.vel.z);
    expect(speed).toBeGreaterThan(8);
    expect(r.pos.z).toBeGreaterThan(20);
    if (r.grounded) expect(Math.abs(r.pos.y - height(r.pos.x, r.pos.z))).toBeLessThan(0.01);
  });

  it('jumps when the crouch is released, and lands clean', () => {
    const r = createRider();
    run(r, 3, () => NO_INPUT);
    run(r, 0.5, () => ({ ...NO_INPUT, jump: true }));
    const seen = run(r, 3, () => NO_INPUT);
    expect(seen).toContain('jump');
    expect(seen).toContain('land');
    expect(seen).not.toContain('crash');
    expect(r.lastAir).toBeGreaterThan(0.4);
  });

  it('never exceeds a sane top speed', () => {
    const r = createRider();
    let top = 0;
    run(r, 40, (rr) => {
      top = Math.max(top, Math.hypot(rr.vel.x, rr.vel.y, rr.vel.z));
      return pilot()(rr);
    });
    expect(top).toBeGreaterThan(22);
    expect(top).toBeLessThan(60);
  });

  it('gets real air off a kicker', () => {
    const k = KICKERS[0];
    const r = createRider();
    let best = 0;
    run(r, 30, (rr) => {
      best = Math.max(best, rr.lastAir);
      return pilot(k.x)(rr);
    });
    expect(r.pos.z).toBeGreaterThan(k.z + k.length);
    expect(best).toBeGreaterThan(0.8);
  });

  it('can ride the whole course to the finish', () => {
    const r = createRider();
    const seen = run(r, 200, pilot());
    expect(r.pos.z).toBeGreaterThan(COURSE_LENGTH);
    expect(seen).toContain('finish');
  });

  it('crashes when it lands sideways', () => {
    const r = createRider();
    run(r, 4, () => NO_INPUT);
    run(r, 0.55, () => ({ ...NO_INPUT, jump: true }));
    stepRider(r, NO_INPUT, DT); // release: now in the air
    // Hold the board across the direction of travel all the way down.
    const seen = run(r, 3, (rr) => {
      if (!rr.grounded) rr.yaw = Math.atan2(rr.vel.x, rr.vel.z) + Math.PI / 2;
      return NO_INPUT;
    });
    expect(seen).toContain('crash');
  });
});

describe('starting from a stop', () => {
  it('a rider who stopped on the face of a ramp can ride off over the lip', () => {
    const k = TERRAIN.kickers[0];
    const r = createRider();
    const z = k.z + k.length * 0.7;
    const x = TERRAIN.centerX(z) + k.x;
    r.pos = { x, y: height(x, z), z };
    for (let i = 0; i < 960 && r.pos.z < k.z + k.length + 1; i++) stepRider(r, { ...NO_INPUT, tuck: true }, 1 / 120);
    expect(r.pos.z).toBeGreaterThan(k.z + k.length);
  });
});

describe('sliding along a long wall', () => {
  it('a rider beside the shed on Big Mountain gets past it', () => {
    loadCourse(COURSES['big-mountain']);
    for (const side of [-24, 24]) {
      const r = createRider();
      const z = 4688;
      const x = centerX(z) + side;
      r.pos = { x, y: height(x, z), z };
      // Held toward the center line, as somebody in a hurry would.
      for (let i = 0; i < 120 * 10; i++) stepRider(r, { ...NO_INPUT, tuck: true, steer: r.pos.x > centerX(r.pos.z) ? 0.3 : -0.3 }, DT);
      expect(r.pos.z).toBeGreaterThan(z + 40);
    }
    loadCourse(COURSES['first-chair']);
  });
});

describe('riding into the ends of walls', () => {
  it('nobody falls through the world or stays in one place on Big Mountain', () => {
    loadCourse(COURSES['big-mountain']);
    // The rock spine in Tall Timber and the shed in the Scrap Yard.
    for (const [from, to] of [[1100, 1280], [4560, 4700]]) {
      for (let z = from; z < to; z += 12) {
        for (const lane of [-12, -10, 10, 12]) {
          const r = createRider();
          const x = centerX(z) + lane;
          r.pos = { x, y: height(x, z), z };
          r.vel = { x: 0, y: 0, z: 20 };
          let under = 0;
          for (let i = 0; i < 120 * 6; i++) {
            stepRider(r, { ...NO_INPUT, tuck: true }, DT);
            under = !r.pit && r.pos.y < height(r.pos.x, r.pos.z, r.pos.y) - 1 ? under + DT : 0;
            if (under > 0.5) break;
          }
          expect(under, `under the snow from z ${z} lane ${lane}`).toBeLessThan(0.5);
          expect(r.pos.z, `stuck from z ${z} lane ${lane}`).toBeGreaterThan(z + 5);
        }
      }
    }
    loadCourse(COURSES['first-chair']);
  });
});

describe('a rider who stopped backward', () => {
  const stopped = (z: number, lane: number, yaw: number): Rider => {
    const r = createRider();
    const x = centerX(z) + lane;
    r.pos = { x, y: height(x, z), z };
    r.yaw = yaw;
    return r;
  };

  it('goes down the hill with W held, not up', () => {
    loadCourse(COURSES['big-mountain']);
    for (const z of [300, 900, 1500, 2200, 3600, 5100]) {
      const r = stopped(z, 0, Math.PI);
      run(r, 5, () => ({ ...NO_INPUT, tuck: true }));
      expect(r.pos.z, `z ${z}`).toBeGreaterThan(z + 15);
    }
    loadCourse(COURSES['first-chair']);
  });

  it('can still back away from a wall they are pinned against', () => {
    loadCourse(COURSES['big-mountain']);
    // Two corners where turning to the side is not enough.
    for (const [z, lane, yaw] of [[4810, -21.4, 0.54], [5012, -19.5, 0.36]]) {
      const r = stopped(z, lane, yaw);
      const towards = (aim: number) => (q: Rider): Input => {
        const d = Math.atan2(Math.sin(q.yaw - aim), Math.cos(q.yaw - aim));
        return { ...NO_INPUT, tuck: true, steer: Math.abs(d) < 0.05 ? 0 : Math.sign(d) };
      };
      run(r, 5, towards(3));
      run(r, 7, towards(0));
      expect(r.pos.z, `z ${z}`).toBeGreaterThan(z + 15);
    }
    loadCourse(COURSES['first-chair']);
  });
});
