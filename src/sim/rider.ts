// The rider: how a board (or skis) moves on snow and through the air.
// One fixed step at a time, no renderer, no randomness, so it can be tested and replayed.

import { COURSE_LENGTH, HALF_WIDTH, RUNOUT, Solid, centerX, height, normal, rescueAt, surfaceAt, treesNear } from './terrain';
import { Score, addTrick, bank, crashScore, newScore, stepScore } from './combo';
import { ITEM } from './items';
import { GRIND, Grind, grindRail, scoreGrind, startGrind, stepGrind } from './grind';
import { getRails, nearestRail, railAt } from './rails';
import { AirTrick, Landing, MOVES, TRICK, judge, newAirTrick, offBy, scoreAir, stepAirTrick } from './tricks';
import { V3, add, clamp, cross, dot, len, norm, reject, scale, sub, v3 } from './vec';

export interface Input {
  steer: number; // -1 left, +1 right
  tuck: boolean; // on the snow, and a front flip in the air
  brake: boolean; // on the snow, and a backflip in the air
  jump: boolean; // held to crouch, released to jump
  trick: number; // J, K and L as bits, see tricks.ts
  super: boolean; // super move, needs a lit meter
}

export const NO_INPUT: Input = { steer: 0, tuck: false, brake: false, jump: false, trick: 0, super: false };

export type RiderEvent =
  | 'jump' // a jump from the snow or a rail
  | 'pop' // the jump was timed right at a lip
  | 'air' // left the snow without jumping
  | 'land'
  | 'perfect' // comes with land
  | 'sketchy' // comes with land
  | 'crash'
  | 'grab' // a hand reached the board
  | 'super' // a super move started scoring
  | 'rail' // locked onto a rail
  | 'swap' // changed the grind on a rail
  | 'railEnd'
  | 'trick' // points went into the pot
  | 'banked' // the pot was paid
  | 'lost' // the pot was lost
  | 'lit' // the meter is full
  | 'unlit'
  | 'fell' // dropped into a crevasse, comes without a crash
  | 'finish';

export interface Rider {
  pos: V3;
  vel: V3;
  yaw: number; // the board points along (sin yaw, 0, cos yaw)
  grounded: boolean;
  airTime: number; // seconds in the current air, 0 on the ground
  lastAir: number; // length of the most recent air
  spin: number; // radians turned in the current air, signed
  lastSpin: number;
  charge: number; // 0..1 crouch charge
  crashed: number; // seconds left on the snow after a crash
  struck: boolean; // the latest crash was into something solid
  pit: { x: number; z: number } | null; // falling into a crevasse, and where they will be put down after
  ghost: number; // seconds after getting up in which trees are ignored, so one crash stays one crash
  lean: number; // -1..1, for the renderer
  finished: boolean;
  time: number;
  events: RiderEvent[];
  air: AirTrick;
  rail: Grind | null; // set while grinding, grounded is false then
  railWait: number; // seconds before another rail can catch
  snowTime: number; // seconds since touchdown
  flipHeld: number; // seconds the current flip key has been down
  late: number; // seconds left in which a jump just past the lip still counts
  score: Score;
  // What items do to a rider. Seconds left, 0 when off.
  wax: number; // pushed along
  airbag: number; // puffed up, and the next crash only pops it
  snowed: number; // snow on the face, for show
  wary: boolean; // hard to sneak up on: a grab from behind is easy to shake off
  popped: boolean; // the airbag just took a crash. stepItems reports it and clears this
}

