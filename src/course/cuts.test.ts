import { describe, expect, it } from 'vitest';
import { buildTerrain } from './build';
import { FIRST_CHAIR } from './first-chair';
import type { Course } from './format';
import { createRider, stepRider } from '../sim/rider';
import { setRails } from '../sim/rails';
import { RAILS, TERRAIN, loadCourse } from '../sim/terrain';
import { pilot } from './pilot';

const plain: Course = { ...FIRST_CHAIR, line: [{ z: 0, x: 0 }, { z: 6000, x: 0 }], kickers: [], rails: [], stands: [], rocks: [], lifts: [] };
const base = buildTerrain(plain);
const cut: Course = {
  ...plain,
  cliffs: [{ edge: [{ x: -15, z: 2600 }, { x: 15, z: 2600 }], drop: 30, around: 90 }],
  gaps: [
    { path: [{ x: -40, z: 2200, width: 14 }, { x: 40, z: 2200, width: 14 }], depth: 35, ragged: 0.8 },
    { path: [{ x: 9, z: 2000, width: 0 }, { x: 9, z: 2040, width: 10 }, { x: 12, z: 2100, width: 10 }, { x: 14, z: 2140, width: 0 }], depth: 25 },
  ],
  decks: [{ x: 10, z: 2190, halfWidth: 3, length: 20, rise: 0 }],
  ice: [{ x: 0, z: 2400, halfWidth: 5, length: 30 }],
  edges: [
    { on: 'gap', index: 1, side: -1, from: 0.25, to: 0.8, natural: 'ice' },
    { on: 'cliff', index: 0, fromX: -12, toX: 12, natural: 'rock' },
  ],
};
const t = buildTerrain(cut);

describe('cliffs and crevasses', () => {
  it('lower the snow by what they say, and leave the rest alone', () => {
    expect(t.height(0, 1900)).toBeCloseTo(base.height(0, 1900), 6);
    expect(base.height(0, 2300) - t.height(0, 2300)).toBeCloseTo(0, 6);
    expect(base.height(0, 2200) - t.height(0, 2200)).toBeCloseTo(35, 3);
    expect(base.height(0, 2602) - t.height(0, 2602)).toBeCloseTo(30, 3);
    expect(t.height(0, 2599)).toBeCloseTo(base.height(0, 2599), 6);
    // Off to the side the same drop is a slope without a wall in it.
    for (let z = 2590; z < 2700; z += 0.5) expect(Math.abs(t.height(26, z + 0.5) - t.height(26, z))).toBeLessThan(0.6);
    expect(base.height(26, 2720) - t.height(26, 2720)).toBeCloseTo(30, 3);
  });

  it('say what a rider is on', () => {
    expect([t.surfaceAt(0, 1900), t.surfaceAt(0, 2200), t.surfaceAt(0, 2410), t.surfaceAt(0, 2600.4)]).toEqual(['snow', 'gap', 'ice', 'rock']);
  });

  it('carry a rider over a bridge and let one pass below it', () => {
    const top = t.height(10, 2200);
    expect(top).toBeCloseTo(base.height(10, 2200), 0);
    expect(t.height(10, 2200, top)).toBe(top);
    expect(t.height(10, 2200, top - 20)).toBeLessThan(top - 30);
    expect(t.normal(10, 2200, top).y).toBeGreaterThan(0.8);
    expect([t.surfaceAt(10, 2200), t.surfaceAt(10, 2200, top), t.surfaceAt(10, 2200, top - 20)]).toEqual(['snow', 'snow', 'gap']);
  });

  it('keep the slope sensible right at an edge', () => {
    for (const z of [2599.5, 2601, 2192, 2208]) expect(t.normal(0, z).y).toBeGreaterThan(0.8);
  });

  it('know a clear spot for a rider who fell in, past it or beside it', () => {
    const across = t.rescueAt(0, 2200);
    expect(across.z).toBeGreaterThan(2206);
    expect(across.z).toBeLessThan(2220);
    expect(across.x).toBeCloseTo(0, 6);
    const along = t.rescueAt(10, 2050); // this one runs 100 m down the hill, so step out sideways
    expect(along.z).toBeLessThan(2070);
    for (const s of [across, along]) for (let a = 0; a <= 8; a++) expect(t.surfaceAt(s.x, s.z + a)).toBe('snow');
  });

  it('keep trees and rocks away from the drops', () => {
    for (const s of [...t.trees, ...t.rocks]) expect(t.surfaceAt(s.x, s.z)).toBe('snow');
  });

  it('put natural edges on the lip, where a rider can catch and ride them', () => {
    const [rim, lip] = t.rails;
    expect([rim.natural, lip.natural]).toEqual(['ice', 'rock']);
    for (const rail of t.rails) {
      for (const p of rail.points) {
        expect(t.surfaceAt(p.x, p.z)).not.toBe('gap');
        expect(p.y - base.height(p.x, p.z)).toBeGreaterThan(-0.5);
      }
    }
    loadCourse(cut);
    setRails(RAILS);
    try {
      const r = createRider();
      const [a, b] = TERRAIN.rails[0].points;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      r.pos = { x: a.x - Math.sin(yaw) * 6, y: 0, z: a.z - Math.cos(yaw) * 6 };
      r.pos.y = TERRAIN.height(r.pos.x, r.pos.z);
      r.yaw = yaw;
      r.vel = { x: Math.sin(yaw) * 20, y: 0, z: Math.cos(yaw) * 20 };
      let meters = 0;
      for (let i = 0; i < 360; i++) {
        stepRider(r, { ...pilot(r), steer: r.rail ? -Math.sign(r.rail.balance) * 0.7 : 0 }, 1 / 120);
        if (r.rail) meters = Math.max(meters, r.rail.meters);
      }
      expect(meters).toBeGreaterThan(40);
    } finally {
      loadCourse(FIRST_CHAIR);
      setRails(RAILS);
    }
  });
});
