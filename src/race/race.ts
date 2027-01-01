// A whole event: eight riders, a countdown, live positions, and a results table.
//
//   const race = new Race({ entrants: CAST, player: 0, mode: 'race', skill: 0.5, closeness: 0.6, seed: 1 });
//   race.step(input, 1 / 120);     // once per fixed step
//   race.standings                 // live order, best first
//   race.events                    // what happened in the last step
//
// The fight system comes in through bump events, lock, unlock, knockDown and boost.

import type { CastMember } from '../art/cast';
import { addMeter, crashScore } from '../sim/combo';
import { Input, NO_INPUT, Rider, TUNE, createRider, hitSolid, setDown, stepRider } from '../sim/rider';
import { START_SLOTS, Solid, TERRAIN, height, rescueAt, rng, surfaceAt, treesNear } from '../sim/terrain';
import { newAirTrick } from '../sim/tricks';
import { clamp, smooth } from '../sim/vec';
import { Brain } from './brain';
import { Personality, personalityOf } from './personality';

export type Mode = 'race' | 'tricks';
export type Phase = 'countdown' | 'running' | 'done';

export interface RaceSetup {
  entrants: CastMember[]; // may be more than the gate holds, then the seed picks who rides
  player: number | null; // index into entrants, or null to let all of them ride themselves
  mode: Mode;
  skill: number; // 0 easy to 1 hard, for the whole field
  closeness: number; // 0 rivals ignore the player, 1 they work hard to stay near
  seed: number;
  countdown?: number; // seconds
}

/** What put a rider down: one entry for every crash. */
export type Injury = 'tree' | 'rock' | 'tower' | 'wall' | 'landing' | 'rail' | 'crevasse' | 'knockdown';

/** A landed trick or a finished grind, with its points before the chain multiplies them. */
export interface BestTrick {
  name: string;
  points: number;
}

export const TEETH = 32;

export interface Racer {
  index: number; // place in racers, which is not the place in the roster
  entrant: number; // place in the roster the race was given
  member: CastMember;
  who: Personality;
  sim: Rider;
  brain: Brain;
  lastInput: Input; // what they pressed on the last step, for drawing and sound
  isPlayer: boolean;
  place: number; // 1 is first
  gap: number; // seconds behind the leader, or points behind in a trick event
  splits: number[]; // time at each checkpoint
  finishTime: number | null;
  crashes: number;
  injuries: Injury[]; // the cause of each crash, in order, always as many as crashes
  bestTrick: BestTrick | null;
  teeth: number;
  partner: number | null; // who they are locked together with
  spark: number; // seconds before another bump with anyone counts
}

export type RaceEvent =
  | { type: 'count'; left: number } // 3, 2, 1
  | { type: 'go' }
  | { type: 'bump'; a: number; b: number; force: number } // m/s of closing speed
  | { type: 'checkpoint'; who: number; index: number; place: number }
  | { type: 'pass'; who: number; place: number } // the player gained or lost a place
  | { type: 'down'; who: number } // knocked down by someone
  | { type: 'apart'; a: number; b: number; why: 'released' | 'crash' }
  | { type: 'finish'; who: number; place: number }
  | { type: 'done' };

export interface Result {
  place: number;
  index: number;
  member: CastMember;
  isPlayer: boolean;
  time: number | null; // null when the rider never made it down
  score: number;
  crashes: number;
  bestTrick: BestTrick | null; // null when nothing was landed
  injuries: Injury[]; // the cause of each crash, in order
  teeth: number; // left at the end, out of TEETH
}

const BODY = 0.55; // radius of a rider in a bump, in meters
const GRID = 20; // meters between the time marks used for gaps
const STUCK = 5; // seconds without progress before a rival is set back on the course
const WAIT = 45; // seconds the clock runs on after the player is down

/** How much of the best possible speed the event asks of the field. */
export const fieldEffort = (skill: number): number => 0.77 + 0.26 * clamp(skill, 0, 1);