/** Every number that shapes the feel lives here, so tuning is one place. */
export const TUNE = {
  gravity: 24, // stronger than real, for snappy arcade air
  stick: 2.2, // how hard the snow holds the board over rollers before it lets go
  turnRate: 2.3, // radians per second at low speed
  turnSpeedRef: 22, // speed at which turning is half as quick
  grip: 9, // how fast momentum follows the board
  brakeGrip: 2.5,
  friction: 0.35, // flat loss, m/s per second
  airDrag: 0.0064, // times speed squared
  tuckDrag: 0.58, // share of air drag left when tucked
  scrub: 0.9, // speed lost to sliding sideways
  brake: 14,
  push: 5, // help getting started from a stop
  jumpMin: 5,
  jumpMax: 11,
  chargeTime: 0.55,
  airSteer: 2.5, // sideways drift in the air, m/s per second
  fallLine: 1.1, // how firmly an idle board swings back downhill
  popWindow: 0.11, // seconds before the lip that count as a timed jump
  popBonus: 1.25,
  lateJump: 0.1, // seconds past the lip that still allow a jump
  earlyPress: 0.2, // seconds before takeoff in which a flip key already counts
  hopRest: 0.5, // seconds on the snow before a jump is back to full strength
  hopWeak: 0.6, // jump strength right after a landing
  sketchyKeep: 0.8, // speed kept in a sketchy landing
  trickKick: 0.0025, // m/s of speed for each landed trick point
  trickKickMax: 5,
  litDrag: 0.8, // share of air drag left while the meter is lit
  landImpact: 0.12, // speed lost per m/s of hard impact
  crashTime: 1.25,
  crashKeep: 0.35,
  lieTime: 0.6, // seconds a rider thrown through the air stays down after coming back to the snow
  ghostTime: 1.5,
  getUpSpeed: 8, // the least speed a rider gets going again with
  bodyRadius: 0.45,
  wall: 1.2, // a step up taller than this stops a rider, anything lower is ridden over
  backOff: 2.5, // meters a rider who stopped against a wall may walk back up from it
  wallSlope: 2, // and it has to be this steep, rise over run
  wallReach: 0.6, // meters ahead that are checked
  wallEase: 0.04, // meters a rider is set off a wall they slide along
  fallDepth: 3, // meters below the rim at which a crevasse has won
  fallTime: 1.1, // seconds of falling before being put down on the far side
};

export function createRider(): Rider {
  const z = 6;
  const x = centerX(z);
  return {
    pos: v3(x, height(x, z), z),
    vel: v3(0, 0, 0),
    yaw: 0,
    grounded: true,
    airTime: 0,
    lastAir: 0,
    spin: 0,
    lastSpin: 0,
    charge: 0,
    crashed: 0,
    struck: false,
    pit: null,
    ghost: 0,
    lean: 0,
    finished: false,
    time: 0,
    events: [],
    air: newAirTrick(),
    rail: null,
    railWait: 0,
    snowTime: 9,
    flipHeld: 0,
    late: 0,
    score: newScore(),
    wax: 0,
    airbag: 0,
    snowed: 0,
    wary: false,
    popped: false,
  };
}

export function forward(r: Rider): V3 {
  return v3(Math.sin(r.yaw), 0, Math.cos(r.yaw));
}

/** Put a rider on the snow, airbag or not. They keep this share of their speed. */
export function wipeOut(r: Rider, keep: number): void {
  goDown(r, keep);
}

/** A rider carried into the air by something else starts a fresh, empty air. */
export function letGo(r: Rider): void {
  takeOff(r, false, 0);
}

/** Facing this way up the hill, is there a wall close behind the rider's back? */
function wallBelow(r: Rider, f: V3): boolean {
  for (let d = 0.5; d <= TUNE.backOff; d += 0.5) {
    const y = height(r.pos.x - f.x * d, r.pos.z - f.z * d);
    if (y - (r.pos.y - f.y * d) > TUNE.wall) return true;
  }
  return false;
}

/** The solid thing this rider is touching, if any. */
export function hitSolid(r: Rider): Solid | null {
  for (const t of treesNear(r.pos.z)) {
    const reach = t.radius + TUNE.bodyRadius;
    const dx = r.pos.x - t.x;
    const dz = r.pos.z - t.z;
    if (dx * dx + dz * dz < reach * reach && r.pos.y < height(t.x, t.z) + 3.5 * t.size) return t;
  }
  return null;
}

/** A crash, unless there is an airbag to take it. True when the rider went down. */
function crash(r: Rider, keep: number): boolean {
  if (r.airbag <= 0) {
    goDown(r, keep);
    return true;
  }
  r.airbag = 0;
  r.popped = true;
  r.charge = 0;
  r.late = 0;
  r.air = newAirTrick();
  r.ghost = Math.max(r.ghost, ITEM.airbag.ghost); // so the same tree cannot hit twice
  return false;
}

