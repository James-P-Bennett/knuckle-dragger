import { afterAll, describe, expect, it } from 'vitest';
import { BIG_MOUNTAIN } from '../course/big-mountain';
import { FIRST_CHAIR } from '../course/first-chair';
import { pilot } from '../course/pilot';
import { createRider, stepRider } from '../sim/rider';
import { TERRAIN, loadCourse } from '../sim/terrain';
import { CRATE, CrateField } from './crates';

const DT = 1 / 120;
const rows = (): { z: number; x: number; up?: number }[] => TERRAIN.course.crates!.filter((c) => c.up === undefined);

afterAll(() => void loadCourse(FIRST_CHAIR));

describe.each([FIRST_CHAIR, BIG_MOUNTAIN])('crates on $name', (course) => {
  it('has one row in every section, on open snow', () => {
    loadCourse(course);
    expect(rows().map((r) => TERRAIN.sectionAt(r.z))).toEqual(course.sections.map((_, i) => i));
    for (const c of TERRAIN.crates) {
      expect(Math.abs(c.x - TERRAIN.centerX(c.z)), `crate at ${c.z}`).toBeLessThan(TERRAIN.halfWidth(c.z) - 1);
      if (course.crates![c.row].up !== undefined) continue;
      expect(TERRAIN.surfaceAt(c.x, c.z), `crate at ${c.z}`).toBe('snow');
      for (const s of TERRAIN.solidsNear(c.z)) expect(Math.hypot(s.x - c.x, s.z - c.z), `crate at ${c.z}`).toBeGreaterThan(s.radius + 2);
    }
  });

  it('has no row close before a lip', () => {
    loadCourse(course);
    for (const r of rows()) {
      const lips = [...course.kickers.map((k) => k.z + k.length), ...(course.cliffs ?? []).flatMap((c) => c.edge.map((p) => p.z))];
      for (const lip of lips) if (lip > r.z) expect(lip - r.z, `row at ${r.z}`).toBeGreaterThan(100);
    }
  });

  it('hangs the single ones where a rider off the ramp passes, jumping or not', () => {
    loadCourse(course);
    course.crates!.forEach((c, row) => {
      if (c.up === undefined) return;
      const spot = TERRAIN.crates.findIndex((s) => s.row === row);
      const ramp = course.kickers.filter((k) => k.z < c.z && Math.abs(k.x - c.x) < 2).sort((a, b) => b.z - a.z)[0];
      const lip = ramp.z + ramp.length;
      for (const jump of [false, true]) {
        const field = new CrateField(TERRAIN.crates);
        const r = createRider();
        const z = ramp.z - 50;
        const x = TERRAIN.centerX(z) + ramp.x;
        r.pos = { x, y: TERRAIN.height(x, z), z };
        r.vel = { x: TERRAIN.centerSlope(z) * 42, y: 0, z: 42 };
        let got = -1;
        for (let t = 0; t < 3; t += DT) {
          stepRider(r, { ...pilot(r, ramp.x), jump: jump && r.pos.z > lip - 25 && r.pos.z < lip - 2 }, DT);
          for (const g of field.step([r], DT, () => true)) got = g.crate;
        }
        expect(got, `crate at ${c.z}, jump ${jump}`).toBe(spot);
      }
    });
  });
});

describe('crate field', () => {
  const spots = [{ x: 0, y: 1, z: 10, floor: 0, row: 0 }, { x: 3.2, y: 1, z: 10, floor: 0, row: 0 }];
  const at = (x: number, z: number): { pos: { x: number; y: number; z: number } } => ({ pos: { x, y: 0, z } });

  it('gives a crate to one rider, and brings it back', () => {
    const f = new CrateField(spots);
    f.step([at(0, 9.5), at(0.2, 9.5)], DT, () => true);
    expect(f.step([at(0, 10.1), at(0.2, 10.1)], DT, () => true)).toEqual([{ who: 0, crate: 0 }]);
    expect(f.open[0]).toBe(CRATE.back);
    for (let t = 0; t < CRATE.back + 0.1; t += DT) f.step([], DT, () => true);
    expect(f.open[0]).toBe(0);
  });

  it('leaves it whole for a rider whose hands are full', () => {
    const f = new CrateField(spots);
    f.step([at(3, 9.5)], DT, () => true);
    expect(f.step([at(3, 10.1)], DT, () => false)).toEqual([]);
    expect(f.open).toEqual([0, 0]);
  });
});
