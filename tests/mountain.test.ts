import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CAST } from '../src/art/cast';
import { BIG_MOUNTAIN } from '../src/course/big-mountain';
import { FIRST_CHAIR } from '../src/course/first-chair';
import { pilot } from '../src/course/pilot';
import { Race } from '../src/race/race';
import { FightEvent, NO_FIGHT_INPUT, locked, newFight, stepPair } from '../src/sim/fight';
import { setRails } from '../src/sim/rails';
import { NO_INPUT, Rider, RiderEvent, createRider } from '../src/sim/rider';
import { RAILS, centerX, height, loadCourse, surfaceAt } from '../src/sim/terrain';

vi.setConfig({ testTimeout: 60000 });
const DT = 1 / 120;
// Where Air Mail's crevasse, its 12 m cliff and its 20 m cliff are. Sections may move as the course grows.
const PIT = BIG_MOUNTAIN.gaps!.find((g) => g.depth === 38)!.path[0].z;
const [LOW, HIGH] = [12, 20].map((drop) => BIG_MOUNTAIN.cliffs!.filter((c) => c.drop === drop && c.edge[0].z < PIT + 400).at(-1)!.edge[0].z);

/** Two riders already locked together, side by side, and let go down the hill from here. */
function slidePair(lane: number, z: number, side: 1 | -1, seconds: number, speed = 17) {
  const pair = [0, -1.15 * side].map((off) => {
    const r = createRider();
    const x = centerX(z) + lane + off;
    r.pos = { x, y: height(x, z), z };
    r.vel = { x: 0, y: 0, z: speed };
    return r;
  }) as [Rider, Rider];
  const f = newFight();
  f.phase = 'ready';
  f.side = side;
  const seen: [RiderEvent[], RiderEvent[]] = [[], []];
  const fights: FightEvent[] = [];
  const putDown: string[] = []; // what was under each rider the moment they were set back
  const low = pair.map((r) => r.pos.y);
  const top = [...low];
  let leap = 0; // the furthest anyone moved up or down in one step beyond what their speed explains
  for (let t = 0; t < seconds; t += DT) {
    const before = pair.map((r) => ({ y: r.pos.y, vy: r.vel.y, pit: r.pit }));
    stepPair(f, pair, [NO_INPUT, NO_INPUT], [NO_FIGHT_INPUT, NO_FIGHT_INPUT], DT);
    fights.push(...f.events);
    pair.forEach((r, i) => {
      seen[i].push(...r.events);
      if (before[i].pit && !r.pit) putDown.push(`${surfaceAt(r.pos.x, r.pos.z)} ${r.pos.z > PIT + 15 ? 'past' : 'short'}`);
      low[i] = Math.min(low[i], r.pos.y);
      if (!before[i].pit) leap = Math.max(leap, Math.abs(r.pos.y - before[i].y) - Math.abs(before[i].vy) * DT);
    });
  }
  return { f, seen, fights, leap, putDown, dropped: top.map((y, i) => y - low[i]) };
}

describe('Big Mountain', () => {
  beforeAll(() => {
    loadCourse(BIG_MOUNTAIN);
    setRails(RAILS);
  });
  afterAll(() => {
    loadCourse(FIRST_CHAIR);
    setRails(RAILS);
  });

  it('a locked pair that slides into the crevasse breaks apart, and both fall', () => {
    for (const lane of [-26, 34]) {
      for (const side of [1, -1] as const) {
        const at = `lane ${lane} side ${side}`;
        const { f, seen, fights, leap, putDown } = slidePair(lane, PIT - 28, side, 6);
        expect(fights.filter((e) => e === 'split').length, at).toBe(1);
        expect(locked(f), at).toBe(false);
        for (const s of seen) expect(s.filter((e) => e === 'fell').length, at).toBe(1);
        expect(putDown, at).toEqual(['snow past', 'snow past']);
        expect(leap, at).toBeLessThan(1);
      }
    }
  });

  it('a locked pair that slides off a cliff breaks apart, and both drop', () => {
    for (const [lane, z] of [[-26, LOW - 16], [-27, HIGH - 16], [-30, HIGH - 16]]) {
      for (const side of [1, -1] as const) {
        const at = `z ${z} side ${side}`;
        const { f, seen, fights, leap, dropped } = slidePair(lane, z, side, 4);
        expect(fights, at).toContain('split');
        expect(locked(f), at).toBe(false);
        for (const d of dropped) expect(d, at).toBeGreaterThan(12);
        for (const s of seen) expect(s.includes('land') || s.includes('crash'), at).toBe(true);
        expect(leap, at).toBeLessThan(0.5);
      }
    }
  });

  it('a player who falls in during a race is put back past it and still gets down', () => {
    const race = new Race({ entrants: CAST, player: 0, mode: 'race', skill: 0.5, closeness: 0.6, seed: 5, countdown: 0 });
    const me = race.player!;
    let fell = 0;
    for (let t = 0; t < 300 && race.phase !== 'done'; t += DT) {
      const s = me.sim;
      // Crawl up to the edge, so there is no way across.
      const slow = s.pos.z > PIT - 110 && s.pos.z < PIT + 20 && fell === 0;
      race.step({ ...pilot(s, slow ? 11 : 0), tuck: !slow, brake: slow && Math.hypot(s.vel.x, s.vel.z) > 9 }, DT);
      if (s.events.includes('fell')) fell++;
    }
    expect(fell).toBe(1);
    expect(me.crashes).toBeGreaterThan(0);
    expect(race.phase).toBe('done');
    expect(me.finishTime).not.toBeNull();
  });
});