function goDown(r: Rider, keep: number): void {
  r.vel = scale(r.vel, keep);
  r.crashed = TUNE.crashTime;
  r.struck = false;
  r.charge = 0;
  r.late = 0;
  r.air = newAirTrick();
  r.events.push('crash');
  crashScore(r.score, r.events);
}

// ---------- walls and crevasses ----------

/** Is there a wall between here and there, for a rider at this height? */
function wallAhead(from: V3, to: V3, y: number): boolean {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return false;
  const base = height(from.x, from.z, y);
  const k = TUNE.wallReach / d;
  const near = height(to.x, to.z, y);
  const far = height(to.x + dx * k, to.z + dz * k, y);
  const steep = (h: number, run: number): boolean => h - y > TUNE.wall && h - base > TUNE.wallSlope * run;
  return steep(near, d) || steep(far, d + TUNE.wallReach);
}

/** Stop a rider whose next step runs into a wall. True when it did. */
function hitWall(r: Rider, from: V3, to: V3, y: number): boolean {
  if (!wallAhead(from, to, y)) return false;
  // Away from the wall is where the ground drops.
  const e = TUNE.wallReach;
  const gx = height(to.x - e, to.z, y) - height(to.x + e, to.z, y);
  const gz = height(to.x, to.z - e, y) - height(to.x, to.z + e, y);
  const flat = Math.hypot(r.vel.x, r.vel.z);
  const square = v3(-r.vel.x / flat, 0, -r.vel.z / flat);
  let n = Math.hypot(gx, gz) > 0.01 ? norm(v3(gx, 0, gz)) : square;
  let into = -(r.vel.x * n.x + r.vel.z * n.z);
  // Never below the snow they came from, or someone falling along a wall falls for good.
  r.pos = v3(from.x, r.grounded ? from.y : Math.max(y, height(from.x, from.z, from.y)), from.z);
  if (surfaceAt(from.x, from.z, y) === 'gap') {
    // Short of the far side. Nobody climbs out of there.
    fall(r);
    r.struck = true;
    return true;
  }
  // A hair away from it. Where the run bends into a long wall they would stick to it for good.
  const x = from.x + n.x * TUNE.wallEase;
  const z = from.z + n.z * TUNE.wallEase;
  const floor = height(x, z, y);
  if (r.grounded && Math.abs(floor - from.y) < 0.3 && surfaceAt(x, z, y) !== 'gap') r.pos = v3(x, floor, z);
  const slid = v3(r.vel.x + n.x * Math.max(0, into), r.vel.y, r.vel.z + n.z * Math.max(0, into));
  // At the end of something long the ground can seem to drop to the side only. If sliding that way
  // still runs into it, this is the front of it.
  const k = flat > 0 ? Math.hypot(to.x - from.x, to.z - from.z) / flat : 0;
  const on = v3(r.pos.x + slid.x * k, r.pos.y, r.pos.z + slid.z * k);
  const blocked = wallAhead(r.pos, on, r.pos.y);
  if (into <= 5 && blocked) {
    n = square;
    into = flat;
  }
  if (into > 5 && r.crashed <= 0 && r.ghost <= 0) {
    const fallSpeed = r.grounded ? 0 : Math.min(0, r.vel.y);
    r.vel = v3(n.x * into * 0.2, fallSpeed, n.z * into * 0.2);
    r.struck = crash(r, 1);
    return true;
  }
  // Too slow to hurt, or only just back up: slide along it.
  if (n === square) {
    r.vel = v3(0, r.vel.y, 0);
    return true;
  }
  r.vel = slid;
  // Carry on along it, or whoever is pulled against a wall all the time never gets anywhere.
  const under = height(on.x, on.z, r.pos.y);
  if (!blocked && surfaceAt(on.x, on.z, r.pos.y) !== 'gap' && (!r.grounded || Math.abs(under - r.pos.y) < 0.5)) r.pos = v3(on.x, r.grounded ? under : Math.max(r.pos.y, under), on.z);
  return true;
}

