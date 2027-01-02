// A whole event: eight riders, a countdown, live positions, and a results table.
//
//   const race = new Race({ entrants: CAST, player: 0, mode: 'race', skill: 0.5, closeness: 0.6, seed: 1 });
//   race.step(input, 1 / 120);     // once per fixed step
//   race.standings                 // live order, best first
//   race.events                    // what happened in the last step
//
// A race also hands out items from the crates and runs every fight: see loot.ts for who gets what,
// temper.ts for what rivals do with it, and sim/items.ts and sim/fight.ts for what it does to people.

import type { CastMember } from '../art/cast';
import { addMeter, crashScore } from '../sim/combo';
import { FIGHT, Fight, FightEvent, FightInput, NO_FIGHT_INPUT, newFight, startGrab, stepLocked, tryGrab } from '../sim/fight';
import { ITEM, ItemEvent, ItemField, ItemKind, newItemField, stepItems, useItem } from '../sim/items';
import { Input, NO_INPUT, Rider, TUNE, createRider, hitSolid, setDown, stepRider } from '../sim/rider';
import { START_SLOTS, Solid, TERRAIN, height, rescueAt, rng, surfaceAt, treesNear } from '../sim/terrain';
import { newAirTrick } from '../sim/tricks';
import { clamp, smooth } from '../sim/vec';
import { Brain } from './brain';
import { CrateField } from './crates';
import { LOOT, aimAhead, bandOf, drawItem, toGap } from './loot';
import { roomToFight } from './room';
import { Personality, personalityOf } from './personality';
import { Scene, Temper, habitsOf } from './temper';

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
  items?: boolean; // crates on the course, on if left out. Trick events never have them
  fights?: boolean; // riders can grab each other, on if left out
}

/** The player's keys besides the riding. */
export interface Act {
  item: boolean; // only on the step E goes down
  fist: FightInput;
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
  fight: Fight | null; // the fight they are in
  side: 0 | 1; // which of the two in that fight they are
  spark: number; // seconds before another bump with anyone counts
  item: ItemKind | null; // what they hold
  itemWait: number; // seconds until it can be used
  mercy: number; // seconds in which nothing can hit them
  fought: number; // when their last fight ended
  temper: Temper;
}

export type RaceEvent =
  | { type: 'count'; left: number } // 3, 2, 1
  | { type: 'go' }
  | { type: 'bump'; a: number; b: number; force: number } // m/s of closing speed
  | { type: 'checkpoint'; who: number; index: number; place: number }
  | { type: 'pass'; who: number; place: number } // the player gained or lost a place
  | { type: 'down'; who: number } // knocked down by someone
  | { type: 'apart'; a: number; b: number; why: 'released' | 'crash' }
  | { type: 'crate'; who: number; item: ItemKind }
  | ({ kind: ItemEvent['type']; type: 'item' } & Pick<ItemEvent, 'by' | 'target'>)
  | { type: 'fight'; a: number; b: number; f: Fight; events: FightEvent[] } // a is side 0 of the fight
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
const WARY = 0.35; // how much of a hit from behind someone wary still takes
const GRID = 20; // meters between the time marks used for gaps
const STUCK = 5; // seconds without progress before a rival is set back on the course
const CALM = 5; // seconds after the gate opens in which nobody can be grabbed
const REST = 28; // seconds after a fight in which no rival goes for that rider
const WAIT = 60; // seconds the clock runs on after the player is down

/** Is the first one coming at the other from the back? Straight beside them does not count. */
const behind = (r: Rider, of: Rider): boolean => {
  const [x, z] = [of.pos.x - r.pos.x, of.pos.z - r.pos.z];
  return x * of.vel.x + z * of.vel.z > 0.5 * Math.hypot(x, z) * Math.hypot(of.vel.x, of.vel.z);
};

