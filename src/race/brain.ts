// A rival rider. It looks at the same snow the player does and answers with the same keys.
// It never touches the rider directly, so a rival can do nothing the player could not do.

import { Input, NO_INPUT, Rider, TUNE } from '../sim/rider';
import { RAILS, Solid, TERRAIN, height, normal, rng, surfaceAt } from '../sim/terrain';
import { KEY_J, KEY_K, KEY_L, TRICK, offBy } from '../sim/tricks';
import { clamp, smooth } from '../sim/vec';
import type { Personality } from './personality';

/** Something on the course worth riding to. Offsets are meters from the center line. */
interface Target {
  kind: 'ramp' | 'rail';
  from: number;
  to: number; // the lip of a ramp, or the far end of a rail
  clear: number; // z after which the rider is free to go elsewhere
  xFrom: number;
  xTo: number;
  hop: boolean; // needs a jump to get on
  leap?: { bridge: number | null }; // throws the rider over a crevasse, and where the bridge is if there is one
}

/** What a brain is told about the race. */
export interface Situation {
  others: readonly Rider[];
  effort: number; // share of the best tucked speed the rider tries to hold, before personality
  hunger: number; // 0 rides for time, 1 rides for points
  leading: boolean;
  daring?: number; // how big they go in a trick event, 1 is the usual
  prey?: Rider | null; // somebody to ride into and grab
}

interface AirPlan {
  halves: number;
  spinSide: number;
  flips: number;
  flipSide: number;
  keys: number;
  grabUntil: number; // seconds left before touchdown at which the grab is let go
  useSuper: boolean;
  armed: boolean;
}

/** A rock spine with a way on either side, and where it stands across the run. */
interface Fork {
  from: number;
  to: number;
  x: number;
  room: number;
  side: -1 | 1; // the way this rider means to go
}

const THINK = 0.12; // seconds between looks at the course ahead
const WALL = 4; // meters of groomed snow left free at the edge

/** Seconds until touchdown on the current path. */
export function timeToSnow(r: Rider): number {
  const dt = 0.05;
  for (let t = dt; t < 5; t += dt) {
    const y = r.pos.y + r.vel.y * t - 0.5 * TUNE.gravity * t * t;
    if (y <= height(r.pos.x + r.vel.x * t, r.pos.z + r.vel.z * t, r.pos.y)) return t;
  }
  return 5;
}

/** The speed a tucked rider settles at on the slope around z. */
function bestSpeed(z: number): number {
  const x = TERRAIN.centerX(z);
  const grade = (TERRAIN.baseHeight(x, z - 60) - TERRAIN.baseHeight(TERRAIN.centerX(z + 20), z + 20)) / 80;
  const pull = (TUNE.gravity * grade) / Math.hypot(1, grade) - TUNE.friction;
  return Math.sqrt(Math.max(pull, 1) / (TUNE.airDrag * TUNE.tuckDrag));
}

const MARK = 5; // meters between the speeds below
let marks: number[] = [];
let marksFor: unknown = null;

/**
 * The speed a rider who tucks all the way down has at z. After a steep drop that is far more than
 * the snow there would give, and a rider who sat up to it would lose everything the drop gave.
 */
function carried(z: number): number {
  if (marksFor !== TERRAIN) {
    marksFor = TERRAIN;
    marks = [];
    let v = 3;
    for (let q = 0; q < TERRAIN.finishZ + 50; q += MARK) {
      const drop = (TERRAIN.baseHeight(TERRAIN.centerX(q), q) - TERRAIN.baseHeight(TERRAIN.centerX(q + MARK), q + MARK)) / MARK;
      const long = Math.hypot(1, drop);
      const push = (TUNE.gravity * drop) / long - TUNE.friction - TUNE.airDrag * TUNE.tuckDrag * v * v;
      v = Math.sqrt(Math.max(9, v * v + 2 * push * MARK * long));
      marks.push(v);
    }
  }
  return marks[Math.max(0, Math.min(marks.length - 1, Math.round(z / MARK)))];
}

