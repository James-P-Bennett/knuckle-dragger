// Items: what each one does to the riders once it is used. Who gets one, who it is aimed at and
// when it may hurt anybody is up to the race. Nobody is ever put on the snow by an item.
// No renderer and no randomness in here. Riders are numbers into the list that is passed in.

import { dropChain } from './combo';
import type { Rider } from './rider';
import { height } from './terrain';
import { V3, clamp, v3 } from './vec';

export type ItemKind = 'wax' | 'snowball' | 'airbag' | 'rope';

export const ITEM = {
  wax: {
    seconds: 1.5,
    push: 16, // m/s per second
    top: 55, // m/s, no push at all from here on
    fade: 15, // m/s below the top where the push starts to give out
  },
  ball: {
    range: 60, // meters, for whoever picks the target
    speed: 30, // m/s faster than the one who throws
    gravity: 16, // lighter than a rider, so the arc can be read
    turn: 9, // m/s per second it can bend toward its target. A hard carve beats it
    size: 1.15, // meters from the middle of a rider that count as a hit
    keep: 0.85, // share of speed left after one in the face
    life: 2.5, // seconds
    face: 2.5, // seconds of snow on the face
  },
  airbag: {
    seconds: 10,
    ghost: 1,
    keep: 0.8, // share of speed left after rolling off a tree
  },
  rope: {
    range: 50, // meters, for whoever picks the target
    fly: 0.4, // seconds until the hook lands, and being off the snow right then is the dodge
    reel: 0.5, // seconds to be pulled in, plus
    reelPer: 0.025, // this many for every meter
    pull: 90, // m/s per second at most
    beside: 1.3, // meters from the target where the pull ends
    patience: 2, // seconds to wait for both to be on the snow, about one good jump
  },
};

const CHEST = 1;

export interface Ball {
  by: number;
  target: number | null;
  pos: V3;
  vel: V3;
  time: number; // seconds since the throw
  eta: number; // seconds it was meant to take
}

export interface Rope {
  by: number;
  target: number;
  phase: 'fly' | 'reel';
  t: number; // seconds in this phase
  tip: V3; // the hook end. The other end is in the hand of the one who threw it
  reel: number; // seconds the pull takes
  side: 1 | -1; // which side of the target they end up on
}

export interface ItemEvent {
  type:
    | 'wax'
    | 'puff' // the airbag goes up
    | 'throw'
    | 'splat' // snow in the face
    | 'miss' // the snowball is gone without hurting anyone
    | 'hook'
    | 'dodge' // the rope came back empty
    | 'reeled' // close enough to grab, by is the one to attack
    | 'pop'; // an airbag took a hit or a crash. by is who did it, or the rider alone
  by: number;
  target: number | null;
}

export interface ItemField {
  balls: Ball[];
  ropes: Rope[];
  events: ItemEvent[];
}
export const newItemField = (): ItemField => ({ balls: [], ropes: [], events: [] });

const busy = (r: Rider): boolean => r.crashed > 0 || r.pit !== null || r.finished;
const speedOf = (r: Rider): number => Math.hypot(r.vel.x, r.vel.z);

/**
 * Use an item. False when nothing came of it, and the rider still has it. Call it after stepItems,
 * which clears the events of the step before.
 */
export function useItem(f: ItemField, kind: ItemKind, riders: readonly Rider[], who: number, target: number | null): boolean {
  const r = riders[who];
  if (busy(r)) return false;
  if (kind === 'wax') {
    r.wax = ITEM.wax.seconds;
    f.events.push({ type: 'wax', by: who, target: null });
  } else if (kind === 'airbag') {
    r.airbag = ITEM.airbag.seconds;
    f.events.push({ type: 'puff', by: who, target: null });
  } else if (kind === 'snowball') {
    f.balls.push(throwBall(riders, who, target));
    f.events.push({ type: 'throw', by: who, target });
  } else {
    if (target === null || f.ropes.some((q) => q.by === who)) return false;
    const t = riders[target];
    const d = Math.hypot(t.pos.x - r.pos.x, t.pos.z - r.pos.z);
    f.ropes.push({
      by: who, target, phase: 'fly', t: 0, tip: v3(r.pos.x, r.pos.y + CHEST, r.pos.z),
      reel: ITEM.rope.reel + d * ITEM.rope.reelPer, side: r.pos.x >= t.pos.x ? 1 : -1,
    });
    f.events.push({ type: 'throw', by: who, target });
  }
  return true;
}

/** Aimed at where the target will be if they just keep going. */
function throwBall(riders: readonly Rider[], who: number, target: number | null): Ball {
  const r = riders[who];
  const pos = v3(r.pos.x, r.pos.y + CHEST + 0.5, r.pos.z);
  const speed = speedOf(r);
  const dir = speed > 1 ? { x: r.vel.x / speed, z: r.vel.z / speed } : { x: Math.sin(r.yaw), z: Math.cos(r.yaw) };
  let goal: V3;
  let eta: number;
  if (target === null) {
    eta = 1;
    const far = speed + ITEM.ball.speed;
    goal = v3(pos.x + dir.x * far, 0, pos.z + dir.z * far);
  } else {
    const t = riders[target];
    const d = Math.hypot(t.pos.x - pos.x, t.pos.z - pos.z);
    eta = clamp(d / Math.max(12, speed + ITEM.ball.speed - speedOf(t)), 0.25, 1.8);
    goal = v3(t.pos.x + t.vel.x * eta, 0, t.pos.z + t.vel.z * eta);
  }
  goal.y = height(goal.x, goal.z) + CHEST;
  const vel = v3((goal.x - pos.x) / eta, (goal.y - pos.y) / eta + 0.5 * ITEM.ball.gravity * eta, (goal.z - pos.z) / eta);
  return { by: who, target, pos, vel, time: 0, eta };
}

