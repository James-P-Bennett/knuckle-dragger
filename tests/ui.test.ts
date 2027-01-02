import { describe, expect, it } from 'vitest';
import { type Callout, CalloutQueue } from '../src/ui/callouts';
import { Coach, LESSONS, type Scene } from '../src/ui/help';
import { ITEM_NAMES, ROLL, rollAt } from '../src/ui/items';
import { balloon } from '../src/ui/panel';
import { cutEdge } from '../src/ui/paper';
import { lettering } from '../src/ui/select';

const call = (word: string, rank: Callout['rank'], seconds = 1): Callout => ({ word, rank, seconds });
const SNOW: Scene = { grounded: true, air: 0, tiny: false, rail: false, lit: false, holding: false, speed: 15, down: false, riding: 1, item: false, fight: false };
const AIR: Scene = { ...SNOW, grounded: false, air: 0.5 };
const run = (c: Coach, s: Scene, seconds: number): void => {
  for (let t = 0; t < seconds; t += 0.05) c.step(s, 0.05);
};

describe('callouts', () => {
  it('a bigger moment takes over at once and a smaller one waits its turn', () => {
    const q = new CalloutQueue();
    q.push(call('perfect', 1));
    expect(q.push(call('wipeout', 3))).toBe(true);
    q.step(0.5);
    expect(q.push(call('paid', 2))).toBe(false);
    expect(q.now?.word).toBe('wipeout');
    expect(q.step(0.6)).toBe(true);
    expect(q.now?.word).toBe('paid');
  });

  it('old news is dropped', () => {
    const q = new CalloutQueue();
    q.push(call('wipeout', 3, 3));
    q.push(call('perfect', 1));
    for (let i = 0; i < 31; i++) q.step(0.1);
    expect(q.now).toBe(null);
  });
});

describe('the coach', () => {
  it('teaches steering first and stops once it has been used', () => {
    const c = new Coach();
    run(c, SNOW, 0.2);
    expect(c.now?.id).toBe('steer');
    c.press('KeyA');
    c.press('ArrowRight');
    run(c, SNOW, 4);
    expect(c.now).toBe(null);
  });

  it('teaches flips in the air, and a key pressed on the snow does not count', () => {
    const c = new Coach();
    c.step(SNOW, 0.05);
    c.press('KeyW');
    c.clear();
    run(c, AIR, 0.1);
    expect(c.now?.id).toBe('flip');
  });

  it('never brings back what was learned before', () => {
    const c = new Coach(LESSONS.map((l) => l.id));
    run(c, { ...SNOW, riding: 30, item: true }, 10);
    expect(c.now).toBe(null);
  });

  it('moves on to jumping when steering is ignored, and keeps quiet in the gate', () => {
    const c = new Coach();
    run(c, { ...SNOW, riding: 0 }, 5);
    expect(c.now).toBe(null);
    const seen: string[] = [];
    for (let i = 0; i < 400; i++) {
      c.step({ ...SNOW, riding: 4 + i * 0.05, item: true }, 0.05);
      if (c.now && seen.at(-1) !== c.now.id) seen.push(c.now.id);
    }
    expect(seen.slice(0, 3)).toEqual(['steer', 'jump', 'item']);
  });

  it('swaps to the fight keys at once, teaches nothing else there, and goes back after', () => {
    const c = new Coach();
    run(c, SNOW, 0.5);
    expect(c.now?.id).toBe('steer');
    c.step({ ...SNOW, fight: true }, 0.01);
    expect(c.now?.id).toBe('fight');
    for (let i = 0; i < 3; i++) c.press('KeyA');
    run(c, { ...SNOW, fight: true }, 9);
    expect(c.now?.id).toBe('fight');
    c.step(SNOW, 0.01);
    expect(c.now).toBe(null);
    run(c, SNOW, 2);
    expect(c.now?.id).toBe('steer'); // the punches did not count as steering
  });

  it('gives up on a lesson nobody wants', () => {
    const c = new Coach(LESSONS.filter((l) => l.id !== 'steer').map((l) => l.id));
    run(c, SNOW, 60);
    expect(c.now).toBe(null);
  });
});

describe('paper', () => {
  it('cuts the same edge for the same seed and stays inside the box', () => {
    expect(cutEdge(200, 40, 3)).toBe(cutEdge(200, 40, 3));
    for (const n of cutEdge(200, 40, 3).match(/[\d.-]+/g)!) expect(Number(n) >= 0 && Number(n) <= 100).toBe(true);
  });
});

describe('rider select', () => {
  it('sets the The of a nickname apart from the part that matters', () => {
    expect(lettering('The Ankle Biter')).toEqual(['The', 'Ankle Biter']);
    expect(lettering('Gran')).toEqual(['', 'Gran']);
    expect(lettering('Theo')).toEqual(['', 'Theo']);
  });
});

describe('item card', () => {
  it('flips through the other items, then lands on the real one and stays there', () => {
    for (const item of ITEM_NAMES) {
      const seen = new Set<string>();
      for (let t = 0; t < ROLL; t += 0.016) seen.add(rollAt(t, item));
      expect(seen.has(item)).toBe(false);
      expect(seen.size).toBe(3);
      expect(rollAt(ROLL, item)).toBe(item);
      expect(rollAt(9, item)).toBe(item);
    }
  });
});

describe('speech balloon', () => {
  it('points its tail at the mouth and stops short of it', () => {
    const tip = balloon(300, 150, [-300, 200]).slice(0, -1).split('L').at(-1)!.split(' ').map(Number);
    expect(tip[0]).toBeGreaterThan(-300);
    expect(tip[1]).toBeLessThan(200);
    expect(Math.atan2(tip[1], tip[0])).toBeCloseTo(Math.atan2(200, -300), 2);
  });
});