/** Who rides: the player always, and others by the luck of the seed. Roster order is kept. */
function pickField(roster: CastMember[], player: number | null, room: number, seed: number): CastMember[] {
  if (roster.length <= room) return roster;
  const roll = rng(seed * 7919 + 13);
  const draw = roster.map((_, i) => ({ i, luck: i === player ? -1 : roll() }));
  const keep = new Set(draw.sort((a, b) => a.luck - b.luck).slice(0, room).map((d) => d.i));
  return roster.filter((_, i) => keep.has(i));
}

/** Why this rider went down on the step that just ran. */
function causeOf(s: Rider): Injury {
  if (s.events.includes('fell')) return 'crevasse';
  if (s.struck) {
    const hit = hitSolid(s) ?? nearestSolid(s);
    if (!hit) return 'wall';
    return TERRAIN.rocks.includes(hit) ? 'rock' : TERRAIN.towers.includes(hit) ? 'tower' : 'tree';
  }
  return s.events.includes('railEnd') ? 'rail' : 'landing';
}

/** The solid thing a rider was just pushed clear of, which leaves them right at its edge. */
function nearestSolid(s: Rider): Solid | null {
  return treesNear(s.pos.z).find((t) => Math.abs(Math.hypot(s.pos.x - t.x, s.pos.z - t.z) - t.radius - TUNE.bodyRadius) < 0.05) ?? null;
}

export class Race {
  readonly racers: Racer[];
  readonly events: RaceEvent[] = [];
  phase: Phase = 'countdown';
  time = 0; // seconds since the gate opened
  countdown: number;
  standings: Racer[];
  private readonly playerIndex: number | null; // among the racers, not the roster
  private readonly marks: number[][]; // for each rider, the time they passed each mark
  private readonly progress: { z: number; time: number }[];
  private readonly ease: number[];
  private readonly sims: Rider[];
  private order = 0;
  private counted = Infinity; // the last number called out
  private playerPlace = 0;

  constructor(readonly setup: RaceSetup) {
    const field = pickField(setup.entrants, setup.player, START_SLOTS.length, setup.seed);
    this.playerIndex = setup.player === null ? null : field.indexOf(setup.entrants[setup.player]);
    this.countdown = setup.countdown ?? 3;
    const hunger = setup.mode === 'tricks' ? 1 : 0;
    // The player starts in the middle of the gate, the rest fill up from the left.
    const middle = field.length >> 1;
    const rest = field.map((_, i) => i).filter((i) => i !== this.playerIndex);
    if (this.playerIndex !== null) rest.splice(middle, 0, this.playerIndex);
    this.racers = field.map((member, index) => {
      const slot = START_SLOTS[rest.indexOf(index)];
      const sim = createRider();
      sim.pos = { x: slot.x, y: height(slot.x, slot.z), z: slot.z };
      sim.yaw = slot.yaw;
      const who = personalityOf(member);
      return {
        index,
        entrant: setup.entrants.indexOf(member),
        member,
        who,
        sim,
        brain: new Brain(who, setup.seed * 101 + index * 17 + 3, slot.x - TERRAIN.centerX(slot.z), hunger),
        lastInput: NO_INPUT,
        isPlayer: index === this.playerIndex,
        place: index + 1,
        gap: 0,
        splits: [],
        finishTime: null,
        crashes: 0,
        injuries: [],
        bestTrick: null,
        teeth: TEETH,
        partner: null,
        spark: 0,
      };
    });
    this.standings = [...this.racers];
    this.marks = this.racers.map(() => []);
    this.progress = this.racers.map((r) => ({ z: r.sim.pos.z, time: 0 }));
    this.ease = this.racers.map(() => 0);
    this.sims = this.racers.map((r) => r.sim);
  }

  /** The racer for someone on the roster, or null if they sit this one out. */
  racerFor(entrant: number): Racer | null {
    return this.racers.find((r) => r.entrant === entrant) ?? null;
  }

  get player(): Racer | null {
    return this.playerIndex === null ? null : this.racers[this.playerIndex];
  }

  step(input: Input, dt: number): void {
    this.events.length = 0;
    if (this.phase === 'countdown') {
      this.countdown -= dt;
      const now = Math.ceil(this.countdown);
      if (this.countdown <= 0) {
        this.phase = 'running';
        this.events.push({ type: 'go' });
      } else if (now < this.counted) {
        this.counted = now;
        this.events.push({ type: 'count', left: now });
      }
      return;
    }
    this.time += dt;
    for (const r of this.racers) this.drive(r, input, dt);
    this.bumps(dt);
    this.holdPairs();
    this.rank();
    if (this.phase === 'running' && this.isOver()) {
      this.phase = 'done';
      this.events.push({ type: 'done' });
    }
  }