/** How far down a rider inside a crevasse is, measured from the lowest edge nearby. */
function belowRim(r: Rider): number {
  let rim = Infinity;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let d = 1; d <= 40; d++) {
      const x = r.pos.x + dx * d;
      const z = r.pos.z + dz * d;
      if (surfaceAt(x, z) === 'gap') continue;
      rim = Math.min(rim, height(x, z));
      break;
    }
  }
  return rim === Infinity ? 0 : rim - r.pos.y;
}

function fall(r: Rider): void {
  r.pit = rescueAt(r.pos.x, r.pos.z);
  r.crashed = TUNE.fallTime;
  r.struck = false;
  r.grounded = false;
  r.charge = 0;
  r.late = 0;
  r.spin = 0;
  r.vel = v3(r.vel.x * 0.3, Math.min(0, r.vel.y), r.vel.z * 0.3);
  r.air = newAirTrick();
  r.events.push('fell');
  crashScore(r.score, r.events);
}

/** Down, down, and then back on the snow past the crevasse. */
function stepFall(r: Rider, dt: number): void {
  r.crashed -= dt;
  if (r.crashed <= 0) {
    const { x, z } = r.pit!;
    return setDown(r, x, z, TUNE.getUpSpeed);
  }
  r.vel.y -= TUNE.gravity * dt;
  const to = add(r.pos, scale(r.vel, dt));
  if (wallAhead(r.pos, to, to.y)) {
    r.vel.x = r.vel.z = 0;
    to.x = r.pos.x;
    to.z = r.pos.z;
  }
  to.y = Math.max(to.y, height(to.x, to.z, to.y));
  r.pos = to;
}

/** Put a rider on the snow here, pointed along the course and rolling at this speed. */
export function setDown(r: Rider, x: number, z: number, speed: number): void {
  r.pos = v3(x, height(x, z), z);
  r.grounded = true;
  r.rail = null;
  r.pit = null;
  r.crashed = 0;
  r.charge = 0;
  r.late = 0;
  r.airTime = 0;
  r.spin = 0;
  r.air = newAirTrick();
  r.ghost = TUNE.ghostTime;
  r.snowTime = TUNE.hopRest;
  r.yaw = Math.atan2(centerX(z + 20) - centerX(z), 20);
  r.vel = scale(norm(reject(forward(r), normal(x, z))), speed);
}

/** Seconds until touchdown on the current path, looking no further than needed. */
function airAhead(r: Rider): number {
  for (let t = 0.1; t < TRICK.tinyAir; t += 0.1) {
    const y = r.pos.y + r.vel.y * t - 0.5 * TUNE.gravity * t * t;
    if (y <= height(r.pos.x + r.vel.x * t, r.pos.z + r.vel.z * t, r.pos.y)) return t;
  }
  return TRICK.tinyAir;
}

/** Back on the board: pointed along the course and already rolling. */
function getUp(r: Rider): void {
  const ahead = 20;
  r.yaw = Math.atan2(centerX(r.pos.z + ahead) - r.pos.x, ahead);
  const f = norm(reject(forward(r), normal(r.pos.x, r.pos.z, r.pos.y)));
  r.vel = scale(f, Math.max(TUNE.getUpSpeed, len(r.vel)));
}

/** Leave the snow or a rail. Keys held through a jump are a windup. Otherwise they must be pressed again. */
function takeOff(r: Rider, jumped: boolean, charge: number): void {
  r.grounded = false;
  r.airTime = 0;
  r.spin = 0;
  const armed = r.air.flipArmed || r.flipHeld < TUNE.earlyPress;
  r.air = newAirTrick();
  r.air.spinArmed = jumped;
  r.air.flipArmed = jumped ? armed : r.flipHeld < TUNE.earlyPress;
  r.air.tiny = !jumped && airAhead(r) < TRICK.tinyAir;
  if (jumped) r.air.boost = 1 + TRICK.windup * charge;
}

function jumpPower(r: Rider): number {
  const fresh = TUNE.hopWeak + (1 - TUNE.hopWeak) * clamp(r.snowTime / TUNE.hopRest, 0, 1);
  return (TUNE.jumpMin + (TUNE.jumpMax - TUNE.jumpMin) * r.charge) * fresh;
}

