// Grinding. A rider near a rail and roughly in line with it locks on, no button needed.
// Balance starts from how well the rider hit the rail: dead center is calm, a sloppy catch
// starts tipping. Steering pushes the balance back. Trick keys change the grind.

import { Rail, getRails, railAt, railLength } from './rails';
import { KEY_J, KEY_K, KEY_L, TrickResult } from './tricks';
import { V3, clamp } from './vec';

export type Stance = 'straight' | 'across' | 'nose' | 'tail';

export const GRIND = {
  catchSide: 1.1, // meters sideways that still lock on
  catchAbove: 0.45,
  catchBelow: 0.6,
  catchAngle: 0.64, // cosine of the widest approach
  rideOnLift: 0.75, // from the snow, the rail may be this much higher
  calm: 0.5, // seconds before balance starts to slip
  tip: 1, // how fast a lean feeds itself
  tipGrowth: 0.16, // and how much faster that gets each second
  control: 1.7, // how hard steering pushes back, soft enough for a 0.3 second reaction
  minSpeed: 8,
  friction: 0.2,
  endPop: 1.8, // small lift off the end of a rail
  sideHop: 3.5, // sideways speed from a jump with a direction held
  again: 0.35, // seconds before the next rail can catch
  perMeter: 11,
  swap: 140, // points for each new stance on a rail
};

const STANCE: Record<Stance, { name: string; pay: number; tip: number }> = {
  straight: { name: 'Grind', pay: 1, tip: 0.7 },
  across: { name: 'Board Slide', pay: 1.4, tip: 1 },
  nose: { name: 'Nose Press', pay: 1.7, tip: 1.3 },
  tail: { name: 'Tail Press', pay: 1.7, tip: 1.3 },
};

export interface Grind {
  index: number;
  s: number; // meters along the rail
  dir: number; // +1 in point order, -1 against it
  speed: number;
  offset: V3; // what is left of the gap at the catch, fades out
  balance: number; // -1 falls left, +1 falls right
  stance: Stance;
  used: Stance[];
  time: number;
  meters: number;
  points: number;
  keys: number; // trick keys on the last step, to spot a fresh press
}

export function startGrind(index: number, s: number, dir: number, speed: number, offset: V3, lean: number, across: boolean, keys: number): Grind {
  const stance: Stance = across ? 'across' : 'straight';
  return {
    index,
    s,
    dir,
    speed: Math.max(GRIND.minSpeed, speed),
    offset,
    balance: clamp(lean, -0.45, 0.45) || 0.03,
    stance,
    used: [stance],
    time: 0,
    meters: 0,
    points: 0,
    keys,
  };
}

export const grindRail = (g: Grind): Rail => getRails()[g.index];

/** One step along the rail. Returns what ended it, if anything did. */
export function stepGrind(g: Grind, steer: number, keys: number, gravity: number, dt: number): 'end' | 'fall' | null {
  const rail = grindRail(g);
  const { dir } = railAt(rail, g.s);
  g.time += dt;

  const fresh = keys & ~g.keys;
  g.keys = keys;
  let next: Stance | null = null;
  if (fresh & KEY_J) next = g.stance === 'nose' ? 'straight' : 'nose';
  else if (fresh & KEY_L) next = g.stance === 'tail' ? 'straight' : 'tail';
  else if (fresh & KEY_K) next = g.stance === 'across' ? 'straight' : 'across';
  if (next) {
    g.stance = next;
    if (!g.used.includes(next)) {
      g.used.push(next);
      g.points += GRIND.swap;
    }
  }

  g.speed += (-gravity * dir.y * g.dir - GRIND.friction) * dt;
  g.speed = Math.max(GRIND.minSpeed, g.speed);
  const step = g.speed * dt;
  g.s += step * g.dir;
  g.meters += step;
  g.points += step * GRIND.perMeter * STANCE[g.stance].pay;
  const fade = Math.exp(-14 * dt);
  g.offset = { x: g.offset.x * fade, y: g.offset.y * fade, z: g.offset.z * fade };

  if (g.time > GRIND.calm) {
    const slip = STANCE[g.stance].tip * (GRIND.tip + GRIND.tipGrowth * (g.time - GRIND.calm));
    g.balance += g.balance * slip * dt;
  }
  g.balance += steer * GRIND.control * dt;
  if (Math.abs(g.balance) >= 1) return 'fall';
  if (g.s <= 0 || g.s >= railLength(rail)) return 'end';
  return null;
}

export function scoreGrind(g: Grind): TrickResult | null {
  if (g.meters < 3) return null;
  const names = g.used.map((u) => STANCE[u].name);
  return {
    key: `rail ${g.index} ${[...g.used].sort().join(' ')}`,
    name: `${names.join(' to ')} ${Math.round(g.meters)} m`,
    points: Math.round(g.points / 10) * 10,
    big: g.meters > 60 || g.used.length >= 3,
    supers: 0,
  };
}
