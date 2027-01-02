// What a rival does with an item, whom they pick a fight with, and how they throw and block.
// Everything here ends in the same keys the player has: E, a steer into somebody, four directions.

import { DIRS, Dir, FIGHT, Fight, FightInput, NO_FIGHT_INPUT, falling, untilSnow } from '../sim/fight';
import { ITEM, ItemKind } from '../sim/items';
import type { Rider } from '../sim/rider';
import { RAILS, TERRAIN, rng } from '../sim/terrain';
import { clamp } from '../sim/vec';
import { aimAhead, toGap } from './loot';
import { roomToFight } from './room';

/** Habits, from the perk, the flaw and the bio on each cast card. */
export interface Habits {
  fights: number; // how many fights they look for in a race, about
  most: number; // and never more than this
  grudge: number; // 0..1, how likely they go after whoever hit them
  prey: 'any' | 'ahead' | 'leader' | 'weak'; // whom they like to pick
  swing: number; // seconds before they throw, plus up to as much again
  block: number; // chance to read a fresh blow
  backsOut: number; // chance to shake off a grab before the fight starts
  quits: number; // chance to bail after each blow they take
  waits: [number, number]; // seconds they sit on an item, least and most
  leaps: number; // chance to go over a lip with the other one still in their arms
  hangs: number; // chance to hold on all the way down to the snow
  saves: boolean; // keeps it for the last section
}

const PLAIN: Habits = { fights: 1, most: 3, grudge: 0.4, prey: 'any', swing: 0.5, block: 0.35, backsOut: 0, quits: 0, waits: [0.6, 4], leaps: 0.5, hangs: 0.2, saves: false };
const HABITS: Record<string, Partial<Habits>> = {
  moss: { fights: 0, backsOut: 0.75, quits: 0.4, grudge: 0.1, waits: [4, 9], block: 0.3, leaps: 0.1, hangs: 0 },
  serenity: { fights: 0.5, grudge: 0.95, swing: 0.4, block: 0.3, leaps: 0.5, hangs: 0.3 },
  vadim: { fights: 0.5, grudge: 0.9, swing: 0.7, block: 0.55, leaps: 0.7, hangs: 0.4 },
  bex: { fights: 0, backsOut: 0.45, quits: 0.35, grudge: 0.1, waits: [0, 0.4], block: 0.2, leaps: 0.2, hangs: 0 },
  duke: { fights: 1, prey: 'leader', quits: 0.2, swing: 0.45, block: 0.4, waits: [0.3, 2], leaps: 0.4, hangs: 0.1 },
  mabel: { fights: 1.3, prey: 'weak', swing: 0.4, block: 0.45, saves: true, leaps: 0.5, hangs: 0.2 },
  tori: { fights: 2, swing: 0.35, block: 0.45, leaps: 0.9, hangs: 0.6 },
  // A third fight would put him in the penalty box.
  joe: { fights: 2, most: 2, swing: 0.4, block: 0.4, waits: [0.3, 2], leaps: 0.8, hangs: 0.5 },
  brayden: { fights: 1.5, prey: 'ahead', swing: 0.35, block: 0.2, quits: 0.45, waits: [0.2, 2], leaps: 0.8, hangs: 0.1 },
};
export const habitsOf = (id: string): Habits => ({ ...PLAIN, ...HABITS[id] });

/** What a rival can see of the race. */
export interface Scene {
  riders: readonly Rider[];
  who: number;
  time: number;
  section: number; // which part of the course they are in
  leader: number;
  /** Free to be grabbed by this rival right now. */
  open(target: number): boolean;
  /** Fair to aim an item at right now. */
  fair(target: number): boolean;
}

const LOOK = 0.25; // seconds between two looks around
const CHASE = 7; // seconds before they give up on somebody
const ROOM = 270; // meters of whole snow a fight needs before the next crevasse

/** Meters of free snow ahead, up to the next lip. */
function toLip(z: number): number {
  return TERRAIN.kickers.reduce((n, k) => (k.z + k.length > z ? Math.min(n, k.z - z) : n), Infinity);
}

/** Seconds until this rider goes over the lip of a ramp or into a crevasse. */
export function untilEdge(r: Rider): number {
  const x = r.pos.x - TERRAIN.centerX(r.pos.z);
  const lip = TERRAIN.kickers.reduce((n, k) => {
    const end = k.z + k.length;
    return end > r.pos.z && Math.abs(x - k.x) < k.halfWidth + 1 ? Math.min(n, end - r.pos.z) : n;
  }, Infinity);
  return Math.min(lip, toGap(r.pos.z)) / Math.max(r.vel.z, 1);
}