/** Slower than this, a rider takes the bridge and not the jump. */
const LEAP_SPEED = 21;

/** Whether a crevasse lies across the landing of a ramp, and the bridge over it. */
function leapAfter(x: number, lip: number): Target['leap'] {
  for (let d = 2; d < 50; d += 2) {
    if (surfaceAt(TERRAIN.centerX(lip + d) + x, lip + d) !== 'gap') continue;
    const deck = (TERRAIN.course.decks ?? []).find((q) => q.z < lip + d && q.z + q.length > lip + d);
    return { bridge: deck ? deck.x : null };
  }
  return undefined;
}

/** Which way the rider is going along the board. Either end can lead, and the one in front counts. */
function leading(r: Rider): number {
  // Too slow to glide, and only the front end pushes. Turn around if need be.
  if (Math.hypot(r.vel.x, r.vel.z) <= 4.5) return r.yaw;
  const way = Math.atan2(r.vel.x, r.vel.z);
  return Math.cos(r.yaw - way) >= 0 ? r.yaw : r.yaw + Math.PI;
}

/** A line through the bends that is straighter than the middle of the course. */
function racingLine(z: number): number {
  let sum = 0;
  for (let i = -3; i <= 3; i++) sum += TERRAIN.centerX(z + i * 32);
  const room = TERRAIN.halfWidth(z) - WALL - 4;
  return clamp(sum / 7 - TERRAIN.centerX(z), -room, room);
}

export class Brain {
  private readonly random: () => number;
  private readonly lane: number; // where this rider likes to be when nothing else matters
  private readonly plan: Target[];
  private readonly forks: Fork[];
  private next = 0;
  private aim = 0; // the offset being steered to
  private wait = 0;
  private solids: Solid[] = [];
  private airPlan: AirPlan | null = null;
  private airLeft = 0;
  private airCheck = 0;
  private wasFlying = false;
  private mood = 0;
  private moodZ = 0;
  private swapAt = 0.4;
  private timing = 0;

  constructor(readonly who: Personality, seed: number, startOffset: number, private readonly hunger: number) {
    this.random = rng(seed);
    this.lane = startOffset * 0.55;
    this.aim = startOffset;
    this.forks = (TERRAIN.course.spines ?? []).map((s) => ({
      from: s.path[0].z,
      to: s.path[s.path.length - 1].z + (s.apart ?? 0),
      x: s.path.reduce((a, p) => a + p.x, 0) / s.path.length,
      room: s.halfWidth + 4.5,
      side: this.random() < 0.5 ? -1 : 1,
    }));
    this.plan = this.makePlan();
  }

  /** Keeps an offset on the rider's own side of a spine, from well before it until the ways meet again. */
  private clearOf(x: number, z: number, near = 0): number {
    const f = this.forks.find((q) => z > q.from - near && z < q.to);
    if (!f) return x;
    return f.side < 0 ? Math.min(x, f.x - f.room) : Math.max(x, f.x + f.room);
  }

