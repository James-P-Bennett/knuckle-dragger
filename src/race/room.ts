// Is there room for a fight here? A locked pair can not steer, so the slope decides where they go.
// The sure way to know is to send two stand ins down it, with nobody throwing a punch.

import { FIGHT, NO_FIGHT_INPUT, newFight, startGrab, stepLocked } from '../sim/fight';
import { Rider, createRider } from '../sim/rider';
import { centerX, height } from '../sim/terrain';

/** A full fight with one block takes about 6.4 seconds, and a slow puncher needs a bit more. */
export const ROUND = 7;
const DT = 1 / 60; // half as fine as the real thing, close enough and half the work

function standIn(r: Rider, later: number): Rider {
  const s = createRider();
  Object.assign(s, { pos: { ...r.pos }, vel: { ...r.vel }, yaw: r.yaw, lean: r.lean, grounded: r.grounded, airTime: r.airTime });
  if (later > 0) {
    // Further down in the same lane.
    s.pos.z += r.vel.z * later;
    s.pos.x += centerX(s.pos.z) - centerX(r.pos.z);
    s.pos.y = height(s.pos.x, s.pos.z);
  }
  return s;
}

/**
 * Would the slope let these two fight it out from where the first one is now, or will be some seconds
 * later? Takes about 2 ms, so do not ask every step.
 */
export function roomToFight(a: Rider, b: Rider, later = 0): boolean {
  const pair: [Rider, Rider] = [standIn(a, later), standIn(b, later)];
  // Somebody still out of reach will be right beside them by the time it starts.
  const dx = pair[1].pos.x - pair[0].pos.x;
  const dz = pair[1].pos.z - pair[0].pos.z;
  if (Math.hypot(dx, dz) > FIGHT.reach) {
    const p = pair[1];
    p.pos = { ...pair[0].pos, x: pair[0].pos.x + (dx < 0 ? -1 : 1) * FIGHT.apart };
    p.vel = { ...pair[0].vel };
  }
  const f = newFight();
  if (!startGrab(f, pair, 0)) return false;
  const still: [typeof NO_FIGHT_INPUT, typeof NO_FIGHT_INPUT] = [NO_FIGHT_INPUT, NO_FIGHT_INPUT];
  for (let t = 0; t < ROUND; t += DT) {
    stepLocked(f, pair, still, DT);
    if (f.phase === 'apart') return false;
  }
  return true;
}
