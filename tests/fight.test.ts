import { describe, expect, it } from 'vitest';
import { Dir, FIGHT, Fight, FightEvent, FightInput, NO_FIGHT_INPUT, locked, newFight, startGrab, stepLocked, stepPair } from '../src/sim/fight';
import { pilot } from '../src/course/pilot';
import { Input, NO_INPUT, Rider, createRider } from '../src/sim/rider';
import { Sparring } from '../src/sim/sparring';
import { centerX, height } from '../src/sim/terrain';
import { v3 } from '../src/sim/vec';

const DT = 1 / 120;
type Pair = [Rider, Rider];

/** Two riders side by side at speed. The second is to the right, which is toward lower x. */
function pair(gap = 1.3, z = 60): Pair {
  return [0, -gap].map((off) => {
    const r = createRider();
    const x = centerX(z) + off;
    r.pos = v3(x, height(x, z), z);
    r.vel = v3(0, 0, 18);
    return r;
  }) as Pair;
}

const hit = (press: Dir | null): FightInput => ({ press, bail: false });
const RIGHT: Input = { ...NO_INPUT, steer: 1 };

/** Run until the test says stop. Returns everything that happened. */
function run(f: Fight, p: Pair, seconds: number, fists: () => [FightInput, FightInput], inputs: [Input, Input] = [NO_INPUT, NO_INPUT], stop?: FightEvent): FightEvent[] {
  const seen: FightEvent[] = [];
  for (let i = 0; i < seconds / DT; i++) {
    stepPair(f, p, inputs, fists(), DT);
    seen.push(...f.events);
    if (stop && f.events.includes(stop)) break;
  }
  return seen;
}
const idle = (): [FightInput, FightInput] => [NO_FIGHT_INPUT, NO_FIGHT_INPUT];

function grabbed(): { f: Fight; p: Pair } {
  const f = newFight();
  const p = pair();
  run(f, p, 0.1, idle, [RIGHT, NO_INPUT], 'grab');
  run(f, p, FIGHT.grabTime + 0.05, idle);
  expect(f.phase).toBe('ready');
  return { f, p };
}

