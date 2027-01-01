import { describe, expect, it, vi } from 'vitest';
import { CAST } from '../art/cast';
import { pilot } from '../course/pilot';
import { NO_INPUT } from '../sim/rider';
import { TERRAIN } from '../sim/terrain';
import { Race, RaceEvent, RaceSetup } from './race';

const DT = 1 / 120;
// Whole races take a while on a busy machine.
vi.setConfig({ testTimeout: 60000 });
// Set to true to print a results table for each event.
const REPORT = false;
// The numbers below were measured with this field, so it stays the same when the cast grows.
const EIGHT = CAST.slice(0, 8);
const base: RaceSetup = { entrants: EIGHT, player: null, mode: 'race', skill: 0.6, closeness: 0.6, seed: 1 };

interface Run {
  race: Race;
  seen: RaceEvent[];
  tricks: number[];
  rails: number[];
}

/** Run an event to the end. tuck is the share of the time the stand in player holds the tuck key. */
function full(setup: RaceSetup, tuck = 1): Run {
  const race = new Race(setup);
  const seen: RaceEvent[] = [];
  const tricks = race.racers.map(() => 0);
  const rails = race.racers.map(() => 0);
  while (race.phase !== 'done' && race.time < 320) {
    race.step(race.player ? pilot(race.player.sim, 0, (race.time % 4) / 4 < tuck) : NO_INPUT, DT);
    seen.push(...race.events);
    for (const r of race.racers) {
      for (const e of r.sim.events) {
        if (e === 'trick') tricks[r.index]++;
        if (e === 'rail') rails[r.index]++;
      }
    }
  }
  if (REPORT) {
    console.log(`== ${setup.mode} skill ${setup.skill} seed ${setup.seed} bumps ${seen.filter((e) => e.type === 'bump').length}`);
    for (const r of race.results()) console.log(`${r.place} ${r.member.id} t ${r.time?.toFixed(1)} score ${r.score} crashes ${r.crashes} tricks ${tricks[r.index]} rails ${rails[r.index]}`);
  }
  return { race, seen, tricks, rails };
}

/** Start a race and run it to the given time. */
function started(time: number, setup: Partial<RaceSetup> = {}): Race {
  const race = new Race({ ...base, countdown: 0.1, ...setup });
  while (race.time < time) race.step(NO_INPUT, DT);
  return race;
}

const index = (id: string): number => EIGHT.findIndex((c) => c.id === id);

describe('a roster larger than the gate', () => {
  const roster = [...CAST, { ...CAST[0], id: 'ninth' }, { ...CAST[1], id: 'tenth' }];
  const field = (player: number | null, seed: number): string[] => new Race({ ...base, entrants: roster, player, seed }).racers.map((r) => r.member.id);

  it('always fits the player and fills the rest by seed', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      for (const player of [0, 5, roster.length - 1]) {
        const race = new Race({ ...base, entrants: roster, player, seed });
        expect(race.player!.member).toBe(roster[player]);
        expect(race.racers.filter((r) => r.isPlayer)).toHaveLength(1);
        expect(new Set(race.racers.map((r) => r.member.id)).size).toBe(8);
        expect(new Set(race.racers.map((r) => r.sim.pos.x)).size).toBe(8);
        race.racers.forEach((r, i) => {
          expect(r.index).toBe(i);
          expect(roster[r.entrant]).toBe(r.member);
        });
        roster.forEach((m, i) => expect(race.racerFor(i)?.member ?? m).toBe(m));
        expect(roster.filter((_, i) => race.racerFor(i) === null)).toHaveLength(roster.length - 8);
      }
      field(0, seed).forEach((id) => seen.add(id));
    }
    expect(seen.size).toBe(roster.length);
    expect(field(0, 4)).toEqual(field(0, 4));
  });

  it('finishes a race with the last rider on the roster as the player', () => {
    const { race } = full({ ...base, entrants: roster, player: roster.length - 1 });
    expect(race.results().filter((r) => r.isPlayer).map((r) => r.member.id)).toEqual(['tenth']);
    expect(race.results()).toHaveLength(8);
  });
});

