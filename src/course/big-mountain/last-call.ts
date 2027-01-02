// Last Call: the steepest snow on the mountain. Two staggered ledges, then one jump over a gorge
// with a frozen river in it. The low way crosses a bridge packed with people watching it happen.

import type { Piece } from '../join';

export const LAST_CALL: Piece = {
  name: 'Last Call',
  length: 1000,
  moods: [{ z: 0, warm: [1.0, 0.84, 0.68], cool: [1.02, 0.82, 0.98], sky: [1.15, 0.78, 0.9], glow: [1, 0.6, 0.4, 0.95] }],
  pennants: [40, 380, 760, 830, 900],
  crates: [{ x: 4, z: 345 }],

  line: [
    { z: 0, x: 0 },
    { z: 120, x: 8 },
    { z: 230, x: 0 },
    { z: 340, x: 5 },
    { z: 470, x: 10 },
    { z: 900, x: 10 },
    { z: 1000, x: 10 },
  ],
  grade: [
    { z: 30, v: 0.5 },
    { z: 110, v: 0.5 },
    { z: 220, v: 0.56 },
    { z: 320, v: 0.45 },
    { z: 405, v: 0.36 },
    { z: 470, v: 0.28 },
    { z: 505, v: 0.3 },
    { z: 548, v: 0.34 },
    { z: 572, v: 0.66 },
    { z: 780, v: 0.62 },
    { z: 880, v: 0.4 },
    { z: 1000, v: 0.2 },
  ],
  halfWidth: [{ z: 30, v: 32 }, { z: 300, v: 34 }, { z: 470, v: 36 }, { z: 620, v: 40 }, { z: 1000, v: 42 }],
  tilt: [
    { z: 30, v: 0 },
    { z: 70, v: 0.13 },
    { z: 115, v: 0 },
    { z: 180, v: -0.08 },
    { z: 220, v: 0 },
    { z: 310, v: 0.15 },
    { z: 375, v: -0.14 },
    { z: 436, v: 0 },
  ],
  gullies: [
    { path: [{ x: 8, z: 260 }, { x: -8, z: 320 }, { x: 4, z: 400 }], halfWidth: 15, depth: 4.5 },
    // Beside the ramp the snow falls away to the rim, so the gorge shows before the jump.
    { path: [{ x: -44, z: 400 }, { x: -43, z: 460 }, { x: -43, z: 530 }, { x: -43, z: 590 }], halfWidth: 20, depth: 14 },
  ],
  drifts: [
    { edge: [{ x: -60, z: 131.5 }, { x: 8, z: 131.5 }], height: 1.2, run: 14, fall: 1 },
    { edge: [{ x: -8, z: 229.5 }, { x: 60, z: 229.5 }], height: 1.2, run: 14, fall: 1 },
  ],
  forest: [{ z: 30, v: 0.9 }, { z: 420, v: 0.7 }, { z: 640, v: 1 }, { z: 980, v: 0.6 }],
  rollers: [{ z: 30, v: 0.2 }, { z: 400, v: 0.1 }, { z: 980, v: 0 }],

  cliffs: [
    { edge: [{ x: -80, z: 132 }, { x: 4, z: 132 }], drop: 7, around: 70, side: 10, ragged: 0.6, cornice: true },
    { edge: [{ x: -4, z: 230 }, { x: 80, z: 230 }], drop: 7, around: 70, side: 10, ragged: 0.6, cornice: true },
    // The far side of the gorge is lower. The step itself is hidden in the gorge.
    { edge: [{ x: -95, z: 533 }, { x: 95, z: 533 }], drop: 13, around: 60 },
  ],
  gaps: [
    {
      path: [{ x: -95, z: 528, width: 48 }, { x: -20, z: 533, width: 52 }, { x: 20, z: 533, width: 50 }, { x: 95, z: 538, width: 48 }],
      depth: 46,
      ragged: 1.4,
      rock: true,
    },
  ],
  decks: [{ x: 27, z: 504, halfWidth: 7, length: 58, rise: 0, sign: 'CROWD BRIDGE', rope: 120, built: true }],
  kickers: [
    // The last one, with the whole valley behind it.
    { x: -7, z: 472, halfWidth: 16, length: 30, height: 10 },
  ],
  walls: [
    { from: 20, to: 240, side: -1, out: 7, height: 38 },
    { from: 40, to: 300, side: 1, out: 7, height: 30 },
    { from: 260, to: 480, side: -1, out: 7, height: 30 },
    // These stand on the far rim, tall enough to show over the last ramp with the gorge in front of them.
    { from: 566, to: 800, side: -1, out: -2, height: 46, sheer: true },
    { from: 570, to: 790, side: 1, out: 5, height: 44, sheer: true },
  ],
  rocks: [{ x: 23, z: 190, radius: 2.6 }],
  rails: [
    { kind: 'log', x: 14, z: 150, length: 46, height: 0.9, endX: 10, rideOn: true, natural: 'ice' },
    { kind: 'rail', x: 16, z: 320, length: 56, height: 0.9, endX: 20 },
  ],
  crowds: [
    { x: 21.3, z: 504, halfWidth: 0.9, length: 58, count: 62 },
    { x: 32.7, z: 504, halfWidth: 0.9, length: 58, count: 62 },
    { x: -52, z: 850, halfWidth: 6, length: 130, count: 260, tiers: 6 },
    { x: 52, z: 850, halfWidth: 6, length: 130, count: 260, tiers: 6 },
    // Around the podium.
    { x: -17, z: 1280, halfWidth: 5, length: 14, count: 34 },
    { x: 17, z: 1280, halfWidth: 5, length: 14, count: 34 },
  ],
  scenery: [{ kind: 'screen', x: 0, z: 1318 }],
  podium: { x: 0, z: 1284 },
  fences: [
    { from: 800, to: 1160, side: -1 },
    { from: 800, to: 1160, side: 1 },
  ],
};
