// Big Mountain: the steep replacement for First Chair. Six sections, each with one set piece.
//
//   First Chair    off a knife ridge, wide bends, then over a snow cornice
//   Tall Timber    a rock spine splits the trees into a low gully and a high shelf
//   Air Mail       bigger and bigger jumps, one of them over a crevasse
//   Milk Run       a rest: through a cavern of ice and out into light fog
//   Scrap Yard     an old lift station, with roofs to ride and a long cable to grind
//   Last Call      steep ledges, then one jump over a gorge, with the crowd on the bridge below
//
// Big air comes from the drop behind a lip, not from a taller ramp. Every gap can be cleared by
// rolling off the ramp at 26 m/s, and there is a way around each one.

import { AIR_MAIL } from './big-mountain/air-mail';
import { FIRST_CHAIR_TOP } from './big-mountain/first-chair';
import { LAST_CALL } from './big-mountain/last-call';
import { MILK_RUN } from './big-mountain/milk-run';
import { SCRAP_YARD } from './big-mountain/scrap-yard';
import { TALL_TIMBER } from './big-mountain/tall-timber';
import type { Course } from './format';
import { join } from './join';

export const BIG_MOUNTAIN: Course = join(
  { id: 'big-mountain', name: 'Big Mountain', seed: 4411, runout: 300, bankGain: 10, look: 'mountain', tallTrees: 2.3, startSlots: 8, slotSpacing: 3.4 },
  [FIRST_CHAIR_TOP, TALL_TIMBER, AIR_MAIL, MILK_RUN, SCRAP_YARD, LAST_CALL],
);
