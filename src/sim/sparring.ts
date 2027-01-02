// A stand in opponent to try the fight against. It rides beside the player, leans in to grab now
// and then, throws blows in a fixed shuffle and blocks some of them. Real rival brains come later.

import { pilot } from '../course/pilot';
import { DIRS, Dir, FIGHT, Fight, FightInput, NO_FIGHT_INPUT, falling, locked, untilSnow } from './fight';
import { Input, Rider } from './rider';
import { centerX, rng } from './terrain';
import { clamp, len, scale } from './vec';

export const SPAR = {
  beside: 3.4, // meters it keeps to the side
  grabEvery: 9, // seconds of riding beside the player before it goes for a grab
  think: 0.55, // seconds before it swings, plus up to as much again
  react: 0.3, // seconds it takes to answer a blow
  block: 0.35, // chance to block a fresh direction
  blockRepeat: 0.8, // chance to block the same direction twice in a row
  nerve: 0.35, // chance to hang on all the way to the snow after a big jump
  letGo: 0.55, // seconds before the snow at which it lets go otherwise
};

export class Sparring {
  private roll = rng(4711);
  private plan: Dir | null = null;
  private planAt = 0;
  private lastSeen: Dir | null = null;
  private near = 0;
  private side = 1;
  private brave: boolean | null = null; // made up once for every fall

  /** Ride beside the player. Speed is helped along so the two stay together. */
  ride(me: Rider, them: Rider, fight: Fight, dt: number): Input {
    const gap = them.pos.z - me.pos.z;
    const center = centerX(me.pos.z);
    const lane = them.pos.x - centerX(them.pos.z);
    if (Math.abs(gap) > 12) this.side = lane > 0 ? -1 : 1; // stay on the open side
    const beside = Math.abs(gap) < 2.5 && me.grounded && them.grounded && fight.rest <= 0;
    this.near = beside ? this.near + dt : Math.max(0, this.near - dt);
    const attack = this.near > SPAR.grabEvery;
    const input = pilot(me, clamp(lane + (attack ? 0 : this.side * SPAR.beside), -24, 24));
    input.tuck = gap > -1;
    if (me.grounded && me.crashed <= 0) {
      const speed = len(me.vel);
      const want = clamp(len(them.vel) + clamp(gap, -6, 14) * 0.9, 8, 60);
      if (speed > 1) me.vel = scale(me.vel, (speed + clamp(want - speed, -14 * dt, 14 * dt)) / speed);
    }
    if (attack) {
      // Lean in hard at the end. Steering right is toward lower x.
      const off = them.pos.x - me.pos.x;
      if (Math.abs(off) < 2.2) input.steer = off > 0 ? -1 : 1;
      if (this.near > SPAR.grabEvery + 4) this.near = 0;
    }
    if (locked(fight)) this.near = 0;
    else if (Math.abs(me.pos.x - center) > 30) this.side = me.pos.x > center ? -1 : 1;
    return input;
  }

  /** Fists. The dummy is always the second rider. */
  fists(f: Fight, me: Rider): FightInput {
    if (!falling(f)) this.brave = null;
    else {
      this.brave ??= this.roll() < SPAR.nerve;
      // Unless the blow that ends it is already on the way.
      const ending = f.phase === 'windup' && f.attacker === 1 && f.hits[1] === FIGHT.toWin - 1;
      if (!this.brave && !ending && untilSnow(me) < SPAR.letGo) return { press: null, bail: true };
    }
    if (f.phase === 'ready' && f.attacker === 1) {
      if (!this.plan) {
        this.plan = DIRS[Math.floor(this.roll() * 4)];
        this.planAt = SPAR.think * (1 + this.roll());
      }
      if (f.t < this.planAt) return NO_FIGHT_INPUT;
      const press = this.plan;
      this.plan = null;
      return { press, bail: false };
    }
    if (f.phase === 'windup' && f.attacker === 0 && f.guess === null && f.t >= SPAR.react) {
      const good = this.roll() < (f.dir === this.lastSeen ? SPAR.blockRepeat : SPAR.block);
      this.lastSeen = f.dir;
      return { press: good ? f.dir : DIRS[(DIRS.indexOf(f.dir) + 1 + Math.floor(this.roll() * 3)) % 4], bail: false };
    }
    return NO_FIGHT_INPUT;
  }
}
