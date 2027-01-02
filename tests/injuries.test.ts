import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CAST } from '../src/art/cast';
import { BIG_MOUNTAIN } from '../src/course/big-mountain';
import { FIRST_CHAIR } from '../src/course/first-chair';
import { Race, Racer, TEETH } from '../src/race/race';
import { setRails } from '../src/sim/rails';
import { NO_INPUT, Rider } from '../src/sim/rider';
import { RAILS, Solid, TERRAIN, centerX, height, loadCourse } from '../src/sim/terrain';

vi.setConfig({ testTimeout: 60000 });
const DT = 1 / 120;
// Air Mail's crevasse and 20 m cliff, wherever the section sits on the course.
const PIT = BIG_MOUNTAIN.gaps!.find((g) => g.depth === 38)!.path[0].z;
const CLIFF = BIG_MOUNTAIN.cliffs!.find((c) => c.drop === 20)!.edge[0].z;

function fresh(): { race: Race; me: Racer } {
  const race = new Race({ entrants: CAST, player: 0, mode: 'race', skill: 0.5, closeness: 0, seed: 3, countdown: 0 });
  race.step(NO_INPUT, DT);
  return { race, me: race.player! };
}
function put(s: Rider, x: number, z: number, speed: number, lift = 0): void {
  s.pos = { x, y: height(x, z) + lift, z };
  s.vel = { x: 0, y: 0, z: speed };
  s.yaw = 0;
  s.grounded = lift === 0;
}
function untilCrash(race: Race, me: Racer, seconds = 3): void {
  for (let t = 0; t < seconds && me.crashes === 0; t += DT) race.step(NO_INPUT, DT);
}
/** One that can be ridden into straight from above, with nothing else in the way. */
const open = (list: Solid[]): Solid => list.find((t) => t.z > 100 && t.z < 1800 && Math.abs(t.x - centerX(t.z)) < 30 && [3, 2].every((d) => Math.abs(height(t.x, t.z - d) - height(t.x, t.z)) < 3))!;

describe('what the results say about each rider', () => {
  beforeAll(() => {
    loadCourse(BIG_MOUNTAIN);
    setRails(RAILS);
  });
  afterAll(() => {
    loadCourse(FIRST_CHAIR);
    setRails(RAILS);
  });

  it('starts with a full set of teeth, no injuries and no best trick', () => {
    for (const r of fresh().race.results()) expect(r).toMatchObject({ crashes: 0, injuries: [], bestTrick: null, teeth: TEETH });
  });

  it('tells trees and rocks apart', () => {
    for (const [list, cause] of [[TERRAIN.trees, 'tree'], [TERRAIN.rocks, 'rock']] as const) {
      const { race, me } = fresh();
      const t = open(list);
      put(me.sim, t.x, t.z - t.radius - 1.5, 15);
      untilCrash(race, me);
      expect(me.injuries).toEqual([cause]);
    }
  });

  it('knows a lift tower', () => {
    loadCourse(FIRST_CHAIR);
    const { race, me } = fresh();
    const t = TERRAIN.towers.find((q) => q.z > 100)!;
    put(me.sim, t.x, t.z - t.radius - 1.5, 15);
    untilCrash(race, me);
    loadCourse(BIG_MOUNTAIN);
    setRails(RAILS);
    expect(me.injuries).toEqual(['tower']);
  });

  it('knows a wall, a crevasse and a bad landing', () => {
    const wall = fresh();
    // Back up the hill into the foot of the 20 m cliff.
    put(wall.me.sim, centerX(CLIFF + 14) - 27, CLIFF + 14, -25);
    untilCrash(wall.race, wall.me);
    expect(wall.me.injuries).toEqual(['wall']);

    const pit = fresh();
    put(pit.me.sim, centerX(PIT - 16) + 34, PIT - 16, 10);
    untilCrash(pit.race, pit.me);
    expect(pit.me.injuries).toEqual(['crevasse']);

    const flop = fresh();
    put(flop.me.sim, centerX(PIT - 560), PIT - 560, 20, 3);
    flop.me.sim.air.flip = Math.PI;
    flop.me.sim.air.tiny = true;
    untilCrash(flop.race, flop.me);
    expect(flop.me.injuries).toEqual(['landing']);
  });

  it('counts a knockdown as an injury, and only blows cost teeth', () => {
    const { race, me } = fresh();
    race.knockDown(me.index);
    race.loseTeeth(me.index);
    race.loseTeeth(me.index, 2);
    const mine = race.results().find((r) => r.isPlayer)!;
    expect(mine).toMatchObject({ crashes: 1, injuries: ['knockdown'], teeth: TEETH - 3 });
    race.loseTeeth(me.index, 99);
    expect(me.teeth).toBe(0);
  });

  it('holds together over a whole trick event', () => {
    const race = new Race({ entrants: CAST, player: null, mode: 'tricks', skill: 0.5, closeness: 0, seed: 4 });
    const best = race.racers.map(() => 0);
    const teeth = race.racers.map(() => TEETH);
    for (let t = 0; t < 300 && race.phase !== 'done'; t += DT) {
      race.step(NO_INPUT, DT);
      for (const r of race.racers) if (r.sim.events.includes('trick')) best[r.index] = Math.max(best[r.index], r.sim.score.last!.points);
      // One for every hit, and two more for the one that ends it.
      for (const e of race.events) {
        if (e.type !== 'fight') continue;
        if (e.events.includes('hit')) teeth[e.f.attacker === 0 ? e.b : e.a] -= 1;
        if (e.events.includes('knockdown')) teeth[e.f.loser === 0 ? e.a : e.b] -= 2;
      }
    }
    const all = race.results();
    expect(all.some((r) => r.crashes > 0)).toBe(true);
    for (const r of all) {
      expect(r.injuries.length).toBe(r.crashes);
      expect(r.bestTrick?.points ?? 0).toBe(best[r.index]);
      if (r.bestTrick) expect(r.bestTrick.name).not.toBe('');
      expect(r.teeth).toBe(Math.max(0, teeth[r.index]));
    }
  });
});
