import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CAST } from '../art/cast';
import { BIG_MOUNTAIN } from '../course/big-mountain';
import { FIRST_CHAIR } from '../course/first-chair';
import { NO_INPUT } from '../sim/rider';
import { setRails } from '../sim/rails';
import { RAILS, loadCourse } from '../sim/terrain';
import { Race } from './race';

vi.setConfig({ testTimeout: 60000 });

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
    for (const [seed, skill] of [[1, 0.1], [2, 0.5], [3, 1]]) {
      const race = new Race({ entrants: CAST, player: null, mode: 'race', skill, closeness: 0, seed });
      for (let i = 0; i < 120 * 150 && race.phase !== 'done'; i++) {
        race.step(NO_INPUT, 1 / 120);
        for (const r of race.racers) {
          if (r.sim.events.includes('fell')) fell++;
        }
      }
      for (const r of race.racers) expect(r.finishTime).not.toBeNull();
    }
    expect(fell).toBeLessThan(3);
  });
});