const EDGE = 0.8; // seconds before a lip at which they let go, or take it along
const LET_GO = 0.55; // seconds before the snow at which the careful let go

export class Temper {
  /** Who they are after, to grab. */
  prey: number | null = null;
  grudge: number | null = null;
  started = 0;
  private readonly random: () => number;
  private wait = 0;
  private chased = 0;
  private nextFight: number;
  private useAt: number | null = null;
  private plan: Dir | null = null;
  private planAt = 0;
  private answer: Dir | null | undefined = undefined; // undefined until they have seen the blow coming
  private lastSeen: Dir | null = null;
  private asked = 0; // how often they have thought about backing out of this grab
  private over: boolean | null = null; // whether they take this fight over the lip ahead
  private brave: boolean | null = null; // and hold on until they land
  private taken = 0; // blows taken in this fight

  constructor(readonly habits: Habits, seed: number, private readonly skill: number) {
    this.random = rng(seed);
    this.nextFight = this.pause() * (0.3 + 0.7 * this.random());
  }

  private pause(): number {
    return this.habits.fights > 0 ? (110 / this.habits.fights) * (0.6 + 0.8 * this.random()) : Infinity;
  }

  /** Somebody hurt them. Some let it go. */
  hurtBy(who: number, time: number): void {
    if (this.random() > this.habits.grudge) return;
    this.grudge = who;
    this.nextFight = Math.min(this.nextFight, time + 2);
  }

  /** Look for somebody to grab. Sets prey, and the brain rides at them. */
  hunt(s: Scene, dt: number): void {
    const me = s.riders[s.who];
    if (this.prey !== null) {
      this.chased += dt;
      const t = s.riders[this.prey];
      const dz = t.pos.z - me.pos.z;
      if (this.chased > CHASE || dz > 30 || dz < -10 || !s.open(this.prey) || toGap(me.pos.z) < ROOM) {
        this.prey = null;
        this.nextFight = Math.max(this.nextFight, s.time + 6);
      }
      return;
    }
    if (s.time < this.nextFight || this.started >= this.habits.most) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = LOOK;
    if (!me.grounded || me.crashed > 0 || toGap(me.pos.z) < ROOM || toLip(me.pos.z) < 60) return;
    const near = s.riders.map((r, i) => ({ r, i, dz: r.pos.z - me.pos.z, dx: Math.abs(r.pos.x - me.pos.x) }))
      .filter((q) => q.i !== s.who && q.dz > -5 && q.dz < 20 && q.dx < 14 && s.open(q.i));
    if (!near.length) return;
    const score = (q: (typeof near)[number]): number => {
      let n = -Math.abs(q.dz) * 0.1 - q.dx * 0.1;
      if (q.i === this.grudge) n += 10;
      if (this.habits.prey === 'ahead' && q.dz > 0) n += 2;
      if (this.habits.prey === 'leader' && q.i === s.leader) n += 3;
      if (this.habits.prey === 'weak' && (q.r.snowed > 0 || Math.hypot(q.r.vel.x, q.r.vel.z) < Math.hypot(me.vel.x, me.vel.z) - 3)) n += 3;
      return n;
    };
    const pick = near.reduce((a, b) => (score(b) > score(a) ? b : a));
    if (!roomToFight(me, pick.r)) return;
    this.prey = pick.i;
    this.chased = 0;
  }

  /** In reach of their prey: is this the place? If the slope says no they let them go and try again further down. */
  ready(me: Rider, target: Rider, time: number): boolean {
    if (roomToFight(me, target)) return true;
    this.prey = null;
    this.nextFight = Math.max(this.nextFight, time + 2);
    return false;
  }

  /** They got hold of somebody, or somebody got hold of them. */
  fightStarts(mine: boolean, time: number): void {
    if (mine) {
      this.started++;
      this.grudge = null;
    }
    this.prey = null;
    this.nextFight = time + this.pause();
    this.plan = null;
    this.answer = undefined;
    this.lastSeen = null;
    this.asked = 0;
    this.over = this.brave = null;
    this.taken = 0;
  }

