import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CAST } from '../art/cast';
import { BIG_MOUNTAIN } from '../course/big-mountain';
import { FIRST_CHAIR } from '../course/first-chair';
import { NO_INPUT } from '../sim/rider';
import { setRails } from '../sim/rails';
import { RAILS, TERRAIN, loadCourse } from '../sim/terrain';
import { Race } from './race';

vi.setConfig({ testTimeout: 60000 });
// Set to true to print every fall and crash.
const REPORT = false;

describe('rivals on a course with crevasses', () => {
  beforeAll(() => {
    loadCourse(BIG_MOUNTAIN);
    setRails(RAILS);
  });
  afterAll(() => {
    loadCourse(FIRST_CHAIR);
    setRails(RAILS);
  });

  it('all get down, and hardly ever fall in', () => {
    let fell = 0;
    const notes: string[] = [];
    for (const [seed, skill] of [[1, 0.1], [2, 0.5], [3, 1]]) {
      const race = new Race({ entrants: CAST, player: null, mode: 'race', skill, closeness: 0, seed });
      for (let i = 0; i < 120 * 300 && race.phase !== 'done'; i++) {
        race.step(NO_INPUT, 1 / 120);
        for (const r of race.racers) {
          if (!r.sim.events.includes('fell') && !r.sim.events.includes('crash')) continue;
          const s = BIG_MOUNTAIN.sections[TERRAIN.sectionAt(r.sim.pos.z)];
          notes.push(`${r.sim.events.includes('fell') ? 'fell' : 'crash'} ${s.name} ${(r.sim.pos.z - s.z).toFixed(0)} x ${(r.sim.pos.x - TERRAIN.centerX(r.sim.pos.z)).toFixed(0)} ${r.sim.struck ? 'struck' : ''}`);
          if (r.sim.events.includes('fell')) fell++;
        }
      }
      if (REPORT) console.log(race.racers.map((r) => `${r.finishTime?.toFixed(0)}`).join(' '));
      for (const r of race.racers) expect(r.finishTime).not.toBeNull();
    }
    if (REPORT) console.log(notes.sort().join('\n'));
    expect(fell).toBeLessThan(3);
  });
});