  /** Walk down the course once and choose which ramps and rails to hit. */
  private makePlan(): Target[] {
    const all: Target[] = [];
    for (const k of TERRAIN.kickers) {
      const play = Math.max(0, k.halfWidth - 2.5);
      // Everyone takes a ramp as wide as the course, each in their own lane.
      const x = k.halfWidth > 12 ? k.x + clamp(this.lane * 2, -play, play) : k.x + (this.random() * 2 - 1) * play;
      const lip = k.z + k.length;
      all.push({ kind: 'ramp', from: k.z, to: lip, clear: lip + 25, xFrom: x, xTo: x, hop: false, leap: leapAfter(x, lip) });
    }
    for (const rail of RAILS) {
      // A rock lip has a drop on one side, and a rider who slips off it ends up stuck against the face.
      if (rail.natural === 'rock') continue;
      const a = rail.points[0];
      const b = rail.points[rail.points.length - 1];
      all.push({
        kind: 'rail',
        from: a.z,
        to: b.z,
        clear: b.z + 4,
        xFrom: a.x - TERRAIN.centerX(a.z),
        xTo: b.x - TERRAIN.centerX(b.z),
        hop: a.y - height(a.x, a.z) > 0.45,
      });
    }
    for (let i = all.length - 1; i >= 0; i--) {
      const t = all[i];
      const mid = (t.from + t.to) / 2;
      const x = (t.xFrom + t.xTo) / 2;
      // Lips that are part of the split, and whatever lies on the other way down.
      if (Math.abs(this.clearOf(x, mid) - x) > 0.5) all.splice(i, 1);
      // Nobody aims for something far over their head. Those are reached by way of a ramp.
      else if (t.kind === 'rail' && this.highUp(t)) all.splice(i, 1);
    }
    all.sort((p, q) => p.from - q.from || this.random() - 0.5);
    const out: Target[] = [];
    let z = 0;
    let x = this.lane;
    const leaps = all.filter((t) => t.leap);
    for (const t of all) {
      // Nothing is worth missing the ramp over a crevasse for.
      if (!t.leap && leaps.some((l) => t.clear > l.from - 90 && t.from < l.clear + 20)) continue;
      if (t.leap) {
        out.push(t);
        z = t.clear;
        x = t.xTo;
        continue;
      }
      const shared = t.kind === 'ramp' && Math.abs(t.xFrom) < 30 && TERRAIN.kickers.some((k) => k.z === t.from && k.halfWidth > 12);
      const want = t.kind === 'ramp' ? this.who.ramps : this.who.rails;
      if (!shared && this.random() > want + (1 - want) * this.hunger * 0.8) continue;
      // Only if there is room to get across to it.
      if (t.from - z < 18 + Math.abs(t.xFrom - x) * 3.2) continue;
      out.push(t);
      z = t.clear;
      x = t.xTo;
    }
    return out;
  }

  private highUp(t: Target): boolean {
    const x = TERRAIN.centerX(t.from) + t.xFrom;
    const rail = RAILS.find((r) => r.points[0].z === t.from);
    return !!rail && rail.points[0].y - TERRAIN.baseHeight(x, t.from) > 2;
  }

  /** How far the rider has to be aimed off the center line at z to follow the plan. */
  private goalAt(z: number, speed: number): { x: number; pull: number } {
    const t = this.plan[this.next];
    const free = clamp(racingLine(z) + this.lane * 0.5, -TERRAIN.halfWidth(z) + WALL, TERRAIN.halfWidth(z) - WALL);
    if (!t) return { x: free, pull: 0.12 };
    const lead = clamp(speed * 2.6, 45, 110);
    const near = smooth((z - (t.from - lead)) / (lead * 0.5));
    const along = clamp((z - t.from) / (t.to - t.from), 0, 1);
    let x = t.xFrom + (t.xTo - t.xFrom) * along;
    if (t.leap && t.leap.bridge !== null && speed < LEAP_SPEED && z < t.to) x = t.leap.bridge;
    return { x: free + (x - free) * near, pull: 0.12 + near * 1.4 };
  }

