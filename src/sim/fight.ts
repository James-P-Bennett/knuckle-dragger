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
  waryTime: 1.5, // the same for a wary rider who is grabbed from behind
  behind: 0.5, // how far back that is: 0 is square to the side, 1 is right behind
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
  hop: 0.45, // seconds off the snow that still count as a hop. Landing from more puts both down
  maxDrop: 0.4, // meters the snow may fall away under one of them in a single step
  hang: 0.4, // seconds the second one can dangle over an edge the first one is still standing on
  apartUp: 2.5, // meters one can be above the other before the grip goes
  landKeep: 0.45, // share of speed left after landing in a heap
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
  loose: number; // seconds the grab lasts this time
  off: number; // seconds both have been off the snow
  hang: number; // seconds the second rider has dangled over an edge
  side: number; // +1 when the second rider is to the right of the first
  loser: Side; // who went down or bailed last
  events: FightEvent[];
}

export const newFight = (): Fight => ({
  phase: 'apart', t: 0, attacker: 0, dir: 'up', windup: 0, guess: null, hits: [0, 0], rest: 0, loose: FIGHT.grabTime, off: 0, hang: 0, side: 1, loser: 0, events: [],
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

/** Who in the cast is always looking over their shoulder. Sets wary on their rider. */
export const isWary = (id: string): boolean => id === 'moss';

/** Is the first rider coming at the second from behind, seen along the way the second one is going? */
export function fromBehind(from: Rider, at: Rider): boolean {
  const to = v3(from.pos.x - at.pos.x, 0, from.pos.z - at.pos.z);
  const ahead = len(v3(at.vel.x, 0, at.vel.z)) > 0.5 ? norm(v3(at.vel.x, 0, at.vel.z)) : v3(Math.sin(at.yaw), 0, Math.cos(at.yaw));
  return dot(to, ahead) < -FIGHT.behind * len(to);
}

/** Lock the two together, with nothing asked about reach or steering. False when either cannot fight now. */
export function startGrab(f: Fight, riders: [Rider, Rider], attacker: Side): boolean {
  if (f.phase !== 'apart' || !canFight(riders[0]) || !canFight(riders[1])) return false;
  f.events.length = 0;
  f.side = sideOf(riders);
  f.attacker = attacker;
  f.hits = [0, 0];
  f.off = f.hang = 0;
  const held = riders[other(attacker)];
  f.loose = held.wary && fromBehind(riders[attacker], held) ? FIGHT.waryTime : FIGHT.grabTime;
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
  const hard = (r: Rider, by: Rider): number => (r.wary && fromBehind(by, r) ? 1 : 2);
  const [ka, kb] = [hard(a, b), hard(b, a)];
  a.vel = v3(a.vel.x - right.x * s * ka, a.vel.y, a.vel.z - right.z * s * ka);
  b.vel = v3(b.vel.x + right.x * s * kb, b.vel.y, b.vel.z + right.z * s * kb);
  f.rest = 0.6;
  f.events.push('bump');
}

/** What became of a locked pair in one step. */
type Hold = 'held' | 'lost' | 'heap';

/**
 * Move the locked pair one step. The first rider feels the mountain, the second hangs on, on the
 * snow and in the air. 'lost' when something came between them, and then the second rider falls
 * alone from the next step on. 'heap' when they hit the snow or a wall together after a real jump.
 */
function slide(f: Fight, riders: [Rider, Rider], dt: number): Hold {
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
  if (a.crashed <= 0) b.vel = { ...a.vel };
  b.yaw = a.yaw;
  b.lean = a.lean;
  // A crevasse is no place to fight. Each one goes down it alone.
  if (a.pit) return 'lost';
  const flown = f.off > FIGHT.hop;
  if (floor - y > TUNE.wall) return flown ? 'heap' : 'lost';

  let toY = floor;
  let touching = true;
  if (!a.grounded || y - floor > FIGHT.maxDrop) {
    // In the air the second one rises and falls with the first, and closes what is between them.
    const level = y + a.vel.y * dt + (a.pos.y - y) * (1 - Math.exp(-4 * dt));
    touching = level <= floor;
    toY = Math.max(floor, level);
  }
  f.hang = a.grounded && !touching ? f.hang + dt : 0;
  if (f.hang > FIGHT.hang || Math.abs(toY - a.pos.y) > FIGHT.apartUp) return 'lost';
  b.pos = v3(toX, toY, toZ);
  b.grounded = touching;
  b.airTime = touching ? 0 : a.airTime;
  f.off = a.grounded || touching ? 0 : f.off + dt;
  return flown && f.off === 0 ? 'heap' : 'held';
}

/** Seconds until a rider in the air comes down on the snow, 0 on the snow, and never more than 4. */
export function untilSnow(r: Rider): number {
  if (r.grounded) return 0;
  for (let t = 0.05; t < 4; t += 0.05) {
    const y = r.pos.y + r.vel.y * t - (TUNE.gravity * t * t) / 2;
    if (y <= height(r.pos.x + r.vel.x * t, r.pos.z + r.vel.z * t, r.pos.y)) return t;
  }
  return 4;
}

/** True when a locked pair is in a fall that will put both of them down. */
export const falling = (f: Fight): boolean => locked(f) && f.off > FIGHT.hop;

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
  const hold = slide(f, riders, dt);
  const [a, b] = riders;
  // The mountain does not wait. A tree takes both of them, and so does landing in each other's arms.
  if (hold === 'heap' || (a.crashed > 0 && !a.pit) || hitSolid(b)) {
    for (const r of riders) {
      if (r.crashed > 0) continue;
      wipeOut(r, hold === 'heap' ? FIGHT.landKeep : 0.35);
      r.struck = hold !== 'heap'; // the results call it a wall, or a bad landing
    }
    return part(f, 'pileUp');
  }
  if (hold === 'lost' || a.finished) {
    if (!b.grounded || hold === 'lost') letGo(b);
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
    const v = riders[s].vel;
    // In the air it does not slow the fall.
    riders[s].vel = v3(v.x * keep + push.x * way, riders[s].grounded ? v.y * keep : v.y, v.z * keep + push.z * way);
    if (!b.grounded) letGo(b);
    return part(f, keep === 1 ? 'shakeOff' : 'bail');
  }

  if (f.phase === 'grab') {
    if (f.t >= f.loose) go(f, 'ready');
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
    const more = (speed + FIGHT.winSpeed) / Math.max(speed, 1);
    win.vel = v3(win.vel.x * more, win.grounded ? win.vel.y * more : win.vel.y, win.vel.z * more);
    if (!win.grounded && win === b) letGo(win);
    addMeter(win.score, FIGHT.winMeter, win.events);
    part(f, 'knockdown');
  } else if (f.t >= (f.phase === 'hit' ? FIGHT.hitPause : FIGHT.blockPause)) {
    go(f, 'ready');
  }
}
