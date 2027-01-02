import { describe, expect, it } from 'vitest';
import { newFight } from '../sim/fight';
import { createRider } from '../sim/rider';
import { TERRAIN, height } from '../sim/terrain';
import { Temper, habitsOf, untilEdge } from './temper';

const ramp = TERRAIN.kickers[0];
const lip = ramp.z + ramp.length;

/** A rider so many seconds above the first lip, or so many meters over the snow past it. */
function rider(before: number, up = 0) {
  const r = createRider();
  const z = lip - before * 20;
  const x = TERRAIN.centerX(z) + ramp.x;
  return Object.assign(r, { pos: { x, y: height(x, z) + up, z }, vel: { x: 0, y: up ? -8 : 0, z: 20 }, grounded: up === 0 });
}

describe('a fight that comes to a lip', () => {
  const temper = (leaps: number, hangs: number) => new Temper({ ...habitsOf('tori'), leaps, hangs }, 1, 0.5);
  const fight = (off = 0) => Object.assign(newFight(), { phase: 'ready', off });

  it('knows how long the snow lasts', () => {
    expect(untilEdge(rider(0.5))).toBeCloseTo(0.5, 1);
    const beside = rider(0.5);
    beside.pos.x += ramp.halfWidth + 3;
    expect(untilEdge(beside)).toBeGreaterThan(1);
  });

  it('is left before the edge by the careful and taken along by the bold', () => {
    expect(temper(0, 0).fists(fight(), 0, rider(2)).bail).toBe(false);
    expect(temper(0, 0).fists(fight(), 0, rider(0.5)).bail).toBe(true);
    expect(temper(1, 0).fists(fight(), 0, rider(0.5)).bail).toBe(false);
  });

  it('is let go just above the snow, except by those who never let go', () => {
    expect(temper(1, 0).fists(fight(1), 0, rider(-1, 30)).bail).toBe(false);
    expect(temper(1, 0).fists(fight(1), 0, rider(-1, 2)).bail).toBe(true);
    expect(temper(1, 1).fists(fight(1), 0, rider(-1, 2)).bail).toBe(false);
  });
});