  private look(r: Rider, s: Situation, off: number, speed: number, ahead: number): void {
    const z = r.pos.z;
    const far = clamp(speed * 2.2, 30, 95);
    this.solids.length = 0;
    for (let b = z + 10; b < z + far + 30; b += 60) for (const o of TERRAIN.solidsNear(b)) this.solids.push(o);
    const prey = s.prey ?? null;
    const goal = prey ? { x: prey.pos.x - TERRAIN.centerX(prey.pos.z), pull: 1.2 } : this.goalAt(z + ahead, speed);
    const w = TERRAIN.halfWidth(z + ahead) - WALL + 2;
    // Crevasses ahead that no ramp is about to carry the rider over.
    const t = this.plan[this.next];
    const leaping = t?.leap && speed >= LEAP_SPEED && z > t.from - far;
    const open: number[] = [];
    if (TERRAIN.course.gaps && !leaping) for (let d = 4; d < far; d += 5) open.push(d);
    const ramp = t?.kind === 'ramp' && z > t.from - far ? t : null;
    const solid: number[] = [];
    if (TERRAIN.course.blocks?.length || this.forks.length) for (let d = 3; d < far; d += 4) if (!ramp || z + d < ramp.from) solid.push(d);
    // Once the spine is beside the rider there is no changing sides.
    for (const f of this.forks) if (z > f.from && z < f.to) f.side = off < f.x ? -1 : 1;
    let best = Infinity;
    let pick = this.aim;
    const closeTo = TERRAIN.halfWidth(z) + 4;
    for (let i = -19; i <= 19; i++) {
      const x = this.clearOf(clamp(goal.x + i * 2, -w, w), z + ahead, 130);
      let cost = Math.abs(x - goal.x) * goal.pull + Math.abs(x - this.aim) * 0.05;
      const at = (d: number): number => x + (off - x) * Math.exp(-d / (ahead * 0.75));
      for (const o of this.solids) {
        const d = o.z - z;
        if (d < -1 || d > far) continue;
        const ox = o.x - TERRAIN.centerX(o.z);
        if (Math.abs(ox) > closeTo + 6) continue;
        const gap = Math.abs(at(d) - ox) - o.radius;
        if (gap < 2.6) cost += (2.6 - gap) * 30 * (1.3 - d / far);
      }
      for (const d of open) if (surfaceAt(TERRAIN.centerX(z + d) + at(d), z + d) === 'gap') cost += 25 * (1.3 - d / far);
      for (const d of solid) if (TERRAIN.barrierAt(TERRAIN.centerX(z + d) + at(d), z + d)) cost += 25 * (1.3 - d / far);
      for (const o of s.others) {
        if (o === r || o === prey) continue;
        const d = o.pos.z - z;
        if (d < -2 || d > 32) continue;
        // Only riders being caught matter.
        const closing = speed - Math.hypot(o.vel.x, o.vel.z);
        if (d > 5 && closing < 1 && o.crashed <= 0) continue;
        const gap = Math.abs(at(d) - (o.pos.x - TERRAIN.centerX(o.pos.z)));
        if (gap < 2.4) cost += (2.4 - gap) * (o.crashed > 0 ? 10 : 5 * (1.15 - this.who.elbows));
      }
      if (cost < best) {
        best = cost;
        pick = x;
      }
    }
    this.aim = pick;
  }

  think(r: Rider, s: Situation, dt: number): Input {
    const z = r.pos.z;
    const speed = Math.hypot(r.vel.x, r.vel.z);
    while (this.plan[this.next] && z > this.plan[this.next].clear) {
      this.next++;
      this.timing = (this.random() - 0.3) * 0.16 * (1 - this.who.flair);
    }
    if (r.rail) return this.onRail(r, s, dt);
    if (!r.grounded) return this.inAir(r, s, dt);
    this.wasFlying = false;
    this.airPlan = null;

    const off = r.pos.x - TERRAIN.centerX(z);
    const t = this.plan[this.next];
    // Look closer when lining up, farther when just riding.
    const lining = t !== undefined && z > t.from - speed * 1.3 && z < t.to;
    const ahead = clamp(speed * (lining && t.kind === 'rail' ? 0.45 : 0.75), 9, 30);
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = THINK;
      this.look(r, s, off, speed, ahead);
    }