/** Is the snow about to drop away under the board? */
function atLip(r: Rider): boolean {
  const t = TUNE.popWindow;
  const p = add(r.pos, scale(r.vel, t));
  return p.y - 0.5 * TUNE.gravity * t * t > height(p.x, p.z, r.pos.y) + 0.35;
}

function stepGround(r: Rider, inp: Input, dt: number): void {
  const from = r.pos;
  const n = normal(r.pos.x, r.pos.z, r.pos.y);
  const g = v3(0, -TUNE.gravity, 0);

  let speed = len(r.vel);
  const turn = TUNE.turnRate / (1 + speed / TUNE.turnSpeedRef);
  // Looking downhill (+z), screen right is -x, so steering right lowers the yaw.
  r.yaw -= inp.steer * turn * (inp.brake ? 1.35 : 1) * dt;
  const speedFlat = Math.hypot(r.vel.x, r.vel.z);
  const slope = n;
  if (inp.steer === 0 && speedFlat > 3 && r.crashed <= 0) {
    // With no steering the board drifts back down the fall line, whichever end leads. On a bank
    // that points back into the course.
    const downhill = Math.atan2(slope.x, slope.z);
    const tilt = clamp(Math.hypot(slope.x, slope.z) / 0.28, 0, 1.5);
    r.yaw -= Math.sin(offBy(r.yaw - downhill, Math.PI)) * TUNE.fallLine * tilt * dt;
  }
  r.lean += (inp.steer * clamp(speed / 12, 0, 1) - r.lean) * Math.min(1, dt * 10);

  const f = norm(reject(forward(r), n));

  // Gravity along the snow.
  r.vel = add(r.vel, scale(reject(g, n), dt));
  r.vel = reject(r.vel, n);
  speed = len(r.vel);

  if (speed > 0.05) {
    let dir = scale(r.vel, 1 / speed);
    const fd = dot(dir, f) >= 0 ? f : scale(f, -1); // riding switch is allowed
    const slip = 1 - dot(dir, fd);
    const grip = inp.brake ? TUNE.brakeGrip : TUNE.grip;
    const a = 1 - Math.exp(-grip * dt);
    dir = norm(add(dir, scale(sub(fd, dir), a)));
    let loss = TUNE.friction + TUNE.airDrag * speed * speed * (inp.tuck ? TUNE.tuckDrag : 1) * (r.score.lit > 0 ? TUNE.litDrag : 1);
    loss += TUNE.scrub * slip * speed;
    if (inp.brake) loss += TUNE.brake;
    speed = Math.max(0, speed - loss * dt);
    // Wax pushes less and less toward its top speed, and never holds anyone back who is faster.
    if (r.wax > 0 && r.crashed <= 0) speed += ITEM.wax.push * clamp((ITEM.wax.top - speed) / ITEM.wax.fade, 0, 1) * dt;
    r.vel = scale(dir, speed);
  }
  if (speed < 4 && (inp.tuck || inp.steer !== 0) && !inp.brake) {
    // Enough to walk up a ramp face as well, or a rider who stops there never gets off it.
    // With the end that points down the course, or a rider who stopped backward walks up the hill.
    // Only somebody with a wall right below them may back away from it.
    const down = f.z < 0 && !wallBelow(r, f) ? scale(f, -1) : f;
    r.vel = add(r.vel, scale(down, (TUNE.push + TUNE.gravity * Math.max(0, down.y)) * dt));
    speed = len(r.vel);
  }

  // A flip key held since before the crouch is only a tuck or a brake.
  if (!inp.tuck && !inp.brake) r.air.flipArmed = true;
  else if (!inp.jump && r.charge === 0) r.air.flipArmed = false;

  // Crouch and jump.
  if (inp.jump) {
    r.charge = Math.min(1, r.charge + dt / TUNE.chargeTime);
  } else if (r.charge > 0) {
    const timed = atLip(r);
    r.vel = add(r.vel, scale(n, jumpPower(r) * (timed ? TUNE.popBonus : 1)));
    takeOff(r, true, r.charge);
    r.charge = 0;
    r.events.push('jump');
    if (timed) r.events.push('pop');
    r.pos = add(r.pos, scale(r.vel, dt));
    return;
  }

  // Does the snow fall away faster than the board can follow? Then we are in the air.
  const vb = add(r.vel, v3(0, -TUNE.gravity * TUNE.stick * dt, 0));
  const pb = add(r.pos, scale(vb, dt));
  const drop = pb.y - height(pb.x, pb.z, r.pos.y);
  // Even at a crawl nobody rides down a cliff face.
  if ((speed > 7 && drop > 0.004) || drop > 0.1) {
    const charge = r.charge;
    takeOff(r, false, 0);
    r.late = charge > 0 ? TUNE.lateJump : 0;
    r.events.push('air');
    r.pos = add(r.pos, scale(r.vel, dt));
    return;
  }

  // Stay on the snow and keep the speed through dips and ramps.
  const to = add(from, scale(r.vel, dt));
  if (hitWall(r, from, to, from.y)) return;
  r.pos = to;
  r.pos.y = height(to.x, to.z, from.y);
  const n2 = normal(r.pos.x, r.pos.z, r.pos.y);
  const along = reject(r.vel, n2);
  const l = len(along);
  if (l > 1e-6) r.vel = scale(along, speed / l);
}

