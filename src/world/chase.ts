// Keeps a chase camera from looking into the snow. Right after a drop the lip is between the
// camera and the rider, so the camera has to come up until it can see over it.

import type { Vector3 } from 'three';
import { height } from '../sim/terrain';

const LIFT = 24; // meters above the rider at most, enough for the biggest cliff
const CURL = 3; // meters that wind packed snow reaches out over a lip

/** The snow as drawn. Right under a lip that is the cornice hanging over the spot. */
function drawnHeight(x: number, z: number): number {
  const y = height(x, z);
  const above = height(x, z - CURL);
  return above - y > 4 ? above : y;
}

/** Raises the camera until nothing stands between it and the spot it looks at. */
export function clearView(camera: Vector3, look: Vector3, clear = 1): void {
  let y = camera.y;
  // A little past the camera too, or it hangs under the snow that curls out over a lip.
  const end = 1 + 4.5 / Math.max(4, Math.hypot(camera.x - look.x, camera.z - look.z));
  for (let k = 0.15; k <= end; k += 0.05) {
    const ground = drawnHeight(look.x + (camera.x - look.x) * k, look.z + (camera.z - look.z) * k) + clear * Math.min(1, k * 2);
    if (look.y + (y - look.y) * k < ground) y = look.y + (ground - look.y) / k;
  }
  camera.y = Math.max(camera.y, Math.min(y, look.y + LIFT), drawnHeight(camera.x, camera.z) + clear);
}
