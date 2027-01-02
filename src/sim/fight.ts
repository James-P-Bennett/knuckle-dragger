// One fight between two riders. They bump, one grabs, and they slide down the mountain locked
// together while they trade blows. The attacker picks a direction and winds up in plain sight.
// The defender blocks by pressing the same direction before it lands. A block turns the tables,
// three hits put a rider on the snow, and either one can bail.
// No renderer and no randomness in here. Whoever controls a rider fills in a FightInput.

import { addMeter } from './combo';
import { Input, NO_INPUT, Rider, TUNE, hitSolid, letGo, stepRider, wipeOut } from './rider';
import { height, surfaceAt } from './terrain';
import { cross, dot, len, norm, scale, v3, V3 } from './vec';

export type Dir = 'up' | 'down' | 'left' | 'right';
export const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];

export interface FightInput {
  press: Dir | null; // a key that went down on this very step, never one that is only held
  bail: boolean;
}
export const NO_FIGHT_INPUT: FightInput = { press: null, bail: false };

export const FIGHT = {
  reach: 1.5, // meters between riders that count as a bump
  apart: 1.15, // meters between them while locked
  grabTime: 0.6, // the grab itself, in which the other rider can still shake it off for free
  choose: 1.8, // seconds the attacker has to swing before losing the turn
  windup: 0.72, // seconds from the press to the blow
  windupQuicker: 0.05, // and how much less after each hit landed so far
  windupMin: 0.55,
  hitPause: 0.6,
  blockPause: 0.45,
  toWin: 3,
  speed: 17, // a locked pair slows to about this, so there is time to fight
  drag: 9,
  throwKeep: 1.65, // the last blow sends the loser flying ahead, where everyone can see it
  throwSide: 1.5,
  throwUp: 6,
  winSpeed: 7, // m/s for the winner
  winMeter: 0.35,
  bailKeep: 0.62, // share of speed a rider keeps after bailing
  rest: 3, // seconds before the same two can fight again
  maxAir: 0.3, // seconds in the air that break the grip
  maxClear: 1.5, // meters off the snow that break it too
  maxDrop: 0.4, // meters the snow may fall away under one of them in a single step
};

export type Phase = 'apart' | 'grab' | 'ready' | 'windup' | 'hit' | 'block';
export type FightEvent = 'bump' | 'grab' | 'shakeOff' | 'windup' | 'hit' | 'block' | 'knockdown' | 'bail' | 'split' | 'pileUp';
type Side = 0 | 1;

export interface Fight {
  phase: Phase;
  t: number; // seconds in this phase
  attacker: Side;
  dir: Dir; // the blow being thrown
  windup: number; // how long this wind up takes
  guess: Dir | null; // the defender's one answer to this blow
  hits: [number, number]; // landed by each rider
  rest: number;
  side: number; // +1 when the second rider is to the right of the first
  loser: Side; // who went down or bailed last
  events: FightEvent[];
}

export const newFight = (): Fight => ({
  phase: 'apart', t: 0, attacker: 0, dir: 'up', windup: 0, guess: null, hits: [0, 0], rest: 0, side: 1, loser: 0, events: [],
});

export const locked = (f: Fight): boolean => f.phase !== 'apart';
const other = (s: Side): Side => (s === 0 ? 1 : 0);

function go(f: Fight, phase: Phase): void {
  f.phase = phase;
  f.t = 0;
}

function part(f: Fight, event: FightEvent): void {
  go(f, 'apart');
  f.rest = FIGHT.rest;
  f.events.push(event);
}

/** Level unit vector to the right of where a rider is going. */
function rightOf(r: Rider): V3 {
  const flat = v3(r.vel.x, 0, r.vel.z);
  return norm(cross(len(flat) > 0.5 ? flat : v3(0, 0, 1), v3(0, 1, 0)));
}

const canFight = (r: Rider): boolean => r.grounded && !r.rail && r.crashed <= 0 && r.ghost <= 0 && !r.finished;

