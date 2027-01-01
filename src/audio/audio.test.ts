import { describe, expect, it } from 'vitest';
import { BANK } from './bank.gen';
import { SOUND_NAMES, isApproved, URLS, filesOf, pickTake } from './bank';
import { duckTarget, place, voiceWins } from './mixer';
import { RIDER_EVENTS, soundsFor } from './rider-sounds';
import { startGrind } from '../sim/grind';
import { setRails } from '../sim/rails';
import { NO_INPUT, createRider, type Rider, type RiderEvent } from '../sim/rider';
import { chainRate } from './events';
import { landPower, rideStateOf } from './from-rider';
import { moodTarget, moveToward, nextBar } from './music';
import { QUIET_WORLD, fogTone, worldMix } from './world';
import { LayerName, RideState, STILL, knockRate, rideMix } from './ride-mix';

const at = (s: Partial<RideState>) => rideMix({ ...STILL, ...s });
const g = (s: Partial<RideState>, n: LayerName) => at(s)[n].gain;

describe('riding sound', () => {
  it('is silent standing still', () => {
    for (const l of Object.values(at({}))) expect(l.gain).toBe(0);
  });
  it('gets louder and brighter with speed', () => {
    let gain = 0;
    let cutoff = 0;
    for (const speed of [3, 8, 15, 25, 40]) {
      const l = at({ speed })['packed-glide'];
      expect(l.gain).toBeGreaterThan(gain);
      expect(l.cutoff).toBeGreaterThan(cutoff);
      ({ gain, cutoff } = l);
    }
  });
  it('swaps glide for carve on edge and leans to that side', () => {
    expect(g({ speed: 20, edge: 0.9 }, 'packed-carve')).toBeGreaterThan(g({ speed: 20, edge: 0.9 }, 'packed-glide'));
    expect(g({ speed: 20 }, 'packed-carve')).toBe(0);
    expect(at({ speed: 20, edge: -0.9 })['packed-carve'].pan).toBeLessThan(0);
  });
  it('lets braking win over carving', () => {
    const s = { speed: 20, edge: 0.9, brake: 1 };
    expect(g(s, 'packed-skid')).toBeGreaterThan(g(s, 'packed-carve'));
  });
  it('plays only the snow being ridden and blends without a dip', () => {
    expect(g({ speed: 20, surface: { packed: 0, powder: 1, ice: 0 } }, 'packed-glide')).toBe(0);
    const half = { speed: 20, surface: { packed: 1, powder: 1, ice: 0 } };
    const full = g({ speed: 20 }, 'packed-glide');
    expect(g(half, 'packed-glide') ** 2).toBeCloseTo(full ** 2 / 2, 5);
  });
  it('tells boards and skis apart', () => {
    expect(g({ speed: 20, ride: 'skis' }, 'body-board')).toBe(0);
    expect(g({ speed: 20, ride: 'skis' }, 'body-ski')).toBeGreaterThan(0);
  });
  it('goes quiet on takeoff, then the air rushes back', () => {
    const lip = { speed: 30, grounded: false, airTime: 0.05 };
    const late = { ...lip, airTime: 2.5 };
    expect(g(lip, 'packed-glide')).toBe(0);
    expect(g(lip, 'wind-low')).toBeLessThan(g({ speed: 30 }, 'wind-low') * 0.4);
    expect(g(late, 'wind-high')).toBeGreaterThan(g({ speed: 30 }, 'wind-high'));
    expect(g(late, 'air-rush')).toBeGreaterThan(0.3);
  });
  it('has no snow sound or bumps on a rail', () => {
    expect(g({ speed: 20, rail: 'metal' }, 'packed-glide')).toBe(0);
    expect(g({ speed: 20, rail: 'metal' }, 'grind-metal')).toBeGreaterThan(0.3);
    expect(g({ speed: 20, rail: 'metal' }, 'grind-wood')).toBe(0);
    expect(knockRate({ ...STILL, speed: 20, rail: 'metal' })).toBe(0);
  });
});

describe('mixer math', () => {
  const ears = { pos: { x: 0, y: 0, z: 0 }, right: { x: -1, y: 0, z: 0 } };
  it('places sounds by the screen, not the world', () => {
    expect(place(ears, { x: -20, y: 0, z: 0 }).pan).toBeGreaterThan(0.5);
    expect(place(ears, { x: 20, y: 0, z: 0 }).pan).toBeLessThan(-0.5);
  });
  it('fades and dulls with distance', () => {
    const near = place(ears, { x: 0, y: 0, z: 10 });
    const far = place(ears, { x: 0, y: 0, z: 90 });
    expect(far.gain).toBeLessThan(near.gain);
    expect(far.cutoff).toBeLessThan(near.cutoff);
    expect(place(ears, { x: 0, y: 0, z: 500 }).gain).toBe(0);
  });
  it('takes the deepest duck and lets go after', () => {
    const d = (music: number, until: number) => ({ levels: { music }, until, attack: 0, release: 0 });
    expect(duckTarget('music', [d(0.5, 2), d(0.3, 1)], 0)).toBe(0.3);
    expect(duckTarget('music', [d(0.5, 2), d(0.3, 1)], 1.5)).toBe(0.5);
    expect(duckTarget('effects', [d(0.5, 2)], 0)).toBe(1);
    expect(duckTarget('music', [d(0.5, 2)], 3)).toBe(1);
  });
});