  /** The keys they press in a fight. */
  fists(f: Fight, side: 0 | 1, me: Rider): FightInput {
    const { habits } = this;
    const mine = f.attacker === side;
    // One more blow ends it, and it is theirs to throw.
    const last = mine && f.hits[side] === FIGHT.toWin - 1;
    const edge = me.grounded ? untilEdge(me) : Infinity;
    if (falling(f)) {
      this.brave ??= this.random() < habits.hangs;
      if (!this.brave && !(last && f.phase === 'windup') && untilSnow(me) < LET_GO) return { press: null, bail: true };
    } else {
      this.brave = null;
      if (edge > 3) this.over = null;
      else if (edge < EDGE && !(last && f.phase === 'windup')) {
        this.over ??= this.random() < habits.leaps;
        if (!this.over) return { press: null, bail: true };
      }
    }
    // Caught from behind, a wary one has the time to think twice.
    if (f.phase === 'grab' && !mine && this.asked < (f.loose > FIGHT.grabTime ? 2 : 1) && f.t > 0.3 + this.asked * 0.6) {
      this.asked++;
      if (this.random() < habits.backsOut) return { press: null, bail: true };
    }
    const taken = f.hits[side === 0 ? 1 : 0];
    if (taken > this.taken && f.phase === 'ready') {
      this.taken = taken;
      if (this.random() < habits.quits) return { press: null, bail: true };
    }
    if (f.phase === 'ready' && mine) {
      if (!this.plan) {
        this.plan = DIRS[Math.floor(this.random() * 4)];
        this.planAt = habits.swing * (1.25 - 0.5 * this.skill) * (1 + this.random());
      }
      // Hurry up with the last one when the ground is about to run out.
      if (f.t < this.planAt * (last && edge < 4 ? 0.4 : 1)) return NO_FIGHT_INPUT;
      const press = this.plan;
      this.plan = null;
      return { press, bail: false };
    }
    if (f.phase !== 'windup' || mine) {
      this.answer = undefined;
      return NO_FIGHT_INPUT;
    }
    if (this.answer === undefined) {
      // The same blow twice in a row is easy to read.
      const good = clamp(f.dir === this.lastSeen ? 0.8 : habits.block + (this.skill - 0.5) * 0.3, 0.05, 0.85);
      this.lastSeen = f.dir;
      this.answer = this.random() < good ? f.dir : DIRS[(DIRS.indexOf(f.dir) + 1 + Math.floor(this.random() * 3)) % 4];
    }
    if (f.t < 0.32 || this.answer === null) return NO_FIGHT_INPUT;
    const press = this.answer;
    this.answer = null;
    return { press, bail: false };
  }

  /** Whether to press E now, and at whom. Null keeps it. */
  useNow(kind: ItemKind, s: Scene): { target: number | null } | null {
    const me = s.riders[s.who];
    if (this.useAt === null) {
      const [least, most] = this.habits.waits;
      this.useAt = s.time + least + (most - least) * this.random();
    }
    if (s.time < this.useAt || me.crashed > 0) return null;
    if (this.habits.saves && s.section < TERRAIN.course.sections.length - 1) return null;
    const hit = this.choose(kind, s, me);
    if (hit) this.useAt = null;
    return hit;
  }

  private choose(kind: ItemKind, s: Scene, me: Rider): { target: number | null } | null {
    if (kind === 'airbag') return { target: null };
    if (kind === 'wax') {
      // On open snow, and not while lining up for something narrow.
      const rail = RAILS.some((r) => r.points[0].z > me.pos.z && r.points[0].z < me.pos.z + 60);
      return me.grounded && !rail && Math.hypot(me.vel.x, me.vel.z) < ITEM.wax.top - 8 ? { target: null } : null;
    }
    if (kind === 'snowball') {
      const target = aimAhead(s.riders, s.who, ITEM.ball.range * 0.8, 6, s.fair);
      return target === null ? null : { target };
    }
    // The rope ends in a fight, so it needs the room for one.
    if (!me.grounded || toGap(me.pos.z) < ROOM + 60) return null;
    const target = aimAhead(s.riders, s.who, ITEM.rope.range, 8, (i) => s.fair(i) && s.open(i) && s.riders[i].grounded && !s.riders[i].rail);
    if (target === null) return null;
    // The fight starts where the target is once they are reeled in.
    const t = s.riders[target];
    const reel = ITEM.rope.fly + ITEM.rope.reel + ITEM.rope.reelPer * Math.hypot(t.pos.x - me.pos.x, t.pos.z - me.pos.z);
    return roomToFight(t, me, reel) ? { target } : null;
  }
}