    const tx = TERRAIN.centerX(z + ahead) + this.aim;
    // Never cut across the slope harder than this, however far away the goal is.
    const course = Math.atan2(TERRAIN.centerSlope(z), 1);
    let turn = clamp(Math.atan2(tx - r.pos.x, ahead) - course, -0.65, 0.65);
    if (speed < 6) {
      // Up against something: go along it, not into it. Rolling back up the hill: point straight down it.
      if (TERRAIN.barrierAt(r.pos.x + Math.sin(course) * 2, z + 2)) turn = tx < r.pos.x ? -1.35 : 1.35;
      else if (r.vel.z < -0.5) turn = 0;
    }
    const want = course + turn;
    const n = normal(r.pos.x, z);
    const err = offBy(want - leading(r) - n.x * 0.12, Math.PI * 2);
    const steer = clamp(-err * 3.2, -1, 1);

    if (z > this.moodZ) {
      this.moodZ = z + 250 + this.random() * 200;
      this.mood = (this.random() - 0.5) * 0.04;
    }
    // On the big mountain speed lost in a drop is missed for the rest of it, so sitting up costs twice.
    const asked = TERRAIN.course.look ? 1 - (1 - s.effort) * 0.65 : s.effort;
    const effort = asked + this.who.pace + this.mood + (s.leading ? this.who.leadPace : 0);
    if (s.prey) return this.chase(r, s.prey, steer, speed);
    const pace = effort >= 1 ? Infinity : Math.max(bestSpeed(z), carried(z)) * effort;
    const full = Math.hypot(speed, r.vel.y);
    const travel = Math.atan2(r.vel.x, r.vel.z);
    const astray = speed > 6 ? Math.abs(offBy(want - travel, Math.PI * 2)) : 0;
    return {
      ...NO_INPUT,
      steer,
      tuck: full < pace && astray < 0.5,
      brake: astray > 0.6 && speed > 20,
      jump: this.crouch(r, t, speed),
    };
  }

  /** Get beside somebody, then lean in hard. */
  private chase(r: Rider, prey: Rider, steer: number, speed: number): Input {
    const dz = prey.pos.z - r.pos.z;
    const dx = prey.pos.x - r.pos.x;
    const close = Math.abs(dz) < 3 && Math.abs(dx) < 3.2;
    const faster = speed - Math.hypot(prey.vel.x, prey.vel.z);
    return { ...NO_INPUT, steer: close ? (dx > 0 ? -1 : 1) : steer, tuck: dz > 0.5 && faster < 6, brake: dz < -0.8 && faster > -3 };
  }

  /** Hold the crouch into a lip or a rail, and let go at the right moment. */
  private crouch(r: Rider, t: Target | undefined, speed: number): boolean {
    if (!t || speed < 9) return false;
    const off = r.pos.x - TERRAIN.centerX(r.pos.z);
    if (t.kind === 'ramp') {
      if (Math.abs(off - t.xTo) > 7) return false;
      const d = t.to - r.pos.z;
      const go = speed * (0.03 + Math.max(0, this.timing));
      return d > go && d < speed * (0.66 + this.timing);
    }
    if (!t.hop || r.pos.z > t.from || Math.abs(off - t.xFrom) > 2.5) return false;
    const d = t.from - r.pos.z;
    return d > speed * 0.5 && d < speed * 0.72;
  }

  private onRail(r: Rider, s: Situation, dt: number): Input {
    const g = r.rail!;
    this.wasFlying = false;
    this.airPlan = null;
    let trick = 0;
    this.swapAt -= dt;
    if (this.swapAt <= 0 && Math.abs(g.balance) < 0.3) {
      // A key has to come up again before it counts as a new press.
      if (this.swapAt > -0.06) trick = [KEY_J, KEY_K, KEY_L][Math.floor(g.meters) % 3];
      else this.swapAt = 0.7 + (1 - this.who.flair * (0.5 + 0.5 * s.hunger) * Math.min(1, s.daring ?? 1)) * 2.5 + this.random() * 0.5;
      if (this.who.flair < 0.2) trick = 0;
    }
    return { ...NO_INPUT, steer: clamp(-g.balance * 5, -1, 1), trick };
  }

  private planAir(r: Rider, s: Situation, left: number): AirPlan {
    const { flair, slips } = this.who;
    const plan: AirPlan = { halves: 0, spinSide: this.random() < 0.5 ? -1 : 1, flips: 0, flipSide: this.random() < 0.5 ? -1 : 1, keys: 0, grabUntil: 0.42, useSuper: false, armed: false };
    const daring = s.daring ?? 1;
    const nerve = clamp((flair + s.hunger * 0.25 * (0.3 + flair)) * daring, 0, Math.max(1, daring));
    // Seconds kept in hand. Bold riders cut it fine.
    const spare = left - (0.5 - nerve * 0.22);
    if (spare < 0.35) return plan;
    if (r.score.lit > 0 && flair > 0.3 && spare > 0.9 && daring > 0.5) {
      plan.useSuper = true;
      plan.grabUntil = 0.5;
      return plan;
    }
    // The boldest never settle for a small one.
    const low = clamp((daring - 1) * 0.7, 0, 0.7);
    const most = Math.floor((spare * TRICK.spinRate) / Math.PI);
    if (this.random() < 0.25 + nerve * 0.7) plan.halves = Math.min(most, 1 + Math.floor((low + (1 - low) * this.random()) * (1 + nerve * 5)));
    if (this.random() < nerve * 0.75) plan.flips = Math.min(Math.floor((spare * TRICK.flipRate) / (Math.PI * 2)), 1 + Math.floor(this.random() * (0.5 + nerve * 1.5)));
    if (this.random() < 0.45 + nerve * 0.5) {
      const grabs = [KEY_J, KEY_K, KEY_L, KEY_J | KEY_K, KEY_K | KEY_L, KEY_J | KEY_L];
      plan.keys = grabs[Math.floor(this.random() * (nerve > 0.4 ? 6 : 3))];
    }
    // Now and then a rider hangs on too long.
    if (plan.keys && this.random() < slips) plan.grabUntil = 0;
    return plan;
  }

  private inAir(r: Rider, s: Situation, dt: number): Input {
    if (!this.wasFlying) {
      this.wasFlying = true;
      this.airLeft = timeToSnow(r);
      this.airCheck = 0.1;
      this.airPlan = this.planAir(r, s, this.airLeft);
    }
    this.airLeft -= dt;
    this.airCheck -= dt;
    if (this.airCheck <= 0) {
      this.airCheck = 0.1;
      this.airLeft = timeToSnow(r);
    }
    const p = this.airPlan!;
    // Keys have to be seen up once before a flip or spin can start.
    if (!p.armed) {
      p.armed = true;
      return NO_INPUT;
    }
    const a = r.air;
    const spinning = Math.abs(a.spin) < (p.halves - 0.7) * Math.PI && this.airLeft > 0.25;
    const flipping = Math.abs(a.flip) < (p.flips - 0.6) * Math.PI * 2 && this.airLeft > 0.4;
    const grab = this.airLeft > p.grabUntil;
    return {
      steer: p.halves > 0 && spinning ? p.spinSide : 0,
      tuck: p.flips > 0 && flipping && p.flipSide > 0,
      brake: p.flips > 0 && flipping && p.flipSide < 0,
      jump: false,
      trick: grab && !p.useSuper ? p.keys : 0,
      super: grab && p.useSuper,
    };
  }

  /** After the line: fan out, slow down and roll to a stop in front of the crowd. */
  cruise(r: Rider, lane: number): Input {
    if (!r.grounded) return NO_INPUT;
    const speed = Math.hypot(r.vel.x, r.vel.z);
    const past = r.pos.z - TERRAIN.finishZ;
    const want = Math.atan2(TERRAIN.centerX(r.pos.z + 18) + lane - r.pos.x, 18);
    const err = offBy(want - leading(r), Math.PI * 2);
    const goal = clamp(26 * (1 - past / 110), 0, 30);
    return { ...NO_INPUT, steer: speed > 1 ? clamp(-err * 3, -1, 1) : 0, brake: speed > goal };
  }
}