describe('sound files', () => {
  it('lets only the approved sounds into the game', () => {
    expect(SOUND_NAMES.filter(isApproved).sort()).toEqual(
      ['bleep', 'spin', 'super', 'ui-back', 'ui-move', 'ui-no', 'ui-pick', 'ui-start', 'ui-tab', 'unlock']);
  });
  it('has a file for every take', () => {
    for (const n of SOUND_NAMES) for (const f of filesOf(n)) expect(URLS[f], f).toBeTruthy();
    expect(SOUND_NAMES.length).toBe(Object.keys(BANK).length);
  });
  it('never repeats the last take', () => {
    for (let last = 0; last < 4; last++) for (let r = 0; r < 1; r += 0.01) expect(pickTake(4, last, r)).not.toBe(last);
  });
});

describe('events, world and music rules', () => {
  it('climbs with a chain and stays in tune', () => {
    for (let i = 1; i < 11; i++) expect(chainRate(i)).toBeGreaterThan(chainRate(i - 1));
    expect(chainRate(5)).toBeCloseTo(2);
    expect(chainRate(999)).toBe(chainRate(10));
  });
  it('lands harder after more air', () => {
    expect(landPower(0.05)).toBe(0);
    expect(landPower(2)).toBeGreaterThan(landPower(1));
    expect(landPower(5)).toBe(1);
  });
  it('closes the world down in fog', () => {
    const open = { ...QUIET_WORLD, trees: 1, crowd: 1 };
    const fog = { ...open, fog: 1 };
    expect(worldMix(fog).trees).toBeLessThan(worldMix(open).trees * 0.3);
    expect(worldMix(fog).fog).toBe(1);
    expect(fogTone(1)).toBeLessThan(1000);
    expect(fogTone(0)).toBe(20000);
  });
  it('changes music on bar lines only', () => {
    expect(nextBar(10, 2, 10.1)).toBe(12);
    expect(nextBar(10, 2, 12)).toBe(12);
    expect(nextBar(10, 2, 9)).toBe(10);
  });
  it('builds slowly toward a good run', () => {
    const target = moodTarget({ speed: 1, combo: 1 });
    expect(target).toBe(1);
    expect(moveToward(0, target, 1)).toBeLessThan(0.2);
    expect(moveToward(1, 0, 1)).toBeLessThan(1);
  });
});

describe('simulation events', () => {
  const rider = (...events: RiderEvent[]): Rider => ({ ...createRider(), events });
  it('gives every event a sound, except leaving the snow and falling in, which is silent for now', () => {
    for (const e of RIDER_EVENTS) expect(soundsFor(rider(e)).length, e).toBe(e === 'air' || e === 'fell' ? 0 : 1);
  });
  it('raises the tick with the multiplier', () => {
    const r = rider('trick');
    const steps = [1, 2, 5].map((mult) => soundsFor({ ...r, score: { ...r.score, mult } })[0].step);
    expect(steps).toEqual([0, 1, 4]);
  });
  it('does not land on snow when catching a rail', () => {
    expect(soundsFor(rider('land', 'rail')).map((s) => s.name)).toEqual(['rail']);
  });
  it('keeps the meter quiet in a crash', () => {
    expect(soundsFor(rider('crash', 'lost', 'unlit')).map((s) => s.name)).toEqual(['crash', 'chainLost']);
  });
  it('hears a grind, not the wind of a jump, on a real rail', () => {
    setRails([{ kind: 'log', radius: 0.3, points: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 50 }] }]);
    const r = { ...createRider(), grounded: false, airTime: 2, vel: { x: 0, y: 0, z: 20 } };
    r.rail = startGrind(0, 5, 1, 20, { x: 0, y: 0, z: 0 }, 0, false, 0);
    const s = rideStateOf(r, NO_INPUT, 'board');
    expect(s).toMatchObject({ rail: 'wood', grounded: true, airTime: 0 });
    expect(rideMix(s)['grind-wood'].gain).toBeGreaterThan(0.3);
    expect(rideMix(s)['air-rush'].gain).toBe(0);
  });
  it('lets only a more urgent line cut in', () => {
    expect([voiceWins(0, undefined), voiceWins(2, 1), voiceWins(1, 1), voiceWins(0, 1)]).toEqual([true, true, false, false]);
  });
});