/** Close enough to lay hands on each other, and both free to. */
function touching(f: Fight, [a, b]: [Rider, Rider]): boolean {
  if (f.phase !== 'apart' || f.rest > 0 || !canFight(a) || !canFight(b)) return false;
  return Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z) <= FIGHT.reach && Math.abs(a.pos.y - b.pos.y) <= 1.5;
}

/** +1 when the second rider is to the right of the first. */
function sideOf([a, b]: [Rider, Rider]): 1 | -1 {
  return dot(v3(b.pos.x - a.pos.x, 0, b.pos.z - a.pos.z), rightOf(a)) >= 0 ? 1 : -1;
}

/** Lock the two together, with nothing asked about reach or steering. False when either cannot fight now. */
export function startGrab(f: Fight, riders: [Rider, Rider], attacker: Side): boolean {
  if (f.phase !== 'apart' || !canFight(riders[0]) || !canFight(riders[1])) return false;
  f.events.length = 0;
  f.side = sideOf(riders);
  f.attacker = attacker;
  f.hits = [0, 0];
  go(f, 'grab');
  f.events.push('grab');
  return true;
}

/** Riders within reach: whoever steers hard into the other has grabbed them. Moves nobody. */
export function tryGrab(f: Fight, riders: [Rider, Rider], inputs: [Input, Input]): boolean {
  if (!touching(f, riders)) return false;
  const s = sideOf(riders);
  const aIn = inputs[0].steer * s > 0.9;
  if (!aIn && inputs[1].steer * -s <= 0.9) return false;
  return startGrab(f, riders, aIn ? 0 : 1);
}

/** Only a knock. Both slide apart. */
function bump(f: Fight, [a, b]: [Rider, Rider]): void {
  const right = rightOf(a);
  const s = sideOf([a, b]);
  a.vel = v3(a.vel.x - right.x * s * 2, a.vel.y, a.vel.z - right.z * s * 2);
  b.vel = v3(b.vel.x + right.x * s * 2, b.vel.y, b.vel.z + right.z * s * 2);
  f.rest = 0.6;
  f.events.push('bump');
}

/**
 * Slide the locked pair one step. The first rider feels the mountain, the second hangs on.
 * False when the ground no longer holds both: a crevasse, a cliff edge or a wall. The second rider
 * then stays put with the speed of the pair, and from the next step each one falls alone.
 */
function slide(f: Fight, riders: [Rider, Rider], dt: number): boolean {
  const [a, b] = riders;
  a.charge = b.charge = 0;
  a.railWait = Math.max(a.railWait, 0.3);
  const speed = len(a.vel);
  if (a.grounded && speed > FIGHT.speed) a.vel = scale(a.vel, Math.max(FIGHT.speed, speed - FIGHT.drag * dt) / speed);
  stepRider(a, NO_INPUT, dt);

  b.events.length = 0;
  b.time += dt;
  const right = rightOf(a);
  const k = 1 - Math.exp(-12 * dt);
  const x = a.pos.x + right.x * f.side * FIGHT.apart;
  const z = a.pos.z + right.z * f.side * FIGHT.apart;
  const toX = b.pos.x + a.vel.x * dt + (x - b.pos.x - a.vel.x * dt) * k;
  const toZ = b.pos.z + a.vel.z * dt + (z - b.pos.z - a.vel.z * dt) * k;
  const y = b.pos.y;
  const floor = height(toX, toZ, y);
  const clear = a.pos.y - height(a.pos.x, a.pos.z, a.pos.y); // how far the first one is off the snow
  if (a.crashed <= 0) b.vel = { ...a.vel };
  b.yaw = a.yaw;
  b.lean = a.lean;
  const open = surfaceAt(toX, toZ, y) === 'gap' || surfaceAt(a.pos.x, a.pos.z, a.pos.y) === 'gap';
  // In the air the second one rises and falls with the first, whatever the snow under either does.
  const toY = a.grounded ? floor : Math.max(floor, y + a.vel.y * dt);
  if (open || clear > FIGHT.maxClear || y - toY > FIGHT.maxDrop || floor - y > TUNE.wall) return false;
  b.pos = v3(toX, toY, toZ);
  b.grounded = a.grounded;
  return true;
}

