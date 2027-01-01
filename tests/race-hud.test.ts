import { describe, expect, it } from 'vitest';
import { CAST } from '../src/art/cast';
import { clock, gapLine, ordinal } from '../src/race-hud';
import { Race } from '../src/race/race';
import { NO_INPUT, createRider } from '../src/sim/rider';

describe('race display', () => {
  it('writes times and places', () => {
    expect(clock(129.5)).toBe('2:09.50');
    expect(clock(59.999)).toBe('1:00.00');
    expect([1, 2, 3, 4, 8].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '8th']);
  });

  it('shows the gap to the rider just ahead, or to second place when leading', () => {
    const race = new Race({ entrants: CAST, player: 0, mode: 'race', skill: 0.5, closeness: 0.6, seed: 1, countdown: 0 });
    for (let i = 0; i < 120 * 10; i++) race.step(NO_INPUT, 1 / 120);
    const [first, second, third] = race.standings;
    expect([first.place, second.place, third.place]).toEqual([1, 2, 3]);
    Object.assign(second, { gap: 1.2 });
    Object.assign(third, { gap: 1.6 });
    expect(gapLine(race.standings, third)).toBe(`0.4 s behind ${second.member.name.split(' ')[0]}`);
    expect(gapLine(race.standings, first)).toBe(`1.2 s ahead of ${second.member.name.split(' ')[0]}`);
  });

  it('calls a dead heat what it is', () => {
    const race = new Race({ entrants: CAST, player: 0, mode: 'race', skill: 0.5, closeness: 0.6, seed: 1, countdown: 0 });
    const [first, second] = race.standings;
    first.gap = 0;
    second.gap = 0.04;
    first.place = 1;
    expect(gapLine(race.standings, first)).toBe(`Neck and neck with ${second.member.name.split(' ')[0]}`);
  });

  it('a trick event shows the gap in points', () => {
    const race = new Race({ entrants: CAST, player: 0, mode: 'tricks', skill: 0.5, closeness: 0.6, seed: 1, countdown: 0 });
    race.racers[2].sim.score.total = 3000;
    race.racers[0].sim.score.total = 1800;
    for (let i = 0; i < 2; i++) race.step(NO_INPUT, 1 / 120); // the first step only opens the gate
    expect(race.standings[0].index).toBe(2);
    expect(gapLine(race.standings, race.player!, 'tricks')).toBe(`1,200 points behind ${race.racers[2].member.name.split(' ')[0]}`);
  });

  it('a rider put back at a checkpoint in place is still the one being raced', () => {
    const race = new Race({ entrants: CAST, player: 0, mode: 'race', skill: 0.5, closeness: 0.6, seed: 1, countdown: 0 });
    race.step(NO_INPUT, 1 / 120);
    const me = race.player!.sim;
    Object.assign(me, createRider(), { pos: { ...me.pos, z: me.pos.z + 100 } });
    for (let i = 0; i < 240; i++) race.step(NO_INPUT, 1 / 120);
    expect(race.player!.place).toBe(1);
  });
});
