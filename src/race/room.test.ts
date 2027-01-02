import { afterEach, describe, expect, it } from 'vitest';
import { BIG_MOUNTAIN } from '../course/big-mountain';
import { PODIUM, buildTerrain } from '../course/build';
import { FIRST_CHAIR } from '../course/first-chair';
import { setRails } from '../sim/rails';
import { Rider, createRider } from '../sim/rider';
import { RAILS, TERRAIN, height, loadCourse } from '../sim/terrain';
import { roomToFight } from './room';

function pairAt(z: number, lane = 0): [Rider, Rider] {
  const s = TERRAIN.centerSlope(z);
  const k = 24 / Math.hypot(s, 1);
  return [0, -1.15].map((dx) => {
    const r = createRider();
    const x = TERRAIN.centerX(z) + lane + dx;
    return Object.assign(r, { pos: { x, y: height(x, z), z }, vel: { x: s * k, y: 0, z: k }, yaw: Math.atan2(s, 1), grounded: true });
  }) as [Rider, Rider];
}

describe('room for a fight', () => {
  afterEach(() => {
    loadCourse(FIRST_CHAIR);
    setRails(RAILS);
  });

  it('is there on open snow, and not above a jump, a crevasse or the finish', () => {
    loadCourse(BIG_MOUNTAIN);
    setRails(RAILS);
    for (const z of [720, 800, 3420, 3600, 3800]) expect(roomToFight(...pairAt(z)), `z ${z}`).toBe(true);
    for (const z of [2420, 2500, 5340, 5440, 5700, 5800, 6360]) expect(roomToFight(...pairAt(z)), `z ${z}`).toBe(false);
  });

  it('can be asked about a spot further down, and leaves the riders alone', () => {
    loadCourse(BIG_MOUNTAIN);
    setRails(RAILS);
    const pair = pairAt(2340);
    const before = JSON.stringify(pair);
    expect(roomToFight(...pair)).toBe(true);
    expect(roomToFight(...pair, 5)).toBe(false);
    expect(JSON.stringify(pair)).toBe(before);
  });
});

describe('the podium', () => {
  it.each([FIRST_CHAIR, BIG_MOUNTAIN])('stands on clear snow past the finish of $name', (course) => {
    const t = buildTerrain(course);
    const p = t.podium!;
    expect(p.z).toBeGreaterThan(t.finishZ + 110);
    expect(p.steps.map((s) => s.place)).toEqual([1, 2, 3]);
    expect(p.steps[0].y).toBeGreaterThan(p.steps[1].y);
    expect(p.steps[1].y).toBeGreaterThan(p.steps[2].y);
    for (const s of [...t.trees, ...t.rocks, ...t.towers]) {
      const clear = Math.abs(s.x - p.x) > 9 || s.z < p.camera.z - 4 || s.z > p.z + PODIUM.depth + 4;
      expect(clear).toBe(true);
    }
    expect(p.camera.y).toBeGreaterThan(t.height(p.camera.x, p.camera.z) + 1);
  });
});
