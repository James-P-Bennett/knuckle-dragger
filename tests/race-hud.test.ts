import { describe, expect, it } from 'vitest';
import { CAST } from '../src/art/cast';
import { clock, gapLine, ordinal } from '../src/race-hud';
import { lineup } from '../src/lineup';
import { Race } from '../src/race/race';
import { NO_INPUT, createRider } from '../src/sim/rider';

const EIGHT = CAST.slice(0, 8);

describe('race display', () => {
  it('writes times and places', () => {
    expect(clock(129.5)).toBe('2:09.50');
    expect(clock(59.999)).toBe('1:00.00');
    expect([1, 2, 3, 4, 8].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '8th']);
  });

  it('shows the gap to the rider just ahead, or to second place when leading', () => {
    const race = new Race({ entrants: EIGHT, player: 0, mode: 'race', skill: 0.5, closeness: 0.6, seed: 1, countdown: 0 });
    for (let i = 0; i < 120 * 10; i++) race.step(NO_INPUT, 1 / 120);
    const [first, second, third] = race.standings;
    expect(gapLine(race.standings, third)).toBe(`${(third.gap - second.gap).toFixed(1)} s behind ${second.member.name.split(' ')[0]}`);
    expect(gapLine(race.standings, first)).toBe(`${second.gap.toFixed(1)} s ahead of ${second.member.name.split(' ')[0]}`);
  });

  it('a trick event shows the gap in points', () => {
    const race = new Race({ entrants: EIGHT, player: 0, mode: 'tricks', skill: 0.5, closeness: 0.6, seed: 1, countdown: 0 });
    race.racers[2].sim.score.total = 3000;
    race.racers[0].sim.score.total = 1800;
    for (let i = 0; i < 2; i++) race.step(NO_INPUT, 1 / 120); // the first step only opens the gate
    expect(race.standings[0].index).toBe(2);
    expect(gapLine(race.standings, race.player!, 'tricks')).toBe(`1,200 points behind ${EIGHT[2].name.split(' ')[0]}`);
  });

  it('fills the gate from a bigger cast, always with the player in it', () => {
    const sat = new Set<number>();
    for (let seed = 0; seed < 60; seed++) {
      for (let player = 0; player < 9; player++) {
        const who = lineup(9, player, 8, seed);
        expect(who).toContain(player);
        expect(new Set(who).size).toBe(8);
      }
      for (let i = 0; i < 9; i++) if (!lineup(9, 0, 8, seed).includes(i)) sat.add(i);
    }
    expect([...sat].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(lineup(8, 3, 8, 5)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('a rider put back at a checkpoint in place is still the one being raced', () => {
    const race = new Race({ entrants: EIGHT, player: 0, mode: 'race', skill: 0.5, closeness: 0.6, seed: 1, countdown: 0 });
    race.step(NO_INPUT, 1 / 120);
    const me = race.player!.sim;
    Object.assign(me, createRider(), { pos: { ...me.pos, z: me.pos.z + 100 } });
    for (let i = 0; i < 240; i++) race.step(NO_INPUT, 1 / 120);
    expect(race.player!.place).toBe(1);
  });
});
