// Reads the simulation's rider and says what it should sound like.

import { grindRail } from '../sim/grind';
import type { RailKind } from '../sim/rails';
import type { Input, Rider } from '../sim/rider';
import { RideState, STILL, ramp, type Rail, type Ride, type Surface } from './ride-mix';

const RAIL: Record<RailKind, Rail> = { rail: 'metal', log: 'wood', box: 'box' };
/** What the rider is grinding on, if anything. */
export const railOf = (r: Rider): Rail | null => (r.rail ? RAIL[grindRail(r.rail).kind] : null);

const PACKED: Record<Surface, number> = { packed: 1, powder: 0, ice: 0 };

export function rideStateOf(r: Rider, input: Input, ride: Ride, surface: Record<Surface, number> = PACKED): RideState {
  const flat = Math.hypot(r.vel.x, r.vel.z);
  const speed = Math.hypot(flat, r.vel.y);
  // How far the board points away from where it is going, counted the same riding switch.
  const along = flat > 1 ? Math.abs((r.vel.x * Math.sin(r.yaw) + r.vel.z * Math.cos(r.yaw)) / flat) : 1;
  const slide = ramp(1 - along, 0.04, 0.35);
  return {
    ...STILL,
    speed,
    edge: r.lean,
    brake: Math.max(input.brake ? 1 : 0, slide),
    surface,
    ride,
    grounded: r.grounded || r.rail !== null, // the simulation counts a rail as off the snow
    airTime: r.rail ? 0 : r.airTime,
    rail: railOf(r),
    turned: Math.abs(r.air.spin) + Math.abs(r.air.flip),
    chopper: r.air.move?.id === 'helicopter' && r.air.move.phase === 'hold',
    tuck: input.tuck,
    down: r.crashed > 0,
  };
}

/** How hard a landing should sound after this long in the air. 0 is a hop, 1 is a monster. */
export const landPower = (air: number): number => ramp(air, 0.1, 3.2);