describe('fight', () => {
  it('steering into someone is a grab, and the one who steered attacks first', () => {
    const f = newFight();
    expect(run(f, pair(), 0.1, idle, [RIGHT, NO_INPUT])).toContain('grab');
    expect(f.attacker).toBe(0);
    const g = newFight();
    run(g, pair(), 0.1, idle, [NO_INPUT, { ...NO_INPUT, steer: -1 }]);
    expect(g.attacker).toBe(1);
  });

  it('a touch with no steering is only a bump', () => {
    const f = newFight();
    const seen = run(f, pair(), 0.3, idle);
    expect(seen).toContain('bump');
    expect(locked(f)).toBe(false);
  });

  it('keeps the two together while they slide', () => {
    const { f, p } = grabbed();
    for (let i = 0; i < 120; i++) {
      stepPair(f, p, [RIGHT, NO_INPUT], idle(), DT);
      if (!locked(f)) break;
      expect(Math.hypot(p[0].pos.x - p[1].pos.x, p[0].pos.z - p[1].pos.z)).toBeLessThan(FIGHT.apart + 0.3);
    }
    expect(p[0].pos.z).toBeGreaterThan(70);
  });

  it('three hits put the defender down and reward the winner', () => {
    const { f, p } = grabbed();
    const meter = p[0].score.meter;
    const seen = run(f, p, 12, () => [hit(f.phase === 'ready' ? 'up' : null), NO_FIGHT_INPUT], undefined, 'knockdown');
    expect(seen.filter((e) => e === 'hit').length).toBe(3);
    expect(p[1].crashed).toBeGreaterThan(0);
    expect(p[0].crashed).toBeLessThanOrEqual(0);
    expect(p[0].score.meter).toBeGreaterThan(meter);
    expect(locked(f)).toBe(false);
  });

  it('pressing the same way blocks and turns the tables', () => {
    const { f, p } = grabbed();
    const seen = run(f, p, 2, () => [hit(f.phase === 'ready' ? 'left' : null), hit(f.phase === 'windup' && f.t > 0.3 ? 'left' : null)], undefined, 'block');
    expect(seen).toContain('block');
    expect(f.attacker).toBe(1);
    expect(f.hits).toEqual([0, 0]);
  });

  it('only the first answer counts, so mashing fails', () => {
    const { f, p } = grabbed();
    const keys: Dir[] = ['up', 'down', 'right', 'left'];
    let n = 0;
    const seen = run(f, p, 2, () => [hit(f.phase === 'ready' ? 'left' : null), hit(f.phase === 'windup' ? keys[n++ % 4] : null)], undefined, 'hit');
    expect(seen).toContain('hit');
    expect(seen).not.toContain('block');
  });

  it('bailing costs speed but is not a crash, and shaking off a fresh grab is free', () => {
    const { f, p } = grabbed();
    const speed = Math.hypot(p[0].vel.x, p[0].vel.z);
    run(f, p, 0.02, () => [{ press: null, bail: true }, NO_FIGHT_INPUT], undefined, 'bail');
    expect(locked(f)).toBe(false);
    expect(p[0].crashed).toBeLessThanOrEqual(0);
    expect(p[0].vel.z).toBeLessThan(speed * 0.8);

    const g = newFight();
    const q = pair();
    run(g, q, 0.1, idle, [RIGHT, NO_INPUT], 'grab');
    const before = q[1].vel.z;
    expect(run(g, q, 0.02, () => [NO_FIGHT_INPUT, { press: null, bail: true }], undefined, 'shakeOff')).toContain('shakeOff');
    expect(q[1].vel.z).toBeGreaterThan(before * 0.95);
  });

  it('an attacker who does nothing loses the turn', () => {
    const { f, p } = grabbed();
    run(f, p, FIGHT.choose + 0.1, idle);
    expect(f.attacker).toBe(1);
  });

  it('the sparring partner comes to the player, and a fight with it ends', () => {
    const f = newFight();
    const p = pair(5);
    const brain = new Sparring();
    const seen: FightEvent[] = [];
    let thrown = 0;
    for (let i = 0; i < 120 * 60 && !seen.includes('knockdown'); i++) {
      const input = brain.ride(p[1], p[0], f, DT);
      const swing = f.phase === 'ready' && f.attacker === 0 && f.t > 0.4;
      const guard = f.phase === 'windup' && f.attacker === 1 && f.t > 0.45;
      const press = swing ? (['up', 'left', 'down', 'right'] as Dir[])[thrown % 4] : guard ? f.dir : null;
      stepPair(f, p, [pilot(p[0]), input], [hit(press), brain.fists(f, p[1])], DT);
      seen.push(...f.events);
      // It blocks a direction thrown twice in a row, so keep changing.
      if (f.events.includes('windup') && f.attacker === 0) thrown++;
    }
    expect(seen).toContain('grab');
    expect(seen, seen.join(' ')).toContain('knockdown');
  });
});

describe('a rider who looks over their shoulder', () => {
  /** Grabbed by the other from this far back, and how long the free way out stays open. */
  function window(wary: boolean, back: number): number {
    const p = [0, 1].map((i) => {
      const r = createRider();
      const z = 60 - i * back;
      const x = centerX(z) + i * 0.8;
      r.pos = { x, y: height(x, z), z };
      r.vel = { x: 0, y: 0, z: 15 };
      return r;
    }) as [Rider, Rider];
    p[0].wary = wary;
    const f = newFight();
    expect(startGrab(f, p, 1)).toBe(true);
    let t = 0;
    for (; f.phase === 'grab' && t < 3; t += DT) stepLocked(f, p, [NO_FIGHT_INPUT, NO_FIGHT_INPUT], DT);
    return t;
  }
  it('has much longer to shake off a grab from behind, and no longer than anyone from the side', () => {
    expect(window(true, 1.1)).toBeCloseTo(FIGHT.waryTime, 1);
    expect(window(true, 0)).toBeCloseTo(FIGHT.grabTime, 1);
    expect(window(false, 1.1)).toBeCloseTo(FIGHT.grabTime, 1);
  });
});
