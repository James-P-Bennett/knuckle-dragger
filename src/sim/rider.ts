// The rider: how a board (or skis) moves on snow and through the air.
// One fixed step at a time, no renderer, no randomness, so it can be tested and replayed.

import { COURSE_LENGTH, HALF_WIDTH, RUNOUT, centerX, height, normal, treesNear } from './terrain';
import { V3, add, clamp, cross, dot, len, norm, reject, scale, sub, v3 } from './vec';

export interface Input {
  steer: number; // -1 left, +1 right
  tuck: boolean;
  brake: boolean;
  jump: boolean; // held to crouch, released to jump
}

export const NO_INPUT: Input = { steer: 0, tuck: false, brake: false, jump: false };

export type RiderEvent = 'jump' | 'air' | 'land' | 'crash' | 'finish';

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
  lean: number; // -1..1, for the renderer
  finished: boolean;
  time: number;
  events: RiderEvent[];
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
  spinRate: 6.2, // radians per second in the air
  airSteer: 2.5, // sideways drift in the air, m/s per second
  landAngle: 0.5, // cosine of the worst board angle that still lands
  landImpact: 0.12, // speed lost per m/s of hard impact
  crashTime: 1.25,
  crashKeep: 0.35,
  bodyRadius: 0.45,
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
    lean: 0,
    finished: false,
    time: 0,
    events: [],
  };
}

export function forward(r: Rider): V3 {
  return v3(Math.sin(r.yaw), 0, Math.cos(r.yaw));
}

function crash(r: Rider, keep: number): void {
  r.vel = scale(r.vel, keep);
  r.crashed = TUNE.crashTime;
  r.charge = 0;
  r.events.push('crash');
}

function stepGround(r: Rider, inp: Input, dt: number): void {
  const n = normal(r.pos.x, r.pos.z);
  const g = v3(0, -TUNE.gravity, 0);

  let speed = len(r.vel);
  const turn = TUNE.turnRate / (1 + speed / TUNE.turnSpeedRef);
  // Looking downhill (+z), screen right is -x, so steering right lowers the yaw.
  r.yaw -= inp.steer * turn * (inp.brake ? 1.35 : 1) * dt;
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
    let loss = TUNE.friction + TUNE.airDrag * speed * speed * (inp.tuck ? TUNE.tuckDrag : 1);
    loss += TUNE.scrub * slip * speed;
    if (inp.brake) loss += TUNE.brake;
    speed = Math.max(0, speed - loss * dt);
    r.vel = scale(dir, speed);
  }
  if (speed < 4 && (inp.tuck || inp.steer !== 0) && !inp.brake) {
    r.vel = add(r.vel, scale(f, TUNE.push * dt));
  }

  // Crouch and jump.
  if (inp.jump) {
    r.charge = Math.min(1, r.charge + dt / TUNE.chargeTime);
  } else if (r.charge > 0) {
    const pop = TUNE.jumpMin + (TUNE.jumpMax - TUNE.jumpMin) * r.charge;
    r.vel = add(r.vel, scale(n, pop));
    r.charge = 0;
    r.grounded = false;
    r.events.push('jump');
    r.pos = add(r.pos, scale(r.vel, dt));
    return;
  }

  // Does the snow fall away faster than the board can follow? Then we are in the air.
  const vb = add(r.vel, v3(0, -TUNE.gravity * TUNE.stick * dt, 0));
  const pb = add(r.pos, scale(vb, dt));
  if (speed > 7 && pb.y > height(pb.x, pb.z) + 0.004) {
    r.grounded = false;
    r.events.push('air');
    r.pos = add(r.pos, scale(r.vel, dt));
    return;
  }

  // Stay on the snow and keep the speed through dips and ramps.
  r.pos = add(r.pos, scale(r.vel, dt));
  r.pos.y = height(r.pos.x, r.pos.z);
  const n2 = normal(r.pos.x, r.pos.z);
  const along = reject(r.vel, n2);
  const l = len(along);
  if (l > 1e-6) r.vel = scale(along, speed / l);
}

function stepAir(r: Rider, inp: Input, dt: number): void {
  r.vel.y -= TUNE.gravity * dt;
  const spin = -inp.steer * TUNE.spinRate * dt;
  r.yaw += spin;
  r.spin += spin;
  r.lean += (0 - r.lean) * Math.min(1, dt * 6);
  // A little sideways control in the air, relative to the direction of travel.
  const flat = norm(v3(r.vel.x, 0, r.vel.z));
  const right = cross(flat, v3(0, 1, 0));
  r.vel = add(r.vel, scale(right, inp.steer * TUNE.airSteer * dt));
  r.pos = add(r.pos, scale(r.vel, dt));
  r.airTime += dt;

  const h = height(r.pos.x, r.pos.z);
  if (r.pos.y > h) return;

  // Touchdown.
  r.pos.y = h;
  const n = normal(r.pos.x, r.pos.z);
  const vn = dot(r.vel, n);
  const along = sub(r.vel, scale(n, vn));
  let speed = len(along);
  const dir = speed > 1e-6 ? scale(along, 1 / speed) : forward(r);
  const f = norm(reject(forward(r), n));
  const align = Math.abs(dot(dir, f));
  r.grounded = true;
  r.lastAir = r.airTime;
  r.lastSpin = r.spin;
  r.airTime = 0;
  r.spin = 0;
  if (speed > 6 && align < TUNE.landAngle) {
    r.vel = along;
    crash(r, TUNE.crashKeep);
    r.yaw = Math.atan2(dir.x, dir.z);
    return;
  }
  const impact = Math.max(0, -vn - 9);
  speed = Math.max(0, speed * (0.9 + 0.1 * align) - impact * TUNE.landImpact * speed * 0.05);
  r.vel = scale(dir, speed);
  r.events.push('land');
}

function collide(r: Rider): void {
  // Trees.
  if (r.crashed <= 0) {
    for (const t of treesNear(r.pos.z)) {
      const dx = r.pos.x - t.x;
      const dz = r.pos.z - t.z;
      const reach = t.radius + TUNE.bodyRadius;
      const d2 = dx * dx + dz * dz;
      if (d2 < reach * reach && r.pos.y < height(t.x, t.z) + 3.5 * t.size) {
        const d = Math.sqrt(d2) || 0.001;
        r.pos.x = t.x + (dx / d) * reach;
        r.pos.z = t.z + (dz / d) * reach;
        const speed = len(r.vel);
        if (speed > 5) {
          r.vel = scale(v3(dx / d, 0, dz / d), speed * 0.25);
          crash(r, 1);
        }
        break;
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
  let inp = input;
  if (r.crashed > 0) {
    r.crashed -= dt;
    inp = { steer: 0, tuck: false, brake: true, jump: false };
  }
  if (r.grounded) stepGround(r, inp, dt);
  else stepAir(r, inp, dt);
  collide(r);
  if (!r.finished && r.pos.z > COURSE_LENGTH + RUNOUT * 0.5) {
    r.finished = true;
    r.events.push('finish');
  }
}
