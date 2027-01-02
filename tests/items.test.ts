import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FIGHT, locked, newFight, startGrab, stepLocked, tryGrab } from '../src/sim/fight';
import { ITEM, ItemEvent, newItemField, stepItems, useItem } from '../src/sim/items';
import { Input, NO_INPUT, Rider, createRider, stepRider } from '../src/sim/rider';
import { setRails } from '../src/sim/rails';
import { COURSES, RAILS, TERRAIN, centerX, height, loadCourse } from '../src/sim/terrain';
import { v3 } from '../src/sim/vec';

const DT = 1 / 120;

function at(z: number, off = 0, speed = 25): Rider {
  const r = createRider();
  const x = centerX(z) + off;
  r.pos = v3(x, height(x, z), z);
  r.vel = v3(0, 0, speed);
  r.ghost = 99; // no trees in the way of what is being tested
  return r;
}

/** Everyone rides and the items run, for this long. */
function play(riders: Rider[], f = newItemField(), seconds = 2, press: (i: number, t: number) => Input = () => NO_INPUT, may = (): boolean => true): ItemEvent[] {
  const seen = [...f.events];
  for (let t = 0; t < seconds; t += DT) {
    riders.forEach((r, i) => stepRider(r, press(i, t), DT));
    stepItems(f, riders, DT, may);
    seen.push(...f.events);
  }
  return seen;
}
const types = (e: ItemEvent[]): string[] => e.map((q) => q.type);

describe('items', () => {
  it('wax pushes, fades near its top speed and never slows anyone', () => {
    const [a, b] = [at(60), at(60)];
    useItem(newItemField(), 'wax', [a], 0, null);
    for (let i = 0; i < 120; i++) for (const r of [a, b]) stepRider(r, NO_INPUT, DT);
    expect(Math.hypot(a.vel.x, a.vel.z)).toBeGreaterThan(Math.hypot(b.vel.x, b.vel.z) + 8);
    const [c, d] = [at(60, 0, ITEM.wax.top + 10), at(60, 0, ITEM.wax.top + 10)];
    c.wax = 1;
    for (const r of [c, d]) stepRider(r, NO_INPUT, DT);
    expect(c.vel).toEqual(d.vel);
  });

  it.each([12, 30, 55])('a snowball finds a rider %i m ahead who just keeps going', (gap) => {
    const riders = [at(60), at(60 + gap, 4)];
    const before = riders[1].vel.z;
    const f = newItemField();
    riders[1].score.pot = 500;
    expect(useItem(f, 'snowball', riders, 0, 1)).toBe(true);
    const seen = play(riders, f, 2.2);
    expect(types(seen)).toEqual(['throw', 'splat']);
    expect(riders[1].crashed).toBe(0);
    expect(riders[1].score.pot).toBe(0);
    expect(riders[1].vel.z).toBeLessThan(before * 1.3);
  });

  it('a jump or a hard carve beats the snowball', () => {
    for (const dodge of ['jump', 'carve']) {
      const riders = [at(60), at(95)];
      const f = newItemField();
      useItem(f, 'snowball', riders, 0, 1);
      const { eta } = f.balls[0];
      const seen = play(riders, f, 2.5, (i, t) => (i === 0 ? NO_INPUT : dodge === 'jump' ? { ...NO_INPUT, jump: t < eta - 0.25 } : { ...NO_INPUT, steer: 1 }));
      expect(types(seen), dodge).toEqual(['throw', 'miss']);
    }
  });

  it('a snowball in the air takes the chain but not the landing', () => {
    const r = at(100);
    r.grounded = false;
    r.pos.y += 3;
    r.score.pot = 100;
    const f = newItemField();
    f.balls.push({ by: 0, target: null, pos: v3(r.pos.x, r.pos.y + 1, r.pos.z), vel: v3(0, 0, 1), time: 0, eta: 1 });
    const vel = { ...r.vel };
    stepItems(f, [at(50), r], DT);
    expect(types(f.events)).toEqual(['splat']);
    expect(r.vel).toEqual(vel);
    expect(r.score.pot).toBe(0);
  });

  it('the race can spare a rider at the moment of contact', () => {
    const riders = [at(60), at(80)];
    const f = newItemField();
    useItem(f, 'snowball', riders, 0, 1);
    expect(types(play(riders, f, 2, undefined, () => false))).toEqual(['throw', 'miss']);
    expect(riders[1].snowed).toBe(0);
  });

  it('an airbag eats one snowball', () => {
    const riders = [at(60), at(80)];
    const f = newItemField();
    useItem(f, 'airbag', riders, 1, null);
    useItem(f, 'snowball', riders, 0, 1);
    expect(types(play(riders, f, 2))).toEqual(['puff', 'throw', 'pop']);
    expect(riders[1].airbag).toBe(0);
  });

  it('an airbag rolls off a tree and keeps going down the hill', () => {
    const t = TERRAIN.trees.find((q) => q.z > 200 && Math.abs(q.x - centerX(q.z)) < 60)!;
    for (const off of [-0.3, 0, 0.3]) {
      const r = at(t.z - 4, 0, 20);
      r.pos.x = t.x + off;
      r.pos.y = height(r.pos.x, r.pos.z);
      r.ghost = 0;
      r.airbag = 5;
      const seen = play([r], undefined, 0.5);
      expect(types(seen)).toEqual(['pop']);
      expect(r.crashed).toBe(0);
      expect(r.pos.z).toBeGreaterThan(t.z + 1);
    }
  });

  it.each([10, 30, 50])('a rope pulls its owner in from %i m and hands over to a grab', (gap) => {
    const riders = [at(60, 5), at(60 + gap)];
    const f = newItemField();
    expect(useItem(f, 'rope', riders, 0, null)).toBe(false);
    expect(useItem(f, 'rope', riders, 0, 1)).toBe(true);
    const seen = [...f.events];
    for (let i = 0; i < 480 && !types(seen).includes('reeled'); i++) {
      riders.forEach((r) => stepRider(r, NO_INPUT, DT));
      stepItems(f, riders, DT);
      seen.push(...f.events);
    }
    expect(types(seen)).toEqual(['throw', 'hook', 'reeled']);
    expect(Math.hypot(riders[0].vel.x - riders[1].vel.x, riders[0].vel.z - riders[1].vel.z)).toBeLessThan(0.01);
    for (const r of riders) r.ghost = 0;
    const fight = newFight();
    expect(startGrab(fight, [riders[0], riders[1]], 0)).toBe(true);
    stepLocked(fight, [riders[0], riders[1]], [{ press: null, bail: false }, { press: null, bail: false }], DT);
    expect(locked(fight)).toBe(true);
  });

  it('being in the air as the hook lands shakes the rope', () => {
    const riders = [at(60), at(90)];
    const f = newItemField();
    useItem(f, 'rope', riders, 0, 1);
    const seen = play(riders, f, 1, (i, t) => (i === 1 ? { ...NO_INPUT, jump: t < ITEM.rope.fly - 0.15 } : NO_INPUT));
    expect(types(seen)).toEqual(['throw', 'dodge']);
  });
});