  private isOver(): boolean {
    if (this.racers.every((r) => r.finishTime !== null)) return true;
    const p = this.player;
    return p !== null && p.finishTime !== null && this.time > p.finishTime + WAIT;
  }

  private drive(r: Racer, input: Input, dt: number): void {
    const s = r.sim;
    r.lastInput = this.inputFor(r, input, dt);
    stepRider(s, r.lastInput, dt);
    if (s.events.includes('crash') || s.events.includes('fell')) {
      r.crashes++;
      r.injuries.push(causeOf(s));
      if (r.partner !== null) this.part(r, 'crash');
    }
    const trick = s.events.includes('trick') ? s.score.last : null;
    if (trick && trick.points > (r.bestTrick?.points ?? 0)) r.bestTrick = { name: trick.name, points: trick.points };
    const mark = Math.floor(s.pos.z / GRID);
    const marks = this.marks[r.index];
    while (marks.length <= mark) marks.push(this.time);
    const cp = TERRAIN.checkpoints[r.splits.length];
    if (cp && s.pos.z >= cp.z) {
      r.splits.push(this.time);
      this.events.push({ type: 'checkpoint', who: r.index, index: cp.index, place: r.place });
    }
    if (s.finished && r.finishTime === null) {
      r.finishTime = this.time;
      this.order++;
      this.events.push({ type: 'finish', who: r.index, place: this.order });
    }
    this.unstick(r);
  }

  private inputFor(r: Racer, input: Input, dt: number): Input {
    if (r.partner !== null) return NO_INPUT;
    if (r.finishTime !== null) return r.brain.cruise(r.sim, (r.index - (this.racers.length - 1) / 2) * 4.5);
    if (r.isPlayer) return input;
    if (this.time < r.who.reaction) return NO_INPUT;
    return r.brain.think(
      r.sim,
      {
        others: this.sims,
        effort: fieldEffort(this.setup.skill) + this.follow(r, dt),
        hunger: this.setup.mode === 'tricks' ? 1 : 0,
        leading: r.place === 1,
      },
      dt,
    );
  }

  /**
   * Keeping it close. A rival well ahead of the player relaxes a little and one well behind digs
   * in, both only through how hard they tuck. It changes slowly, each rival reacts at a different
   * distance, and it fades out over the last stretch so the finish is earned.
   */
  private follow(r: Racer, dt: number): number {
    const p = this.player;
    if (!p || this.setup.mode === 'tricks') return 0;
    const ahead = r.sim.pos.z - p.sim.pos.z;
    const slack = 25 + ((r.index * 37) % 45);
    const pull = ahead > 0 ? -0.15 * smooth((ahead - slack) / 260) : 0.12 * smooth((-ahead - slack) / 200);
    const home = ahead > 0 ? smooth((TERRAIN.finishZ - r.sim.pos.z) / 500) : 1;
    const goal = pull * this.setup.closeness * home;
    this.ease[r.index] += (goal - this.ease[r.index]) * Math.min(1, dt / 4);
    return this.ease[r.index];
  }

  /** A rival that gets nowhere is put back in the middle of the course. */
  private unstick(r: Racer): void {
    const p = this.progress[r.index];
    if (r.isPlayer || r.finishTime !== null || r.partner !== null || r.sim.pos.z > p.z + 6) {
      p.z = r.sim.pos.z;
      p.time = this.time;
    } else if (this.time - p.time > STUCK) {
      p.time = this.time;
      this.putBack(r.index);
    }
  }

  /** Set a rider down on the center line where they are, standing still. */
  putBack(index: number): void {
    const s = this.racers[index].sim;
    const z = s.pos.z;
    const x = TERRAIN.centerX(z);
    const at = surfaceAt(x, z) === 'gap' ? rescueAt(x, z) : { x, z };
    setDown(s, at.x, at.z, 0);
  }

