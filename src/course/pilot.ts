// A simple automatic rider. It is used to prove a course can be ridden, to time it, and to
// demo it. Rival riders are a separate job.

import type { Input, Rider } from '../sim/rider';
import { centerX, normal } from '../sim/terrain';
import { clamp } from '../sim/vec';

export function pilot(r: Rider, offset = 0, tuck = true): Input {
  const speed = Math.hypot(r.vel.x, r.vel.z);
  const ahead = clamp(speed * 0.8, 12, 32);
  const target = centerX(r.pos.z + ahead) + offset;
  const wantYaw = Math.atan2(target - r.pos.x, ahead);
  // Lean against the side slope, or a bank slowly pulls the rider down.
  const n = normal(r.pos.x, r.pos.z);
  const err = wantYaw - r.yaw - n.x * 0.12;
  return { steer: r.grounded ? clamp(-err * 3, -1, 1) : 0, tuck: tuck && r.grounded, brake: false, jump: false, trick: 0, super: false };
}
