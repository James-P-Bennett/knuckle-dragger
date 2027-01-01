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
    expect(gapLine(race.standings, third)).toBe(`${(third.gap - second.gap).toFixed(1)} s behind ${second.member.name.split(' ')[0]}`);
    expect(gapLine(race.standings, first)).toBe(`${second.gap.toFixed(1)} s ahead of ${second.member.name.split(' ')[0]}`);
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