/**
 * Advance two riders who have the hill to themselves, fighting or not. Events since the last step
 * are in f.events. A race steps its own riders and uses tryGrab, startGrab and stepLocked.
 */
export function stepPair(f: Fight, riders: [Rider, Rider], inputs: [Input, Input], fists: [FightInput, FightInput], dt: number): void {
  if (locked(f)) return stepLocked(f, riders, fists, dt);
  f.events.length = 0;
  f.rest = Math.max(0, f.rest - dt);
  stepRider(riders[0], inputs[0], dt);
  stepRider(riders[1], inputs[1], dt);
  if (!tryGrab(f, riders, inputs) && touching(f, riders)) bump(f, riders);
}

/** Advance a locked pair by one step. Steps both riders, and clears f.events first. */
export function stepLocked(f: Fight, riders: [Rider, Rider], fists: [FightInput, FightInput], dt: number): void {
  f.events.length = 0;
  f.t += dt;
  const held = slide(f, riders, dt);
  const [a, b] = riders;
  // The mountain does not wait. A tree takes both of them, and a real jump breaks the grip.
  if ((a.crashed > 0 && !a.pit) || hitSolid(b)) {
    for (const r of riders) {
      if (r.crashed > 0) continue;
      wipeOut(r, 0.35);
      r.struck = true;
    }
    return part(f, 'pileUp');
  }
  if (!held || (!a.grounded && a.airTime > FIGHT.maxAir) || a.finished) {
    if (!b.grounded) letGo(b);
    return part(f, 'split');
  }

  const att = f.attacker;
  const def = other(att);
  for (const s of [0, 1] as const) {
    if (!fists[s].bail) continue;
    f.loser = s;
    const push = rightOf(riders[s]);
    const way = (s === 0 ? -1 : 1) * f.side * 4;
    const keep = f.phase === 'grab' && s === def ? 1 : FIGHT.bailKeep;
    const v = scale(riders[s].vel, keep);
    riders[s].vel = v3(v.x + push.x * way, v.y, v.z + push.z * way);
    return part(f, keep === 1 ? 'shakeOff' : 'bail');
  }

  if (f.phase === 'grab') {
    if (f.t >= FIGHT.grabTime) go(f, 'ready');
  } else if (f.phase === 'ready') {
    const dir = fists[att].press;
    if (dir) {
      f.dir = dir;
      f.guess = null;
      f.windup = Math.max(FIGHT.windupMin, FIGHT.windup - FIGHT.windupQuicker * (f.hits[0] + f.hits[1]));
      go(f, 'windup');
      f.events.push('windup');
    } else if (f.t >= FIGHT.choose) {
      // Standing there doing nothing hands the other rider the turn.
      f.attacker = def;
      go(f, 'ready');
    }
  } else if (f.phase === 'windup') {
    // One answer per blow, so mashing every key does not work.
    f.guess ??= fists[def].press;
    if (f.t < f.windup) return;
    if (f.guess === f.dir) {
      f.attacker = def;
      go(f, 'block');
      f.events.push('block');
      return;
    }
    f.hits[att]++;
    f.events.push('hit');
    if (f.hits[att] < FIGHT.toWin) return go(f, 'hit');
    f.loser = def;
    // Off their feet, ahead and to the side. On the snow they would brake, and drop out of view.
    const fall = riders[def];
    const away = rightOf(fall);
    const way = (def === 0 ? -1 : 1) * f.side * FIGHT.throwSide;
    wipeOut(fall, FIGHT.throwKeep);
    fall.vel = v3(fall.vel.x + away.x * way, fall.vel.y + FIGHT.throwUp, fall.vel.z + away.z * way);
    letGo(fall);
    const win = riders[att];
    const speed = len(win.vel);
    win.vel = scale(win.vel, (speed + FIGHT.winSpeed) / Math.max(speed, 1));
    addMeter(win.score, FIGHT.winMeter, win.events);
    part(f, 'knockdown');
  } else if (f.t >= (f.phase === 'hit' ? FIGHT.hitPause : FIGHT.blockPause)) {
    go(f, 'ready');
  }
}