/** True when the ball is done. */
function stepBall(f: ItemField, b: Ball, riders: readonly Rider[], dt: number, mayHit: MayHit): boolean {
  const from = b.pos;
  b.time += dt;
  const left = b.eta - b.time;
  if (b.target !== null && left > 0.05) {
    // It bends a little after its target, and it follows the snow. It does not follow a jump.
    const t = riders[b.target];
    const gx = t.pos.x + t.vel.x * left;
    const gz = t.pos.z + t.vel.z * left;
    const wx = (gx - b.pos.x) / left - b.vel.x;
    const wz = (gz - b.pos.z) / left - b.vel.z;
    const k = Math.min(1, (ITEM.ball.turn * dt) / Math.max(1e-6, Math.hypot(wx, wz)));
    b.vel.x += wx * k;
    b.vel.z += wz * k;
    b.vel.y = (height(gx, gz) + CHEST - b.pos.y) / left + 0.5 * ITEM.ball.gravity * left;
  } else b.vel.y -= ITEM.ball.gravity * dt;
  b.pos = v3(from.x + b.vel.x * dt, from.y + b.vel.y * dt, from.z + b.vel.z * dt);
  for (let i = 0; i < riders.length; i++) {
    const r = riders[i];
    if (i === b.by || Math.hypot(r.pos.x - b.pos.x, r.pos.y + CHEST - b.pos.y, r.pos.z - b.pos.z) > ITEM.ball.size) continue;
    if (!mayHit(b.by, i)) f.events.push({ type: 'miss', by: b.by, target: i });
    else if (r.airbag > 0) {
      r.airbag = 0;
      f.events.push({ type: 'pop', by: b.by, target: i });
    } else {
      splat(r);
      f.events.push({ type: 'splat', by: b.by, target: i });
    }
    return true;
  }
  if (b.pos.y > height(b.pos.x, b.pos.z) && b.time < ITEM.ball.life) return false;
  f.events.push({ type: 'miss', by: b.by, target: null });
  return true;
}

/** Snow in the face costs speed and the chain. In the air only the chain, or it would spoil the landing. */
function splat(r: Rider): void {
  r.snowed = ITEM.ball.face;
  const { keep } = ITEM.ball;
  if (r.rail) r.rail.speed *= keep;
  else if (r.grounded) r.vel = v3(r.vel.x * keep, r.vel.y * keep, r.vel.z * keep);
  dropChain(r.score, r.events);
}

/** True when the rope is done. */
function stepRope(f: ItemField, q: Rope, riders: readonly Rider[], dt: number, mayHit: MayHit): boolean {
  const a = riders[q.by];
  const t = riders[q.target];
  const end = (type: 'dodge' | 'reeled'): true => {
    f.events.push({ type, by: q.by, target: q.target });
    return true;
  };
  q.t += dt;
  if (busy(a)) return end('dodge');
  if (q.phase === 'fly') {
    const k = Math.min(1, q.t / ITEM.rope.fly);
    const lift = Math.sin(Math.PI * k) * 1.5;
    q.tip = v3(a.pos.x + (t.pos.x - a.pos.x) * k, a.pos.y + CHEST + (t.pos.y - a.pos.y) * k + lift, a.pos.z + (t.pos.z - a.pos.z) * k);
    if (k < 1) return false;
    if (!t.grounded || busy(t) || !mayHit(q.by, q.target)) return end('dodge');
    q.phase = 'reel';
    q.t = 0;
    f.events.push({ type: 'hook', by: q.by, target: q.target });
    return false;
  }
  q.tip = v3(t.pos.x, t.pos.y + CHEST, t.pos.z);
  if (busy(t) || q.t > q.reel + ITEM.rope.patience) return end('dodge');
  // Pulled to a spot right beside the target, arriving at the same speed.
  const left = Math.max(0.12, q.reel - q.t);
  const dx = t.pos.x + q.side * ITEM.rope.beside - a.pos.x;
  const dz = t.pos.z - a.pos.z;
  const near = Math.hypot(dx, dz);
  if (near < 0.35 && a.grounded && t.grounded) {
    a.vel = { ...t.vel };
    return end('reeled');
  }
  if (a.rail) return false;
  const wx = t.vel.x + dx / left - a.vel.x;
  const wz = t.vel.z + dz / left - a.vel.z;
  const k = Math.min(1, (ITEM.rope.pull * dt) / Math.max(1e-6, Math.hypot(wx, wz)));
  a.vel.x += wx * k;
  a.vel.z += wz * k;
  return false;
}

/** Asked at the moment of contact: may this rider be hurt by that one right now? */
export type MayHit = (by: number, target: number) => boolean;

/** Advance everything in the air by one step. Call it once, after every rider has been stepped. */
export function stepItems(f: ItemField, riders: readonly Rider[], dt: number, mayHit: MayHit = () => true): void {
  f.events.length = 0;
  riders.forEach((r, i) => {
    if (!r.popped) return;
    r.popped = false;
    f.events.push({ type: 'pop', by: i, target: i });
  });
  f.balls = f.balls.filter((b) => !stepBall(f, b, riders, dt, mayHit));
  f.ropes = f.ropes.filter((q) => !stepRope(f, q, riders, dt, mayHit));
}