describe('a race', () => {
  const runs = [1, 2, 3, 4, 5].map((seed) => full({ ...base, seed }));

  it('brings all eight riders from countdown to results', () => {
    for (const { race, seen } of runs) {
      expect(race.phase).toBe('done');
      const res = race.results();
      expect(res.every((r) => r.time !== null && r.time > 115 && r.time < 190)).toBe(true);
      expect(res.map((r) => r.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      for (let i = 1; i < 8; i++) expect(res[i].time!).toBeGreaterThanOrEqual(res[i - 1].time!);
      expect(seen.filter((e) => e.type === 'count').map((e) => (e.type === 'count' ? e.left : 0))).toEqual([3, 2, 1]);
      expect(seen.filter((e) => e.type === 'go').length).toBe(1);
      expect(seen.filter((e) => e.type === 'finish').length).toBe(8);
      expect(seen.filter((e) => e.type === 'checkpoint').length).toBe(8 * TERRAIN.checkpoints.length);
    }
  });

  it('is clean riding: fewer than two crashes each on average', () => {
    for (const { race } of runs) expect(race.racers.reduce((n, r) => n + r.crashes, 0)).toBeLessThan(16);
  });

  it('never sends a rival back up the hill', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const race = started(0, { player: 0, seed, skill: 0.75 });
      const far = race.racers.map(() => 0);
      while (race.phase !== 'done' && race.time < 200) {
        race.step(pilot(race.player!.sim), DT);
        for (const r of race.racers) {
          if (r.finishTime !== null) continue;
          far[r.index] = Math.max(far[r.index], r.sim.pos.z);
          // Checked by hand, since calling expect on every step is slow. A bounce off a tree is fine.
          if (far[r.index] - r.sim.pos.z > 15) throw new Error(`${r.member.id} went uphill at ${Math.round(r.sim.pos.z)}, seed ${seed}`);
        }
      }
    }
  });

  it('does not always have the same winner', () => {
    expect(new Set(runs.map(({ race }) => race.standings[0].member.id)).size).toBeGreaterThan(1);
  });

  it('shows who the riders are: Mabel outscores Vadim and rides more rails', () => {
    const sum = (f: (r: Run) => number): number => runs.reduce((n, r) => n + f(r), 0);
    const mabel = index('mabel');
    const vadim = index('vadim');
    expect(sum((r) => r.race.racers[mabel].sim.score.total)).toBeGreaterThan(3 * sum((r) => r.race.racers[vadim].sim.score.total));
    expect(sum((r) => r.rails[mabel])).toBeGreaterThan(sum((r) => r.rails[vadim]));
  });

  it('runs the same way twice from the same seed', () => {
    expect(full({ ...base, seed: 1 }).race.results()).toEqual(runs[0].race.results());
  });
});

describe('the field', () => {
  const winner = (setup: Partial<RaceSetup>, tuck: number): { place: number; best: number } => {
    const { race } = full({ ...base, player: 0, closeness: 0, ...setup }, tuck);
    const rivals = race.results().filter((r) => !r.isPlayer);
    return { place: race.player!.place, best: rivals[0].time! };
  };

  it('gets faster with skill', () => {
    expect(winner({ skill: 1 }, 1).best).toBeLessThan(winner({ skill: 0.1 }, 1).best - 12);
  });

  it('is beaten by solid riding on easy and can beat it on hard', () => {
    expect(winner({ skill: 0.1 }, 1).place).toBe(1);
    // The stand in holds the tuck key all the way down, which is close to perfect riding.
    const places = [1, 2, 3, 4].map((seed) => winner({ skill: 1, seed }, 1).place);
    expect(Math.max(...places)).toBeGreaterThan(1);
  });

  it('waits a little for a slow player when asked to stay close', () => {
    expect(winner({ closeness: 0.8 }, 0.3).best).toBeGreaterThan(winner({ closeness: 0 }, 0.3).best + 2);
  });
});

describe('a trick event', () => {
  it('ranks by score, not by time', () => {
    const { race } = full({ ...base, mode: 'tricks' });
    const res = race.results();
    for (let i = 1; i < 8; i++) expect(res[i].score).toBeLessThanOrEqual(res[i - 1].score);
    expect(res[0].score).toBeGreaterThan(10000);
  });
});

describe('contact', () => {
  it('pushes two riders apart and reports the bump', () => {
    const race = started(5);
    const [a, b] = race.racers;
    b.sim.pos = { ...a.sim.pos, x: a.sim.pos.x + 0.7 };
    a.sim.vel = { x: 5, y: a.sim.vel.y, z: 15 };
    b.sim.vel = { x: -1, y: a.sim.vel.y, z: 15 };
    a.sim.grounded = b.sim.grounded = true;
    race.step(NO_INPUT, DT);
    expect(race.events.some((e) => e.type === 'bump' && e.a === 0 && e.b === 1 && e.force > 3)).toBe(true);
    expect(b.sim.pos.x - a.sim.pos.x).toBeGreaterThan(1);
    expect(a.sim.vel.x).toBeLessThan(b.sim.vel.x + 0.01);
  });

  it('locks a pair, slides them as one, and lets them go', () => {
    const race = started(6);
    const [a, b] = race.racers;
    b.sim.pos = { x: a.sim.pos.x + 2, y: a.sim.pos.y, z: a.sim.pos.z };
    expect(race.lock(0, 1)).toBe(true);
    expect(race.lock(1, 2)).toBe(false);
    for (let i = 0; i < 120; i++) race.step(NO_INPUT, DT);
    expect(a.partner).toBe(1);
    expect(Math.hypot(a.sim.pos.x - b.sim.pos.x, a.sim.pos.z - b.sim.pos.z)).toBeLessThan(1.6);
    expect(a.sim.vel.z).toBeCloseTo(b.sim.vel.z, 3);
    expect(a.sim.vel.z).toBeGreaterThan(5);
    race.unlock(1);
    expect(a.partner).toBe(null);
    expect(b.partner).toBe(null);
  });

  it('breaks the pair when one of them goes down, and the loser gets up and finishes', () => {
    const race = started(6);
    race.racers[1].sim.pos = { ...race.racers[0].sim.pos, x: race.racers[0].sim.pos.x + 1 };
    race.lock(0, 1);
    race.knockDown(1);
    expect(race.racers[0].partner).toBe(null);
    expect(race.racers[1].sim.crashed).toBeGreaterThan(0);
    const before = race.racers[0].sim.vel.z;
    race.boost(0, 6);
    expect(race.racers[0].sim.vel.z).toBeGreaterThan(before + 4);
    expect(race.settle()).toBe(true);
    expect(race.racers[1].finishTime).not.toBe(null);
  });
});
