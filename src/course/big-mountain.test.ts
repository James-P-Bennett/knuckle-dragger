import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { setRails } from '../sim/rails';
import { createRider, setDown, stepRider } from '../sim/rider';
import { RAILS, TERRAIN, loadCourse, surfaceAt } from '../sim/terrain';
import { BIG_MOUNTAIN } from './big-mountain';
import { FIRST_CHAIR } from './first-chair';
import { pilot } from './pilot';

vi.setConfig({ testTimeout: 60000 });
// Set to true to print every jump.
const REPORT = false;

interface Air {
  lip: number;
  speed: number;
  time: number;
  far: number;
  high: number;
}

/** z from the start of a section, and its name, for reading a report against the section files. */
const where = (z: number): string => {
  const s = BIG_MOUNTAIN.sections[TERRAIN.sectionAt(z)];
  return `${s.name} ${(z - s.z).toFixed(0)}`;
};

/** Ride the whole course. With jump on, the rider crouches before each lip and lets go at it. */
function ride(jump: boolean, lane: (z: number) => number = () => 0, tuck = true): { airs: Air[]; time: number; fell: number; crashes: number; top: number; finished: boolean } {
  const r = createRider();
  const airs: Air[] = [];
  const notes: string[] = [];
  let open: Air | null = null;
  let fell = 0;
  let crashes = 0;
  let top = 0;
  while (!r.finished && r.time < 260) {
    const input = pilot(r, lane(r.pos.z), tuck);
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
    for (const e of r.events) if (e === 'crash' || e === 'fell' || e === 'rail') notes.push(`  ${e} at ${where(r.pos.z)}, ${(r.pos.x - TERRAIN.centerX(r.pos.z)).toFixed(0)} m off the line`);
    if (r.events.includes('crash')) crashes++;
  }
  if (REPORT) {
    console.log(`jump ${jump} tuck ${tuck}: ${r.time.toFixed(1)} s, top ${top.toFixed(0)} m/s, air ${airs.reduce((a, b) => a + b.time, 0).toFixed(1)} s, crashes ${crashes}, falls ${fell}`);
    for (const a of airs) console.log(`  lip ${where(a.lip)} at ${a.speed.toFixed(0)} m/s: ${a.time.toFixed(2)} s, ${a.far.toFixed(0)} m long, ${a.high.toFixed(0)} m above the snow`);
    console.log(notes.join('\n'));
  }
  return { airs, time: r.time, fell, crashes, top, finished: r.finished };
}

/** Down the middle, but over to each bridge in time for it. */
function safe(z: number): number {
  for (const d of BIG_MOUNTAIN.decks!) {
    const end = d.z + d.length;
    if (z > d.z - 110 && z < end + 260) return d.x * Math.min(1, (end + 260 - z) / 250);
  }
  return 0;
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

  it('has half a minute of air for a rider who jumps, and no crash down the middle', () => {
    const { airs, fell, crashes, finished } = ride(true);
    expect(finished).toBe(true);
    expect(fell + crashes).toBe(0);
    expect(Math.max(...airs.map((a) => a.time))).toBeGreaterThan(4);
    expect(airs.reduce((a, b) => a + b.time, 0)).toBeGreaterThan(30);
  });

  it('lets a rider who never jumps clear every gap, even without tucking', () => {
    for (const tuck of [true, false]) {
      const r = ride(false, undefined, tuck);
      expect(r.finished).toBe(true);
      expect(r.fell + r.crashes).toBe(0);
    }
  });

  it('carries a rider along the containers and the roofs of the scrap yard', () => {
    const yard = BIG_MOUNTAIN.sections.find((s) => s.name === 'Scrap Yard')!.z;
    for (const [from, to] of [[20, 177], [225, 370]]) {
      const ramp = TERRAIN.kickers.find((k) => k.z > yard + from && k.x > 10)!;
      const r = createRider();
      const x = TERRAIN.centerX(yard + from) + ramp.x;
      setDown(r, x, yard + from, 28);
      let low = Infinity;
      while (r.pos.z < yard + to && r.time < 20) {
        stepRider(r, pilot(r, ramp.x, false), 1 / 120);
        expect(r.events).not.toContain('crash');
        if (r.pos.z > ramp.z + ramp.length) low = Math.min(low, r.pos.y - TERRAIN.baseHeight(r.pos.x, r.pos.z));
      }
      expect(low).toBeGreaterThan(1.2);
    }
  });

  it('has a bridge over every gap', () => {
    const r = ride(false, safe);
    expect(r.finished).toBe(true);
    expect(r.fell + r.crashes).toBe(0);
  });
});
