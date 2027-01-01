import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { COMBO, addMeter, addTrick, bank, crashScore, newScore, stepScore } from '../src/sim/combo';
import { getRails, nearestRail, railAt, railLength, setRails } from '../src/sim/rails';
import { Input, NO_INPUT, Rider, RiderEvent, createRider, stepRider } from '../src/sim/rider';
import { TREES, centerX, height } from '../src/sim/terrain';
import { KEY_J, KEY_K, KEY_L, TrickResult } from '../src/sim/tricks';
import { V3, v3 } from '../src/sim/vec';

const DT = 1 / 120;

/** A rider in clear air, high enough for the given seconds. */
function airborne(up = 14): Rider {
  const r = createRider();
  r.pos = v3(centerX(60), height(centerX(60), 60) + 0.5, 60);
  r.vel = v3(0, up, 20);
  r.grounded = false;
  r.air.spinArmed = true;
  r.air.flipArmed = true;
  return r;
}

/** Step until the rider touches down. The input is a function of time in the air. */
function fly(r: Rider, input: (t: number) => Partial<Input>): RiderEvent[] {
  const seen: RiderEvent[] = [];
  for (let i = 0; i < 1200 && !r.grounded && !r.rail; i++) {
    stepRider(r, { ...NO_INPUT, ...input(i * DT) }, DT);
    seen.push(...r.events);
  }
  return seen;
}

const trick = (key: string, points = 1000): TrickResult => ({ key, name: key, points, big: false, supers: 0 });

// These tests fly over open snow, so take the rails away.
const before = getRails();
beforeAll(() => setRails([]));
afterAll(() => setRails([...before]));

describe('spins and flips', () => {
  it('a tap finishes one clean half spin', () => {
    const r = airborne();
    const seen = fly(r, (t) => ({ steer: t < 0.08 ? 1 : 0 }));
    expect(seen).toContain('land');
    expect(seen).not.toContain('crash');
    expect(Math.abs(r.lastSpin)).toBeCloseTo(Math.PI, 1);
    expect(r.score.last?.name).toBe('180');
  });

  it('a hold keeps spinning, and lands clean when let go in time', () => {
    const r = airborne();
    const seen = fly(r, (t) => ({ steer: t < 0.75 ? -1 : 0 }));
    expect(seen).not.toContain('crash');
    expect(Math.round(Math.abs(r.lastSpin) / Math.PI)).toBeGreaterThanOrEqual(2);
  });

  it('a tap finishes one flip each way', () => {
    const front = airborne();
    fly(front, (t) => ({ tuck: t < 0.08 }));
    expect(front.score.last?.name).toBe('Front Flip');
    const back = airborne();
    fly(back, (t) => ({ brake: t < 0.08 }));
    expect(back.score.last?.name).toBe('Backflip');
  });

  it('crashes when a flip starts too late', () => {
    const plain = airborne(8);
    fly(plain, () => ({}));
    const r = airborne(8);
    const seen = fly(r, (t) => ({ brake: t > plain.lastAir - 0.4 }));
    expect(seen).toContain('crash');
    expect(r.score.pot).toBe(0);
  });

  it('a tuck held since the run up does not turn into a flip', () => {
    const r = createRider();
    for (let i = 0; i < 360; i++) stepRider(r, { ...NO_INPUT, tuck: true }, DT);
    for (let i = 0; i < 60; i++) stepRider(r, { ...NO_INPUT, tuck: true, jump: true }, DT);
    const seen: RiderEvent[] = [];
    for (let i = 0; i < 240; i++) {
      stepRider(r, { ...NO_INPUT, tuck: true }, DT);
      seen.push(...r.events);
    }
    expect(seen).toContain('jump');
    expect(seen).not.toContain('crash');
    expect(seen).not.toContain('trick');
  });
});

describe('rolling off without a jump', () => {
  function rollOff(up: number): Rider {
    const r = airborne(up);
    r.air.spinArmed = false;
    return r;
  }

  it('steering held from the snow becomes a spin in real air', () => {
    const r = rollOff(14);
    fly(r, (t) => ({ steer: t < 0.5 ? 1 : 0 }));
    expect(Math.round(Math.abs(r.lastSpin) / Math.PI)).toBeGreaterThanOrEqual(1);
  });

  it('steering over a small bump never starts a spin', () => {
    const r = rollOff(3);
    r.air.tiny = true;
    const seen = fly(r, (t) => ({ steer: t > 0.05 ? 1 : 0 }));
    expect(seen).not.toContain('crash');
    expect(Math.abs(r.lastSpin)).toBeLessThan(0.3);
  });
});