/** How big rivals go in a trick event: small tricks on Easy, everything they have on Brutal. */
export const daringAt = (skill: number): number => (skill < 0.45 ? Math.max(0.1, 1 + (skill - 0.45) * 2.6) : 1 + (skill - 0.45) * 1.65);
const TRICK_PACE = 0.45;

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
  /** Snowballs and ropes in the air. */
  readonly items: ItemField = newItemField();
  /** The crates, or null when there are none. Hand crates.open to world.crates. */
  readonly crates: CrateField | null;
  private readonly bouts = new Map<number, Fight>(); // one for every two riders who have met
  private readonly luck: () => number;
  private playerAimed = -Infinity; // when a rival last aimed an item at the player
  private order = 0;
  private counted = Infinity; // the last number called out
  private playerPlace = 0;

  constructor(readonly setup: RaceSetup) {
    const field = pickField(setup.entrants, setup.player, START_SLOTS.length, setup.seed);
    this.playerIndex = setup.player === null ? null : field.indexOf(setup.entrants[setup.player]);
    this.countdown = setup.countdown ?? 3;
    this.luck = rng(setup.seed * 6151 + 29);
    this.crates = setup.mode === 'race' && setup.items !== false ? new CrateField(TERRAIN.crates) : null;
    const hunger = setup.mode === 'tricks' ? Math.min(1.2, daringAt(setup.skill)) : 0;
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
        fight: null,
        side: 0,
        spark: 0,
        item: null,
        itemWait: 0,
        mercy: 0,
        fought: -Infinity,
        temper: new Temper(habitsOf(member.id), setup.seed * 211 + index * 23 + 5, setup.skill),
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

  step(input: Input, dt: number, act?: Act): void {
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
    const fist = act?.fist ?? NO_FIGHT_INPUT;
    for (const r of this.racers) this.drive(r, input, dt, fist);
    for (const r of this.racers) this.after(r);
    for (const r of this.racers) if (r.fight && r.side === 0) this.judge(r.fight, r, this.racers[r.partner!]);
    this.bumps(dt);
    this.useItems(act?.item ?? false, dt);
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

  /** Move a rider one step, or a locked pair when the first of the two comes up. */
  private drive(r: Racer, input: Input, dt: number, fist: FightInput): void {
    r.mercy = Math.max(0, r.mercy - dt);
    if (!r.fight) {
      r.lastInput = this.inputFor(r, input, dt);
      stepRider(r.sim, r.lastInput, dt);
      return;
    }
    r.lastInput = NO_INPUT;
    if (r.side !== 0) return;
    const o = this.racers[r.partner!];
    const fists = [r, o].map((q) => (q.isPlayer ? fist : q.temper.fists(r.fight!, q.side))) as [FightInput, FightInput];
    stepLocked(r.fight, [r.sim, o.sim], fists, dt);
  }

  /** Everything to note about a rider once they have moved. */
  private after(r: Racer): void {
    const s = r.sim;
    if (s.events.includes('crash') || s.events.includes('fell')) {
      r.crashes++;
      // A knockdown throws one of the two, and only that one is down because of it.
      r.injuries.push(r.fight?.events.includes('knockdown') ? 'knockdown' : causeOf(s));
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
    if (r.finishTime !== null) return r.brain.cruise(r.sim, (r.index - (this.racers.length - 1) / 2) * 4.5);
    if (r.isPlayer) return input;
    if (this.time < r.who.reaction) return NO_INPUT;
    const tricks = this.setup.mode === 'tricks';
    return r.brain.think(
      r.sim,
      {
        others: this.sims,
        prey: this.hunt(r, dt),
        // In a trick event the level shows in the tricks and not in the speed.
        effort: tricks ? fieldEffort(TRICK_PACE) : fieldEffort(this.setup.skill) + this.follow(r, dt),
        hunger: tricks ? 1 : 0,
        daring: tricks ? daringAt(this.setup.skill) : 1,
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
    for (const f of this.bouts.values()) if (f.phase === 'apart') f.rest = Math.max(0, f.rest - dt);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (a.partner === j) continue;
        if (this.grab(a, b)) continue;
        const dx = b.sim.pos.x - a.sim.pos.x;
        const dz = b.sim.pos.z - a.sim.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 4 * BODY * BODY || Math.abs(a.sim.pos.y - b.sim.pos.y) > 1.7) continue;
        // Side by side if they are exactly on top of each other.
        const d = Math.sqrt(d2);
        const nx = d > 1e-4 ? dx / d : 1;
        const nz = d > 1e-4 ? dz / d : 0;
        let share = b.who.weight / (a.who.weight + b.who.weight); // how much of it a takes
        if (a.who.wary && behind(b.sim, a.sim)) share *= WARY;
        else if (b.who.wary && behind(a.sim, b.sim)) share = 1 - (1 - share) * WARY;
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

  // ---------- fights ----------

  /** The fight between these two, with the player first if it is one of them. */
  private bout(a: Racer, b: Racer): { f: Fight; pair: [Racer, Racer] } {
    const pair: [Racer, Racer] = b.isPlayer || (!a.isPlayer && b.index < a.index) ? [b, a] : [a, b];
    const key = pair[0].index * this.racers.length + pair[1].index;
    let f = this.bouts.get(key);
    if (!f) this.bouts.set(key, (f = newFight()));
    return { f, pair };
  }

  private canGrab(a: Racer, b: Racer): boolean {
    return this.setup.fights !== false && this.time > CALM && a.partner === null && b.partner === null && a.finishTime === null && b.finishTime === null;
  }

  /** Whom a rival may go for. Nobody is dragged from one fight into the next. */
  private openTo(r: Racer, target: number): boolean {
    const t = this.racers[target];
    if (!this.canGrab(r, t) || t.sim.crashed > 0 || t.sim.ghost > 0 || this.bout(r, t).f.rest > 0) return false;
    return this.time > t.fought + REST;
  }

  /** Two riders side by side: does one steer into the other? */
  private grab(a: Racer, b: Racer): boolean {
    if (!this.canGrab(a, b)) return false;
    if (Math.abs(a.sim.pos.z - b.sim.pos.z) > FIGHT.reach || Math.abs(a.sim.pos.x - b.sim.pos.x) > FIGHT.reach) return false;
    const { f, pair } = this.bout(a, b);
    // Rivals steer hard all day long without meaning anything by it.
    const means = (r: Racer, o: Racer): Input => (r.isPlayer || r.temper.prey === o.index ? r.lastInput : NO_INPUT);
    const inputs: [Input, Input] = [means(pair[0], pair[1]), means(pair[1], pair[0])];
    if (!tryGrab(f, [pair[0].sim, pair[1].sim], inputs)) return false;
    const starter = pair[f.attacker];
    if (!starter.isPlayer && !starter.temper.ready(starter.sim, pair[1 - f.attacker].sim, this.time)) {
      Object.assign(f, newFight());
      return false;
    }
    this.lock(f, pair);
    return true;
  }

  /** Lock two riders together, whatever is between them. The rope does this, and so can a test or a film. */
  startFight(attacker: number, target: number): boolean {
    const a = this.racers[attacker];
    const b = this.racers[target];
    if (a === b || !this.canGrab(a, b)) return false;
    const { f, pair } = this.bout(a, b);
    if (!startGrab(f, [pair[0].sim, pair[1].sim], pair[0] === a ? 0 : 1)) return false;
    this.lock(f, pair);
    return true;
  }

  private lock(f: Fight, pair: [Racer, Racer]): void {
    pair.forEach((r, i) => {
      r.fight = f;
      r.side = i as 0 | 1;
      r.partner = pair[1 - i].index;
      r.sim.air = newAirTrick();
      r.temper.fightStarts(f.attacker === i, this.time);
    });
    // Nobody is reeled in by two people at once.
    const both = [pair[0].index, pair[1].index];
    this.items.ropes = this.items.ropes.filter((q) => !both.includes(q.by) && !both.includes(q.target));
    this.events.push({ type: 'fight', a: both[0], b: both[1], f, events: [...f.events] });
  }

  /** What the step that just ran did to a locked pair. */
  private judge(f: Fight, a: Racer, b: Racer): void {
    if (!f.events.length) return;
    this.events.push({ type: 'fight', a: a.index, b: b.index, f, events: [...f.events] });
    if (f.events.includes('hit')) this.loseTeeth((f.attacker === 0 ? b : a).index);
    if (f.events.includes('knockdown')) {
      const [loser, winner] = f.loser === 0 ? [a, b] : [b, a];
      this.loseTeeth(loser.index, 2);
      loser.temper.hurtBy(winner.index, this.time);
      this.events.push({ type: 'down', who: loser.index });
    }
    if (f.phase !== 'apart') return;
    for (const r of [a, b]) {
      r.fight = null;
      r.partner = null;
      // They start apart, so letting go is not a bump of its own.
      r.spark = 0.5;
      r.mercy = LOOT.mercy;
      r.fought = this.time;
    }
    const crash = f.events.includes('knockdown') || f.events.includes('pileUp');
    this.events.push({ type: 'apart', a: a.index, b: b.index, why: crash ? 'crash' : 'released' });
  }

  // ---------- items ----------

  private sceneFor(r: Racer): Scene {
    return {
      riders: this.sims,
      who: r.index,
      time: this.time,
      section: TERRAIN.sectionAt(r.sim.pos.z),
      leader: this.standings[0].index,
      open: (i) => this.openTo(r, i),
      fair: (i) => this.mayHit(r.index, i) && (!this.racers[i].isPlayer || this.time > this.playerAimed + LOOT.spare),
    };
  }

  /** Whom this rival is after, for the brain to ride at. */
  private hunt(r: Racer, dt: number): Rider | null {
    if (this.setup.fights === false) return null;
    r.temper.hunt(this.sceneFor(r), dt);
    return r.temper.prey === null ? null : this.sims[r.temper.prey];
  }

  /** May this rider be hurt by an item at this moment? */
  private mayHit(_by: number, target: number): boolean {
    const t = this.racers[target];
    const s = t.sim;
    if (t.mercy > 0 || t.partner !== null || t.finishTime !== null || s.crashed > 0 || s.ghost > 0 || s.pit) return false;
    return toGap(s.pos.z) > Math.hypot(s.vel.x, s.vel.z) * LOOT.brink;
  }

  private useItems(pressed: boolean, dt: number): void {
    if (!this.crates) return;
    stepItems(this.items, this.sims, dt, (by, target) => this.mayHit(by, target));
    for (const r of this.racers) {
      r.itemWait = Math.max(0, r.itemWait - dt);
      if (!r.item || r.itemWait > 0 || r.partner !== null || r.finishTime !== null) continue;
      if (r.isPlayer) {
        if (pressed) this.use(r, r.item, this.playerAim(r, r.item));
        continue;
      }
      const go = r.temper.useNow(r.item, this.sceneFor(r));
      if (go) this.use(r, r.item, go.target);
    }
    for (const e of this.items.events) {
      this.events.push({ type: 'item', kind: e.type, by: e.by, target: e.target });
      if (e.target === null || e.target === e.by) continue;
      const t = this.racers[e.target];
      if (e.type === 'splat' || e.type === 'pop') {
        t.mercy = LOOT.mercy;
        t.temper.hurtBy(e.by, this.time);
      } else if (e.type === 'reeled') {
        // A rival lets go of the rope where a fight could not last.
        const [by, to] = [this.racers[e.by], this.racers[e.target]];
        if (by.isPlayer || roomToFight(by.sim, to.sim)) this.startFight(e.by, e.target);
      }
    }
    for (const { who } of this.crates.step(this.sims, dt, (i) => this.racers[i].item === null && this.racers[i].finishTime === null)) {
      const r = this.racers[who];
      r.item = drawItem(bandOf(r.place, r.gap), this.luck());
      r.itemWait = LOOT.flip;
      this.events.push({ type: 'crate', who, item: r.item });
    }
  }

  /** The nearest rider ahead who can be hit, or failing that the nearest one. */
  private playerAim(r: Racer, kind: ItemKind): number | null {
    if (kind !== 'snowball' && kind !== 'rope') return null;
    const range = kind === 'rope' ? ITEM.rope.range : ITEM.ball.range;
    const fair = aimAhead(this.sims, r.index, range, 0, (i) => this.mayHit(r.index, i));
    return fair ?? (kind === 'rope' ? null : aimAhead(this.sims, r.index, range, 0, () => true));
  }

  private use(r: Racer, kind: ItemKind, target: number | null): void {
    if (!useItem(this.items, kind, this.sims, r.index, target)) return;
    r.item = null;
    if (!r.isPlayer && target === this.playerIndex && target !== null) this.playerAimed = this.time;
  }

  /** Put a rider on the snow, as if they had crashed. keep is the share of speed left. */
  knockDown(who: number, keep = 0.4, seconds = TUNE.crashTime): void {
    const r = this.racers[who];
    const s = r.sim;
    if (r.fight) this.letGo(r);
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

  /** End a fight from outside, with nobody hurt. */
  private letGo(r: Racer): void {
    const f = r.fight!;
    f.phase = 'apart';
    f.rest = FIGHT.rest;
    f.events = ['split'];
    const o = this.racers[r.partner!];
    if (r.side === 0) this.judge(f, r, o);
    else this.judge(f, o, r);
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