function stepAir(r: Rider, inp: Input, dt: number): void {
  // Let go of the crouch a hair past the lip: still a jump.
  if (r.late > 0) {
    r.late -= dt;
    if (!inp.jump) {
      const flip = r.air.flipArmed;
      r.vel.y += jumpPower(r);
      takeOff(r, true, r.charge);
      r.air.flipArmed = flip;
      r.charge = 0;
      r.late = 0;
      r.events.push('jump', 'pop');
    }
  } else if (!inp.jump) {
    r.charge = 0;
  }

  r.vel.y -= TUNE.gravity * dt;
  const heading = Math.atan2(r.vel.x, r.vel.z);
  const out = stepAirTrick(
    r.air,
    {
      steer: inp.steer,
      flip: (inp.tuck ? 1 : 0) - (inp.brake ? 1 : 0),
      keys: inp.trick,
      superKey: inp.super,
      lit: r.score.lit > 0,
    },
    r.yaw,
    heading,
    dt,
  );
  r.yaw += out.turn;
  r.spin = r.air.spin;
  if (out.started) r.events.push(MOVES[out.started].isSuper ? 'super' : 'grab');
  r.lean += (0 - r.lean) * Math.min(1, dt * 6);
  // A little sideways control in the air, relative to the direction of travel.
  const flat = norm(v3(r.vel.x, 0, r.vel.z));
  const right = cross(flat, v3(0, 1, 0));
  r.vel = add(r.vel, scale(right, inp.steer * TUNE.airSteer * dt));
  const from = r.pos;
  r.pos = add(from, scale(r.vel, dt));
  r.airTime += dt;

  if (catchRail(r, inp)) return;
  if (hitWall(r, from, r.pos, r.pos.y)) return;
  const h = height(r.pos.x, r.pos.z, from.y);
  if (r.pos.y > h) return;

  // Touchdown.
  r.pos.y = h;
  const n = normal(r.pos.x, r.pos.z, h);
  const vn = dot(r.vel, n);
  const along = sub(r.vel, scale(n, vn));
  let speed = len(along);
  const dir = speed > 1e-6 ? scale(along, 1 / speed) : forward(r);
  const yawOff = offBy(r.yaw - Math.atan2(dir.x, dir.z), Math.PI);
  r.grounded = true;
  r.snowTime = 0;
  r.late = 0;
  const landing = finishAir(r, speed > 6 ? yawOff : 0);
  if (landing === 'crash') {
    r.vel = along;
    crash(r, TUNE.crashKeep);
    r.yaw = Math.atan2(dir.x, dir.z);
    return;
  }
  const impact = Math.max(0, -vn - 9);
  speed = Math.max(0, speed * (0.9 + 0.1 * Math.cos(yawOff)) - impact * TUNE.landImpact * speed * 0.05);
  if (landing === 'sketchy') speed *= TUNE.sketchyKeep;
  else speed += Math.min(TUNE.trickKickMax, landedPoints(r) * TUNE.trickKick);
  r.vel = scale(dir, speed);
}