describe('grabs', () => {
  it('a tap after the hand arrives scores, and a hold scores more', () => {
    const tap = airborne();
    fly(tap, (t) => ({ trick: t < 0.2 ? KEY_J : 0 }));
    const hold = airborne();
    fly(hold, (t) => ({ trick: t < 0.8 ? KEY_J : 0 }));
    expect(tap.score.last?.name).toBe('Snack Reach');
    expect(hold.score.pot).toBeGreaterThan(tap.score.pot * 1.5);
  });

  it('a very short tap still counts as a grab', () => {
    const r = airborne();
    fly(r, (t) => ({ trick: t < 0.05 ? KEY_K : 0 }));
    expect(r.score.last?.name).toBe('Wallet Check');
  });

  it('two keys pressed a moment apart make the pair', () => {
    const r = airborne();
    fly(r, (t) => ({ trick: t > 0.5 ? 0 : t < 0.05 ? KEY_J : KEY_J | KEY_L }));
    expect(r.score.last?.name).toBe('Human Pretzel');
  });

  it('crashes when held into the snow', () => {
    const r = airborne();
    expect(fly(r, () => ({ trick: KEY_L }))).toContain('crash');
  });

  it('mixing tricks in one air beats the same grab over and over', () => {
    const same = airborne();
    fly(same, (t) => ({ trick: t < 0.9 && t % 0.4 < 0.2 ? KEY_J : 0 }));
    const mixed = airborne();
    fly(mixed, (t) => ({ trick: t < 0.2 ? KEY_J : t >= 0.4 && t < 0.6 ? KEY_K : 0, steer: t < 0.08 ? 1 : 0 }));
    expect(mixed.score.pot).toBeGreaterThan(same.score.pot);
  });
});

describe('chain and meter', () => {
  it('grows with fresh tricks, not with repeats, and pays pot times multiplier', () => {
    const s = newScore();
    const ev: RiderEvent[] = [];
    addTrick(s, trick('a'), 'clean', ev);
    addTrick(s, trick('b'), 'clean', ev);
    expect(s.mult).toBe(2);
    addTrick(s, trick('b'), 'clean', ev);
    expect(s.mult).toBe(2);
    expect(s.pot).toBe(2600);
    stepScore(s, 'air', 60, ev);
    stepScore(s, 'rail', 60, ev);
    expect(s.total).toBe(0);
    stepScore(s, 'ground', COMBO.window + 0.01, ev);
    expect(s.total).toBe(5200);
    expect(s.mult).toBe(0);
  });

  it('forgets a repeat after enough other tricks', () => {
    const s = newScore();
    for (const k of ['a', '1', '2', '3', '4', '5', '6', '7', '8', 'a']) addTrick(s, trick(k, 100), 'clean', []);
    expect(s.last?.points).toBe(100);
  });

  it('a crash loses the pot but not the total', () => {
    const s = newScore();
    addTrick(s, trick('a'), 'clean', []);
    bank(s, []);
    addTrick(s, trick('b'), 'clean', []);
    const ev: RiderEvent[] = [];
    crashScore(s, ev);
    expect(s.total).toBe(1000);
    expect(s.pot).toBe(0);
    expect(ev).toContain('lost');
  });

  it('a full meter lights up, burns down on the snow and goes out', () => {
    const s = newScore();
    const ev: RiderEvent[] = [];
    addMeter(s, 1, ev);
    expect(ev).toContain('lit');
    stepScore(s, 'air', 100, ev);
    expect(s.lit).toBe(COMBO.litTime);
    stepScore(s, 'ground', 100, ev);
    expect(s.lit).toBe(0);
    expect(s.meter).toBe(0);
    expect(ev).toContain('unlit');
  });

  it('super moves need a lit meter', () => {
    const cold = airborne();
    expect(fly(cold, (t) => ({ super: t < 0.6 }))).not.toContain('super');
    const hot = airborne();
    addMeter(hot.score, 1, []);
    const seen = fly(hot, (t) => ({ super: t < 0.6 }));
    expect(seen).toContain('super');
    expect(seen).not.toContain('crash');
    expect(hot.score.last?.name).toBe('Helicopter, Bitch!');
    expect(hot.score.pot).toBeGreaterThan(1600);
  });
});

