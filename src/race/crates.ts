// Which LOST AND FOUND crates are there to be taken, and who rode through one on this step.

import type { CrateSpot } from '../course/build';
import type { V3 } from '../sim/vec';

export const CRATE = {
  wide: 1.5, // meters to the side of its middle that still break it, wider than it looks
  tall: 2.1, // and meters up or down
  back: 3.5, // seconds until a broken one is there again
  body: 0.9, // meters from a rider's feet to the middle of them
};

export class CrateField {
  /** Seconds until each crate is back, 0 when it is there. */
  readonly open: number[];
  private readonly last: number[] = []; // how far down the hill each rider was a step ago

  constructor(readonly spots: readonly CrateSpot[]) {
    this.open = spots.map(() => 0);
  }

  /** Riders who broke a crate on this step. Those who may not take one ride through and leave it whole. */
  step(riders: readonly { pos: V3 }[], dt: number, may: (who: number) => boolean): { who: number; crate: number }[] {
    for (let i = 0; i < this.open.length; i++) this.open[i] = Math.max(0, this.open[i] - dt);
    const out: { who: number; crate: number }[] = [];
    riders.forEach((r, who) => {
      const from = this.last[who] ?? r.pos.z;
      this.last[who] = r.pos.z;
      let best = -1;
      let near: number = CRATE.wide;
      this.spots.forEach((s, i) => {
        // Passed on this step, however fast they ride.
        if (s.z <= from || s.z > r.pos.z || this.open[i] > 0) return;
        const off = Math.abs(r.pos.x - s.x);
        if (off > near || Math.abs(r.pos.y + CRATE.body - s.y) > CRATE.tall) return;
        near = off;
        best = i;
      });
      if (best < 0 || !may(who)) return;
      this.open[best] = CRATE.back;
      out.push({ who, crate: best });
    });
    return out;
  }
}