const landedPoints = (r: Rider): number => (r.events.includes('trick') ? (r.score.last?.points ?? 0) : 0);

/** Judge the air that just ended and pay for it. */
function finishAir(r: Rider, yawOff: number): Landing {
  const a = r.air;
  const landing: Landing = r.crashed > 0 ? 'clean' : judge(a, yawOff);
  const airTime = r.airTime;
  r.lastAir = airTime;
  r.lastSpin = a.spin;
  r.airTime = 0;
  r.spin = 0;
  r.air = newAirTrick();
  r.air.lastLanding = landing;
  if (landing === 'crash') return landing;
  r.events.push('land');
  const result = r.crashed > 0 ? null : scoreAir(a, airTime);
  if (result) {
    addTrick(r.score, result, landing, r.events);
    r.events.push('trick');
    if (landing === 'perfect') r.events.push('perfect');
  }
  if (landing === 'sketchy') r.events.push('sketchy');
  return landing;
}

/** Lock onto a rail if one is close enough and roughly in line. */
function catchRail(r: Rider, inp: Input): boolean {
  if (r.railWait > 0 || r.crashed > 0) return false;
  const hit = nearestRail(r.pos, GRIND.catchSide);
  if (!hit || hit.past) return false;
  if (r.grounded ? -hit.drop > GRIND.rideOnLift : hit.drop > GRIND.catchAbove || -hit.drop > GRIND.catchBelow) return false;
  const at = railAt(getRails()[hit.index], hit.s);
  const speed = len(r.vel);
  const along = dot(r.vel, at.dir);
  if (speed < 4 || Math.abs(along) < speed * GRIND.catchAngle) return false;
  const up = r.vel.y - (along * at.dir.y);
  if (!r.grounded && up > 1) return false; // still rising through it

  const dir = Math.sign(along);
  const heading = Math.atan2(at.dir.x * dir, at.dir.z * dir);
  const turned = Math.abs(offBy(r.yaw - heading, Math.PI));
  if (!r.grounded) {
    // Any board angle can take a rail. Being upside down or still holding a grab cannot.
    if (finishAir(r, 0) === 'crash') {
      r.railWait = 1;
      crash(r, TUNE.crashKeep);
      return true;
    }
  }
  const offset = sub(r.pos, at.pos);
  const right = norm(cross(scale(at.dir, dir), v3(0, 1, 0)));
  const across = turned > Math.PI / 4;
  r.rail = startGrind(hit.index, hit.s, dir, Math.abs(along), offset, (dot(offset, right) / GRIND.catchSide) * 0.45, across, inp.trick);
  r.yaw = heading + (across ? Math.PI / 2 : Math.round((r.yaw - heading) / Math.PI) * Math.PI);
  r.grounded = false;
  r.late = 0;
  r.air = newAirTrick();
  r.events.push('rail');
  return true;
}

function leaveRail(r: Rider): void {
  const g = r.rail!;
  const result = scoreGrind(g);
  r.rail = null;
  r.railWait = GRIND.again;
  r.events.push('railEnd');
  if (result) {
    addTrick(r.score, result, 'clean', r.events);
    r.events.push('trick');
  }
}

function stepRail(r: Rider, inp: Input, dt: number): void {
  const g = r.rail!;
  const before = g.stance;
  const ended = stepGrind(g, inp.steer, inp.trick, TUNE.gravity, dt);
  const at = railAt(grindRail(g), g.s);
  const dir = scale(at.dir, g.dir);
  r.pos = add(at.pos, g.offset);
  r.vel = scale(dir, g.speed);
  r.lean += (g.balance - r.lean) * Math.min(1, dt * 12);
  if (g.stance !== before) {
    if (g.stance === 'across') r.yaw += Math.PI / 2;
    else if (before === 'across') r.yaw -= Math.PI / 2;
    r.events.push('swap');
  }
  if (!inp.tuck && !inp.brake) r.air.flipArmed = true;
  else if (!inp.jump && r.charge === 0) r.air.flipArmed = false;

  const right = norm(cross(dir, v3(0, 1, 0)));
  if (ended === 'fall') {
    // No result for a fall: the crash takes the pot with it.
    const side = Math.sign(g.balance);
    r.rail = null;
    r.railWait = 1;
    r.events.push('railEnd');
    r.vel = add(r.vel, scale(right, side * 3));
    crash(r, 0.6);
    return;
  }
  if (inp.jump) r.charge = Math.min(1, r.charge + dt / TUNE.chargeTime);
  const hop = !inp.jump && r.charge > 0;
  if (!hop && !ended) return;
  leaveRail(r);
  r.snowTime = TUNE.hopRest;
  if (hop) {
    r.vel.y += jumpPower(r);
    r.vel = add(r.vel, scale(right, inp.steer * GRIND.sideHop));
    takeOff(r, true, r.charge);
    r.charge = 0;
    r.events.push('jump');
  } else {
    r.vel.y += GRIND.endPop;
    takeOff(r, false, 0);
    r.late = r.charge > 0 ? TUNE.lateJump : 0;
    r.events.push('air');
  }
}