describe('fight steps for a race', () => {
  it('tryGrab answers for grabs only, and moves nobody', () => {
    const p: [Rider, Rider] = [at(60), at(60, -1.3)];
    for (const r of p) r.ghost = 0;
    const was = JSON.stringify(p);
    const f = newFight();
    expect(tryGrab(f, p, [NO_INPUT, NO_INPUT])).toBe(false);
    expect(tryGrab(f, p, [{ ...NO_INPUT, steer: -1 }, NO_INPUT])).toBe(false);
    expect(f.events).toEqual([]);
    expect(tryGrab(f, p, [NO_INPUT, { ...NO_INPUT, steer: -1 }])).toBe(true);
    expect(f.attacker).toBe(1);
    expect(JSON.stringify(p)).toBe(was);
  });
});

describe('punched off a cornice', () => {
  beforeAll(() => {
    loadCourse(COURSES['big-mountain']);
    setRails(RAILS);
  });
  afterAll(() => {
    loadCourse(COURSES['first-chair']);
    setRails(RAILS);
  });

  it('a rider knocked down just before the lip goes over it and lands lying down', () => {
    const lip = TERRAIN.course.cliffs!.find((c) => c.drop === 12)!.edge[0].z;
    const over: string[] = [];
    for (const before of [2, 4, 6, 8, 10, 12]) {
      const p: [Rider, Rider] = [at(lip - before, -40, FIGHT.speed), at(lip - before, -41.15, FIGHT.speed)];
      for (const r of p) r.ghost = 0;
      const f = newFight();
      startGrab(f, p, 0);
      // The last blow lands on this very step.
      Object.assign(f, { phase: 'windup', t: 1, windup: 0.5, dir: 'up', guess: 'down', hits: [2, 0] });
      stepLocked(f, p, [{ press: null, bail: false }, { press: null, bail: false }], DT);
      expect(f.events).toContain('knockdown');
      const r = p[1];
      let air = 0;
      let landed = -1;
      for (let i = 0; i < 600 && landed < 0; i++) {
        const flying = !r.grounded;
        stepRider(r, NO_INPUT, DT);
        if (!r.grounded) air += DT;
        else if (flying && air > 0.5) landed = r.crashed;
        if (flying) expect(r.crashed).toBeGreaterThan(0);
      }
      over.push(`${before} m: ${air.toFixed(2)} s in the air, ${landed.toFixed(2)} s left lying, z ${(r.pos.z - lip).toFixed(0)} past`);
      expect(air, over.join('\n')).toBeGreaterThan(0.7);
      expect(landed, over.join('\n')).toBeGreaterThan(0.3);
    }
  });
});