  // ---------- contact ----------

  private bumps(dt: number): void {
    const list = this.racers;
    for (const r of list) r.spark = Math.max(0, r.spark - dt);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (a.partner === j) continue;
        const dx = b.sim.pos.x - a.sim.pos.x;
        const dz = b.sim.pos.z - a.sim.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 4 * BODY * BODY || Math.abs(a.sim.pos.y - b.sim.pos.y) > 1.7) continue;
        // Side by side if they are exactly on top of each other.
        const d = Math.sqrt(d2);
        const nx = d > 1e-4 ? dx / d : 1;
        const nz = d > 1e-4 ? dz / d : 0;
        const share = b.who.weight / (a.who.weight + b.who.weight); // how much of it a takes
        const overlap = 2 * BODY - d;
        this.push(a, -nx * overlap * share, -nz * overlap * share);
        this.push(b, nx * overlap * (1 - share), nz * overlap * (1 - share));
        const closing = (a.sim.vel.x - b.sim.vel.x) * nx + (a.sim.vel.z - b.sim.vel.z) * nz;
        if (closing <= 0) continue;
        // Soft shoulders: a shove to the side is lively, a hit from behind mostly evens out speed.
        const hit = closing * (1 + 0.5 * Math.abs(nx));
        this.shove(a, -nx * hit * share, -nz * hit * share);
        this.shove(b, nx * hit * (1 - share), nz * hit * (1 - share));
        if (closing > 0.8 && a.spark <= 0 && b.spark <= 0) {
          a.spark = b.spark = 0.5;
          this.events.push({ type: 'bump', a: i, b: j, force: closing });
        }
      }
    }
  }

  private push(r: Racer, dx: number, dz: number): void {
    if (r.sim.rail) return; // the rail holds them, balance takes the hit instead
    r.sim.pos.x += dx;
    r.sim.pos.z += dz;
    const floor = height(r.sim.pos.x, r.sim.pos.z);
    if (r.sim.grounded || r.sim.pos.y < floor) r.sim.pos.y = floor;
  }

  private shove(r: Racer, vx: number, vz: number): void {
    if (r.sim.rail) {
      r.sim.rail.balance = clamp(r.sim.rail.balance - vx * 0.08, -0.9, 0.9);
      return;
    }
    r.sim.vel.x += vx;
    r.sim.vel.z += vz;
  }

  // ---------- the way in for fights ----------

  /**
   * Lock two riders together. Both lose their controls and slide as one until unlock, or until
   * either of them crashes, which sends an 'apart' event with why set to 'crash'.
   */
  lock(a: number, b: number): boolean {
    const ra = this.racers[a];
    const rb = this.racers[b];
    if (a === b || ra.partner !== null || rb.partner !== null) return false;
    if (ra.sim.crashed > 0 || rb.sim.crashed > 0 || ra.sim.rail || rb.sim.rail) return false;
    if (ra.finishTime !== null || rb.finishTime !== null) return false;
    ra.partner = b;
    rb.partner = a;
    for (const r of [ra, rb]) {
      r.sim.charge = 0;
      r.sim.air = newAirTrick();
    }
    return true;
  }

  unlock(who: number): void {
    const r = this.racers[who];
    if (r.partner !== null) this.part(r, 'released');
  }

  private part(r: Racer, why: 'released' | 'crash'): void {
    const o = this.racers[r.partner!];
    r.partner = null;
    o.partner = null;
    // They start apart, so letting go is not a bump of its own.
    r.spark = o.spark = 0.5;
    this.events.push({ type: 'apart', a: r.index, b: o.index, why });
  }

  /** Keep each locked pair side by side, moving as one. */
  private holdPairs(): void {
    for (const a of this.racers) {
      if (a.partner === null || a.partner < a.index) continue;
      const b = this.racers[a.partner];
      const wa = a.who.weight / (a.who.weight + b.who.weight);
      const pa = a.sim.pos;
      const pb = b.sim.pos;
      const vel = {
        x: a.sim.vel.x * wa + b.sim.vel.x * (1 - wa),
        y: a.sim.vel.y * wa + b.sim.vel.y * (1 - wa),
        z: a.sim.vel.z * wa + b.sim.vel.z * (1 - wa),
      };
      const mid = { x: pa.x * wa + pb.x * (1 - wa), z: pa.z * wa + pb.z * (1 - wa) };
      const side = pa.x <= pb.x ? 1 : -1;
      const reach = BODY * 1.9;
      for (const [r, off] of [[a, -side * reach * (1 - wa)], [b, side * reach * wa]] as const) {
        const s = r.sim;
        s.vel = { ...vel };
        // Ease into place, so grabbing on does not teleport anyone.
        s.pos.x += (mid.x + off - s.pos.x) * 0.12;
        s.pos.z += (mid.z - s.pos.z) * 0.12;
        const floor = height(s.pos.x, s.pos.z);
        if (s.grounded || s.pos.y < floor) s.pos.y = floor;
      }
    }
  }

  /** Put a rider on the snow, as if they had crashed. keep is the share of speed left. */
  knockDown(who: number, keep = 0.4, seconds = TUNE.crashTime): void {
    const r = this.racers[who];
    const s = r.sim;
    if (r.partner !== null) this.part(r, 'released');
    s.vel = { x: s.vel.x * keep, y: s.vel.y * keep, z: s.vel.z * keep };
    s.crashed = seconds;
    s.struck = false;
    s.charge = 0;
    s.late = 0;
    if (s.rail) {
      s.rail = null;
      s.railWait = 1;
    }
    s.air = newAirTrick();
    crashScore(s.score, { push: () => 0 });
    r.crashes++;
    r.injuries.push('knockdown');
    this.events.push({ type: 'down', who });
  }

  /** A blow to the mouth. Fights call this, nothing else costs teeth. */
  loseTeeth(who: number, count = 1): void {
    const r = this.racers[who];
    r.teeth = Math.max(0, r.teeth - count);
  }

  /** A burst of speed along the direction of travel, and some meter. */
  boost(who: number, speed: number, meter = 0): void {
    const s = this.racers[who].sim;
    const v = Math.hypot(s.vel.x, s.vel.y, s.vel.z);
    if (v > 0.5) {
      const k = (v + speed) / v;
      s.vel = { x: s.vel.x * k, y: s.vel.y * k, z: s.vel.z * k };
    }
    if (meter > 0) addMeter(s.score, meter, s.events);
  }

  // ---------- who is winning ----------

  private rank(): void {
    const tricks = this.setup.mode === 'tricks';
    const points = (r: Racer): number => r.sim.score.total;
    this.standings.sort((a, b) => {
      if (tricks && points(a) !== points(b)) return points(b) - points(a);
      if (a.finishTime !== null || b.finishTime !== null) return (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity);
      return b.sim.pos.z - a.sim.pos.z;
    });
    const first = this.standings[0];
    this.standings.forEach((r, i) => {
      r.place = i + 1;
      if (tricks) r.gap = points(first) - points(r);
      else if (i === 0) r.gap = 0;
      else if (r.finishTime !== null) r.gap = r.finishTime - first.finishTime!;
      else r.gap = Math.max(0, this.time - (this.marks[first.index][Math.floor(r.sim.pos.z / GRID)] ?? this.time));
    });
    const p = this.player;
    if (!p) return;
    if (this.playerPlace !== 0 && p.place !== this.playerPlace && this.time > 4 && p.finishTime === null) {
      this.events.push({ type: 'pass', who: p.index, place: p.place });
    }
    this.playerPlace = p.place;
  }

  /**
   * Run the rest of the event at once, without drawing it, so the table holds real results.
   * Call it when the player skips ahead after finishing. Returns false if time ran out first.
   */
  settle(seconds = 180): boolean {
    for (let t = 0; t < seconds && this.phase !== 'done'; t += 1 / 120) this.step(NO_INPUT, 1 / 120);
    return this.phase === 'done';
  }

  results(): Result[] {
    return this.standings.map((r) => ({
      place: r.place,
      index: r.index,
      member: r.member,
      isPlayer: r.isPlayer,
      time: r.finishTime,
      score: r.sim.score.total,
      crashes: r.crashes,
      bestTrick: r.bestTrick,
      injuries: [...r.injuries],
      teeth: r.teeth,
    }));
  }
}