function collide(r: Rider): void {
  // Trees.
  if (r.crashed <= 0 && r.ghost <= 0) {
    const t = hitSolid(r);
    if (t) {
      const dx = r.pos.x - t.x;
      const dz = r.pos.z - t.z;
      const reach = t.radius + TUNE.bodyRadius;
      const d = Math.hypot(dx, dz) || 0.001;
      r.pos.x = t.x + (dx / d) * reach;
      r.pos.z = t.z + (dz / d) * reach;
      const speed = len(r.vel);
      if (speed > 5) {
        const from = r.vel;
        r.vel = scale(v3(dx / d, 0, dz / d), speed * 0.25);
        r.struck = crash(r, 1);
        if (!r.struck) {
          // The airbag rolls around the trunk and on down the hill.
          const side = from.x * dz - from.z * dx > 0 ? 1 : -1;
          r.pos.x = t.x + (from.z / speed) * side * -reach;
          r.pos.z = t.z + (from.x / speed) * side * reach;
          r.vel = scale(from, ITEM.airbag.keep);
        }
      }
    }
  }
  // The outer edge of the course.
  const c = centerX(r.pos.z);
  const limit = HALF_WIDTH * 1.25;
  const off = r.pos.x - c;
  if (Math.abs(off) > limit) {
    r.pos.x = c + Math.sign(off) * limit;
    r.vel.x *= -0.3;
  }
}

/** Advance one rider by one fixed step. Events since the last step are left in r.events. */
export function stepRider(r: Rider, input: Input, dt: number): void {
  r.events.length = 0;
  r.time += dt;
  r.wax = Math.max(0, r.wax - dt);
  r.airbag = Math.max(0, r.airbag - dt);
  r.snowed = Math.max(0, r.snowed - dt);
  if (r.pit) return stepFall(r, dt);
  let inp = input;
  if (r.crashed > 0) {
    // Nobody is back on their feet before they have hit the ground.
    r.crashed = r.grounded ? r.crashed - dt : Math.max(r.crashed - dt, TUNE.lieTime);
    if (r.crashed <= 0) {
      r.ghost = TUNE.ghostTime;
      if (r.grounded) getUp(r);
    }
    inp = r.grounded ? { ...NO_INPUT, brake: true } : NO_INPUT;
  }
  r.flipHeld = inp.tuck || inp.brake ? r.flipHeld + dt : 0;
  r.ghost = Math.max(0, r.ghost - dt);
  r.railWait = Math.max(0, r.railWait - dt);
  const where = r.rail ? 'rail' : r.grounded ? 'ground' : 'air';
  if (r.rail) stepRail(r, inp, dt);
  else if (r.grounded) {
    r.snowTime += dt;
    stepGround(r, inp, dt);
    if (r.grounded) catchRail(r, inp);
  } else stepAir(r, inp, dt);
  stepScore(r.score, where, dt, r.events);
  if (!r.rail) collide(r);
  if (!r.rail && !r.pit && surfaceAt(r.pos.x, r.pos.z, r.pos.y) === 'gap' && belowRim(r) > TUNE.fallDepth) fall(r);
  if (!r.finished && r.pos.z > COURSE_LENGTH + RUNOUT * 0.5) {
    r.finished = true;
    bank(r.score, r.events);
    r.events.push('finish');
  }
}
