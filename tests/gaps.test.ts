import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FIRST_CHAIR } from '../src/course/first-chair';
import type { Course } from '../src/course/format';
import { pilot } from '../src/course/pilot';
import { setRails } from '../src/sim/rails';
import { NO_INPUT, Rider, RiderEvent, TUNE, createRider, stepRider } from '../src/sim/rider';
import { COURSE_LENGTH, RAILS, centerX, height, loadCourse, surfaceAt } from '../src/sim/terrain';

const DT = 1 / 120;
const line = [{ z: 0, x: 0 }, { z: 6000, x: 0 }];
const wild: Course = {
  ...FIRST_CHAIR,
  line, kickers: [], rails: [], stands: [], rocks: [], lifts: [],
  cliffs: [{ edge: [{ x: -15, z: 2600 }, { x: 15, z: 2600 }], drop: 30, around: 90 }],
  gaps: [
    { path: [{ x: -40, z: 2200, width: 14 }, { x: 40, z: 2200, width: 14 }], depth: 35 },
    { path: [{ x: 0, z: 1600, width: 10 }, { x: 0, z: 1740, width: 10 }], depth: 25 }, // runs downhill
    { path: [{ x: -40, z: 1000, width: 12 }, { x: 40, z: 1060, width: 12 }], depth: 25 }, // diagonal
  ],
  decks: [{ x: 10, z: 2190, halfWidth: 3, length: 20, rise: 0 }],
};

function ride(x: number, z: number, speed: number, lift = 0): Rider {
  const r = createRider();
  r.pos = { x, y: height(x, z) + lift, z };
  r.grounded = lift === 0;
  const down = (height(x, z + 1) - height(x, z));
  const l = Math.hypot(1, down);
  r.vel = { x: 0, y: (down / l) * speed, z: speed / l };
  return r;
}
function run(r: Rider, seconds: number, input = NO_INPUT): { seen: RiderEvent[]; jump: number } {
  const seen: RiderEvent[] = [];
  let jump = 0;
  for (let i = 0; i < seconds / DT; i++) {
    const y = r.pos.y;
    const was = r.pit;
    stepRider(r, input, DT);
    if (!was && !r.pit) jump = Math.max(jump, r.pos.y - y);
    seen.push(...r.events);
  }
  return { seen, jump };
}

describe('cliffs and crevasses', () => {
  beforeAll(() => {
    loadCourse(wild);
    setRails(RAILS);
  });
  afterAll(() => {
    loadCourse(FIRST_CHAIR);
    setRails(RAILS);
  });

  it('a rider too slow for a crevasse falls in and is put down past it, rolling', () => {
    for (const speed of [3, 9, 14]) {
      const r = ride(0, 2180, speed);
      r.score.pot = 900;
      r.score.mult = 2;
      r.score.clock = 9;
      const { seen, jump } = run(r, 4.5, speed < 5 ? { ...NO_INPUT, tuck: true } : NO_INPUT);
      expect(seen.filter((e) => e === 'fell').length, `at ${speed}`).toBe(1);
      expect(seen).toContain('lost');
      expect(jump, 'never lifted to the far rim').toBeLessThan(TUNE.wall + 0.6);
      expect(r.pit).toBeNull();
      expect(r.pos.z).toBeGreaterThan(2207);
      expect(r.vel.z).toBeGreaterThan(5);
    }
  });

  it('a rider who jumps at speed clears it', () => {
    const r = ride(0, 2185, 30);
    r.charge = 1; // crouched, and let go right away
    const { seen } = run(r, 2);
    expect(seen).not.toContain('fell');
    expect(seen).not.toContain('crash');
    expect(r.pos.z).toBeGreaterThan(2230);
  });

  it('crevasses at an angle or running downhill let go of a rider too', () => {
    const long = ride(0, 1590, 14);
    expect(run(long, 4).seen.filter((e) => e === 'fell').length).toBe(1);
    expect(surfaceAt(long.pos.x, long.pos.z)).toBe('snow');
    for (const x of [-15, 0, 15]) {
      const r = ride(x, 1000 + x * 0.75, 12);
      expect(run(r, 5).seen.filter((e) => e === 'fell').length, `from ${x}`).toBe(1);
      expect(r.pos.z).toBeGreaterThan(1030 + r.pos.x * 0.75 + 6);
    }
  });

  it('a snow bridge carries a rider over, and is no ceiling to one below it', () => {
    const over = ride(10, 2180, 12);
    expect(run(over, 3).seen).not.toContain('fell');
    expect(over.pos.z).toBeGreaterThan(2212);
    const under = ride(10, 2196, 1);
    under.grounded = false;
    under.pos.y -= 8;
    run(under, 0.2);
    expect(under.pos.y).toBeLessThan(height(10, 2200) - 5);
    expect(under.pit).not.toBeNull();
  });

  it('a cliff is a long fall and not a wall', () => {
    for (const speed of [4, 25]) {
      const r = ride(0, 2590, speed);
      const { seen } = run(r, 5, { ...NO_INPUT, tuck: true });
      expect(seen).toContain('air');
      expect(seen).toContain('land');
      expect(r.struck).toBe(false);
      expect(r.pos.z).toBeGreaterThan(2605);
    }
  });

  it('riding into the foot of a cliff is a crash, not a lift to the top', () => {
    const r = ride(0, 2612, 30);
    r.vel = { x: 0, y: 0, z: -30 };
    r.yaw = Math.PI;
    const top = height(0, 2599);
    let seen: RiderEvent[] = [];
    for (let i = 0; i < 120; i++) {
      stepRider(r, NO_INPUT, DT);
      seen = seen.concat(r.events);
      expect(r.pos.y).toBeLessThan(top - 10);
    }
    expect(seen).toContain('crash');
    expect(r.struck).toBe(true);
  });

  it('plays out the same way every time', () => {
    const runs = [0, 1].map(() => {
      const r = ride(3, 2180, 13);
      run(r, 4);
      return JSON.stringify(r);
    });
    expect(runs[0]).toBe(runs[1]);
  });
});

describe('the first course', () => {
  it('has no walls in it, at any speed or line', () => {
    for (const lane of [-45, -30, -15, 0, 15, 30, 45]) {
      for (const speed of [12, 30, 60]) {
        for (let z = 50; z < COURSE_LENGTH; z += 90) {
          const r = ride(centerX(z) + lane, z, speed);
          r.ghost = 9;
          for (let i = 0; i < 60; i++) {
            stepRider(r, NO_INPUT, DT);
            expect(r.struck || r.events.includes('fell'), `lane ${lane} speed ${speed} z ${z}`).toBe(false);
          }
        }
      }
    }
  });

  it('still rides clean from top to bottom', () => {
    const r = createRider();
    let crashes = 0;
    for (let i = 0; i < 120 * 200 && !r.finished; i++) {
      stepRider(r, pilot(r), DT);
      if (r.events.includes('crash')) crashes++;
    }
    expect(r.finished).toBe(true);
    expect(crashes).toBe(0);
  });
});