describe('rails', () => {
  const Z0 = 100;
  const Z1 = 150;
  const line = (): V3[] => {
    const a = v3(centerX(Z0), height(centerX(Z0), Z0) + 1, Z0);
    const b = v3(centerX(Z0), height(centerX(Z0), Z1) + 1, Z1);
    return [a, b];
  };

  function onRail(side = 0.1): Rider {
    setRails([{ kind: 'rail', radius: 0.07, points: line() }]);
    const r = createRider();
    const at = railAt(getRails()[0], 5);
    r.pos = v3(at.pos.x + side, at.pos.y + 0.4, at.pos.z);
    r.vel = v3(0, -7, 20);
    r.grounded = false;
    return r;
  }

  it('measures itself and finds the closest point', () => {
    setRails([{ kind: 'rail', radius: 0.07, points: line() }]);
    const rail = getRails()[0];
    const at = railAt(rail, 20);
    const hit = nearestRail({ ...at.pos, x: at.pos.x + 0.5 }, 1)!;
    expect(hit.s).toBeCloseTo(20, 3);
    expect(hit.side).toBeCloseTo(0.5, 3);
    expect(railLength(rail)).toBeGreaterThan(50);
    expect(nearestRail({ ...at.pos, x: at.pos.x + 5 }, 1)).toBeNull();
  });

  it('catches a rider who lands near it, scores by distance and lets go at the end', () => {
    const r = onRail();
    const seen: RiderEvent[] = [];
    for (let i = 0; i < 480 && !seen.includes('railEnd'); i++) {
      const b = r.rail?.balance ?? 0;
      stepRider(r, { ...NO_INPUT, steer: Math.abs(b) > 0.1 ? -Math.sign(b) : 0 }, DT);
      seen.push(...r.events);
    }
    expect(seen).toContain('rail');
    expect(seen).toContain('trick');
    expect(seen).not.toContain('crash');
    expect(r.score.last?.name).toContain('Grind');
    expect(r.score.pot).toBeGreaterThan(300);
  });

  it('can be jumped off, with a windup', () => {
    const r = onRail();
    const seen: RiderEvent[] = [];
    for (let i = 0; i < 90; i++) {
      stepRider(r, { ...NO_INPUT, jump: i < 50, steer: i === 50 ? 1 : 0 }, DT);
      seen.push(...r.events);
    }
    expect(seen).toContain('jump');
    expect(r.rail).toBeNull();
    expect(r.air.boost).toBeGreaterThan(1);
  });

  it('throws off a rider who leans too far', () => {
    const r = onRail();
    const seen: RiderEvent[] = [];
    for (let i = 0; i < 120; i++) {
      stepRider(r, { ...NO_INPUT, steer: 1 }, DT);
      seen.push(...r.events);
    }
    expect(seen).toContain('crash');
    expect(r.rail).toBeNull();
  });

  it('a player who reacts in 0.3 seconds can hold a 150 m rail', () => {
    const x = centerX(1000);
    setRails([{ kind: 'rail', radius: 0.07, points: [v3(x, height(x, 1000) + 3, 1000), v3(x, height(x, 1000) - 20, 1150)] }]);
    for (const side of [-0.9, -0.3, 0.3, 0.9]) {
      const r = createRider();
      const at = railAt(getRails()[0], 3);
      r.pos = v3(x + side, at.pos.y + 0.3, at.pos.z);
      r.vel = v3(0, -4, 26);
      r.grounded = false;
      const seen: RiderEvent[] = [];
      const lean: number[] = [];
      let steer = 0;
      for (let i = 0; i < 1200 && !seen.includes('railEnd'); i++) {
        lean.push(r.rail?.balance ?? 0);
        const late = lean[Math.max(0, i - 36)];
        if (Math.abs(late) > 0.22) steer = -Math.sign(late);
        else if (Math.abs(late) < 0.1) steer = 0;
        stepRider(r, { ...NO_INPUT, steer: r.rail ? steer : 0 }, DT);
        seen.push(...r.events);
      }
      expect(seen).toContain('railEnd');
      expect(seen).not.toContain('crash');
    }
  });

  it('a trick key changes the grind and pays for it', () => {
    const r = onRail();
    const seen: RiderEvent[] = [];
    for (let i = 0; i < 40; i++) {
      stepRider(r, { ...NO_INPUT, trick: i === 20 ? KEY_K : 0 }, DT);
      seen.push(...r.events);
    }
    expect(seen).toContain('swap');
    expect(r.rail?.stance).toBe('across');
  });
});

describe('ride', () => {
  it('a tree is one crash, not a string of them', () => {
    const tree = TREES.find((t) => t.z > 800 && Math.abs(t.x - centerX(t.z)) < 20)!;
    const r = createRider();
    r.pos = v3(tree.x, height(tree.x, tree.z - 12), tree.z - 12);
    r.vel = v3(0, 0, 20);
    let crashes = 0;
    for (let i = 0; i < 120 * 5; i++) {
      stepRider(r, { ...NO_INPUT, tuck: true }, DT);
      if (r.events.includes('crash') && r.struck) crashes++;
    }
    expect(crashes).toBe(1);
    expect(r.pos.z).toBeGreaterThan(tree.z + 20);
  });

  it('comes back from the bank after a short carve', () => {
    for (const steer of [-1, 1]) {
      const r = createRider();
      let crashes = 0;
      for (let i = 0; i < 120 * 14; i++) {
        const t = i * DT;
        stepRider(r, { ...NO_INPUT, tuck: true, steer: t > 4 && t < 4.35 ? steer : 0 }, DT);
        if (r.events.includes('crash')) crashes++;
      }
      expect(crashes).toBe(0);
    }
  });
});
