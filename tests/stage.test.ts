// Staged scenes run on the game's own rules, so these catch a scene that a rule change has broken.
import { PerspectiveCamera } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { setRails } from '../src/sim/rails';
import { COURSES, RAILS, TERRAIN, loadCourse } from '../src/sim/terrain';
import { aimCamera, printShot, shotAt } from '../src/stage/camera';
import { Play } from '../src/stage/play';
import { SCENES } from '../src/stage/scenes';
import { COLD_OPEN } from '../src/stage/scenes/cold-open';

const load = (id: string) => {
  loadCourse(COURSES[id]);
  setRails(RAILS);
};

describe('every staged scene', () => {
  for (const s of Object.values(SCENES)) {
    it(`${s.id} plays to its end the same way twice`, () => {
      load(s.course);
      const end = () => {
        const p = new Play(s);
        while (!p.done) p.step();
        return JSON.stringify(p.actors.map((a) => a.sim));
      };
      expect(end()).toBe(end());
      expect(s.shots[0].at).toBe(0);
      expect(s.shots.map((q) => q.at)).toEqual(s.shots.map((q) => q.at).sort((a, b) => a - b));
      const camera = new PerspectiveCamera();
      const p = new Play(s);
      while (!p.done) {
        aimCamera(camera, shotAt(s.shots, p.time), p);
        expect([...camera.position, ...camera.quaternion].every(Number.isFinite)).toBe(true);
        for (let i = 0; i < 30; i++) p.step();
      }
      for (const q of s.shots) expect(printShot(q)).not.toMatch(/undefined|NaN/);
      for (const c of s.cues ?? []) expect(s.riders.some((r) => r.who === c.who)).toBe(true);
    });
  }
});

describe('the cold open', () => {
  beforeAll(() => load('big-mountain'));

  it('has one blocked punch, then Mabel sends Duke over the edge and lands on her feet', () => {
    const p = new Play(COLD_OPEN);
    const lip = TERRAIN.course.cliffs!.find((c) => c.drop === 12)!.edge[0].z;
    const mabel = p.actor('mabel').sim;
    const duke = p.actor('duke').sim;
    const seen: [string, number][] = [];
    let air = 0;
    let dukeAir = 0;
    let superMove = false;
    while (!p.done) {
      p.step();
      for (const e of p.duels[0].f.events) {
        seen.push([e, p.time]);
        if (e === 'knockdown') expect(mabel.pos.z).toBeLessThan(lip);
      }
      if (mabel.events.includes('super')) superMove = true;
      if (p.time < 4) expect(mabel.crashed).toBe(0);
      air = Math.max(air, mabel.airTime);
      if (duke.pos.z > lip) dukeAir = Math.max(dukeAir, duke.airTime);
    }
    const when = (e: string) => seen.find(([name]) => name === e)?.[1] ?? NaN;
    expect(when('block')).toBeCloseTo(COLD_OPEN.fights![0].blows[0].lands, 1);
    expect(when('knockdown')).toBeCloseTo(COLD_OPEN.fights![0].blows[1].lands, 1);
    expect(superMove).toBe(true);
    expect(air).toBeGreaterThan(1);
    expect(dukeAir).toBeGreaterThan(1);
  });
});
