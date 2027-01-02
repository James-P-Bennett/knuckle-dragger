// Runs a staged scene through the game's own physics and fight rules, one fixed step at a time.
// No drawing and no randomness in here, so a scene ends the same way every time.

import { pilot } from '../course/pilot';
import { COMBO } from '../sim/combo';
import { FIGHT, Fight, FightInput, locked, newFight, startGrab, stepLocked } from '../sim/fight';
import { type ItemField, newItemField, stepItems, useItem } from '../sim/items';
import { Input, NO_INPUT, Rider, createRider, setDown, stepRider } from '../sim/rider';
import { TERRAIN, height } from '../sim/terrain';
import type { Blow, StageFight, StageItem, StageRider, StageScene } from './scene';

export const STEP = 1 / 120;

export interface Actor {
  def: StageRider;
  sim: Rider;
  input: Input;
}
export interface Duel {
  def: StageFight;
  f: Fight;
  a: Actor;
  b: Actor;
  next: number; // the blow that comes next
}

/** How long the swing of this blow takes, given what has landed before it. */
const windupOf = (f: Fight): number => Math.max(FIGHT.windupMin, FIGHT.windup - FIGHT.windupQuicker * (f.hits[0] + f.hits[1]));

export class Play {
  steps = 0;
  readonly actors: Actor[];
  readonly duels: Duel[];
  readonly items: ItemField = newItemField();
  /** How many of the scene's items have been used. */
  used = 0;
  private sims: Rider[];
  private queue: StageItem[];

  constructor(readonly scene: StageScene) {
    if (TERRAIN.course.id !== scene.course) throw new Error(`load ${scene.course} before playing ${scene.id}`);
    const n = scene.riders.length;
    if (n < 1 || n > 8) throw new Error(`${scene.id} has ${n} riders, a scene holds one to eight`);
    this.actors = scene.riders.map((def) => {
      const sim = createRider();
      const z = def.z ?? 0;
      const x = TERRAIN.centerX(z) + (def.x ?? 0);
      setDown(sim, x, z, def.speed ?? 0);
      sim.ghost = 0;
      sim.snowTime = 9;
      if (def.up) {
        sim.pos.y = height(x, z) + def.up;
        sim.grounded = false;
      }
      if (def.place) {
        const step = TERRAIN.podium?.steps.find((s) => s.place === def.place);
        if (!step) throw new Error(`${scene.course} has no podium`);
        Object.assign(sim.pos, { x: step.x, y: step.y, z: step.z });
        sim.yaw = step.yaw;
        sim.grounded = false; // on the step, not on the snow under it
      }
      sim.score.meter = def.meter ?? 0;
      if (sim.score.meter >= 1) sim.score.lit = COMBO.litTime;
      return { def, sim, input: NO_INPUT };
    });
    this.sims = this.actors.map((a) => a.sim);
    this.queue = [...(scene.items ?? [])].sort((a, b) => a.at - b.at);
    this.duels = (scene.fights ?? []).map((def) => {
      const [a, b] = [this.actor(def.a), this.actor(def.b)];
      const f = newFight();
      if (!startGrab(f, [a.sim, b.sim], 0)) throw new Error(`${def.a} and ${def.b} can not fight where ${scene.id} starts`);
      f.phase = 'ready';
      f.events.length = 0;
      f.hits = [...(def.hits ?? [0, 0])];
      return { def, f, a, b, next: 0 };
    });
  }

  get time(): number {
    return this.steps * STEP;
  }
  get done(): boolean {
    return this.time >= this.scene.length - STEP / 2;
  }
  actor(who: string): Actor {
    const a = this.actors.find((q) => q.def.who === who);
    if (!a) throw new Error(`${who} is not in ${this.scene.id}`);
    return a;
  }
  /** The fight this rider is locked in, if any. */
  duelOf(a: Actor): Duel | null {
    return this.duels.find((d) => locked(d.f) && (d.a === a || d.b === a)) ?? null;
  }

  /** The item this rider has not used yet. */
  holding(a: Actor): StageItem['kind'] | null {
    return this.queue.slice(this.used).find((q) => q.by === a.def.who)?.kind ?? null;
  }

  step(): void {
    const t = this.time;
    for (const a of this.actors) a.input = this.inputOf(a, t);
    for (const d of this.duels) {
      if (locked(d.f)) stepLocked(d.f, [d.a.sim, d.b.sim], this.fists(d, t), STEP);
      else d.f.events.length = 0;
    }
    for (const a of this.actors) {
      // stepLocked has already moved a pair, also on the step in which they came apart.
      if (this.duels.some((d) => (d.a === a || d.b === a) && (locked(d.f) || d.f.events.length > 0))) continue;
      if (a.def.drive === 'stand') a.sim.events.length = 0;
      else stepRider(a.sim, a.input, STEP);
    }
    stepItems(this.items, this.sims, STEP);
    for (; this.used < this.queue.length && this.queue[this.used].at <= t + 1e-6; this.used++) {
      const q = this.queue[this.used];
      const index = (who: string): number => this.actors.indexOf(this.actor(who));
      if (!useItem(this.items, q.kind, this.sims, index(q.by), q.target ? index(q.target) : null)) throw new Error(`${q.by} can not use the ${q.kind} at ${q.at} s in ${this.scene.id}`);
    }
    this.steps++;
  }

  private inputOf(a: Actor, t: number): Input {
    const input = a.def.drive === 'pilot' ? pilot(a.sim, a.def.x ?? 0) : { ...NO_INPUT };
    for (const c of this.scene.cues ?? []) {
      if (c.keys && c.who === a.def.who && t >= c.at - 1e-6 && t < c.at + (c.for ?? 0.1) - 1e-6) Object.assign(input, c.keys);
    }
    return input;
  }

  /** Presses the key early enough that the blow lands on its second. */
  private fists(d: Duel, t: number): [FightInput, FightInput] {
    const fists: [FightInput, FightInput] = [{ press: null, bail: false }, { press: null, bail: false }];
    const { f } = d;
    const blow: Blow | undefined = d.def.blows[d.next];
    if (f.phase === 'ready') {
      // Nobody loses their turn for waiting. The scene says whose turn it is.
      f.t = 0;
      if (blow && t + windupOf(f) >= blow.lands - STEP / 2) {
        f.attacker = blow.by === d.def.a ? 0 : 1;
        fists[f.attacker].press = blow.dir;
      }
    } else if (f.phase === 'windup' && blow) {
      if (blow.blocked && f.t > f.windup * 0.5) fists[f.attacker === 0 ? 1 : 0].press = blow.dir;
      if (f.t + STEP >= f.windup) d.next++;
    }
    return fists;
  }
}
