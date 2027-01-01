// Poses a rider from the simulation with one call per frame.
//
//   const poser = new RiderPoser(character);
//   poser.update(rider, input, dt); // after the rider's root is placed and turned
//
// The game still places, turns and flips the root. Everything from the boots up happens here.

import type { Input, Rider } from '../sim/rider';
import type { MoveId } from '../sim/tricks';
import type { Stance } from '../sim/grind';
import type { Character, PoseName, RideState } from './character';
import { clamp } from './sculpt';

const TRICK_POSE: Record<MoveId, PoseName> = {
  snack: 'snack', wallet: 'wallet', itch: 'itch', shoe: 'shoe', back: 'back', pretzel: 'pretzel',
  helicopter: 'helicopter', cannonball: 'cannonball', nap: 'nap',
};
const RAIL_POSE: Record<Stance, PoseName> = { straight: 'grind', across: 'slide', nose: 'nosePress', tail: 'tailPress' };

export class RiderPoser {
  private wasCrashed = 0;
  private wasFlying = false;
  private lastAir = 0;
  private readonly state: RideState = {};

  constructor(readonly ch: Character) {}

  update(r: Rider, input: Pick<Input, 'tuck' | 'brake'>, dt: number): void {
    const { ch, state: s } = this;
    const flying = !r.grounded && !r.rail;

    // Crash, lie there, get up again before control comes back.
    if (r.crashed > 0 && this.wasCrashed <= 0) ch.play('crash', 1.9);
    else if (r.crashed > 0 && r.crashed < 0.42 && ch.anim.move === 'crash') ch.play('getUp', 1.7);
    else if (r.crashed <= 0 && ch.anim.move === 'crash') ch.play('getUp', 2.2);
    if (r.crashed <= 0 && this.wasCrashed <= 0) {
      if (flying && !this.wasFlying && r.vel.y > 2) ch.play('jump');
      else if (!flying && this.wasFlying && this.lastAir > 0.3 && !r.rail) ch.play(r.air.lastLanding === 'sketchy' ? 'landHard' : 'land');
      else if (flying && r.air.move && ch.anim.move === 'jump') ch.stop();
    }

    s.speed = Math.hypot(r.vel.x, r.vel.y, r.vel.z);
    s.lean = r.lean;
    s.crouch = r.charge;
    s.tuck = r.grounded && input.tuck && r.crashed <= 0 ? 1 : 0;
    s.brake = r.grounded && input.brake && r.crashed <= 0 && s.speed > 2 ? 1 : 0;
    s.air = flying;
    s.spin = clamp(-r.air.spinVel / 7, -1, 1);
    s.flip = clamp(Math.abs(r.air.flipVel) / 6);
    const trick = flying && r.air.move && r.air.move.phase !== 'recover' ? r.air.move.id : null;
    s.pose = r.rail ? RAIL_POSE[r.rail.stance] : trick ? TRICK_POSE[trick] : null;
    s.tip = r.rail ? r.rail.balance : 0;

    this.wasCrashed = r.crashed;
    this.wasFlying = flying;
    this.lastAir = flying ? r.airTime : this.lastAir;
    ch.update(dt, s);
  }
}
