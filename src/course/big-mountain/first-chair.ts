// First Chair: the gate stands on a knife ridge with the whole valley below. Steep drop in, wide
// bends, two ramps to warm up on, then a cornice across most of the run.

import type { Piece } from '../join';

export const FIRST_CHAIR_TOP: Piece = {
  name: 'First Chair',
  length: 900,
  moods: [{ z: 0, warm: [1.0, 0.93, 0.84], cool: [0.97, 0.93, 1.05], sky: [1, 0.97, 0.98], glow: [1, 0.85, 0.72, 0.6] }],
  pennants: [60, 250, 600],
  crates: [{ x: -8, z: 282, up: 6.8 }, { x: -4, z: 830 }],

  line: [
    { z: 0, x: 0 },
    { z: 120, x: 0 },
    { z: 230, x: 26 },
    { z: 330, x: 20 },
    { z: 470, x: 4 },
    { z: 590, x: 10 },
    { z: 690, x: 10 },
    { z: 800, x: 4 },
    { z: 900, x: 0 },
  ],
  grade: [
    { z: 0, v: 0.3 },
    { z: 22, v: 0.72 },
    { z: 80, v: 0.62 },
    { z: 150, v: 0.4 },
    { z: 262, v: 0.34 },
    { z: 285, v: 0.5 },
    { z: 380, v: 0.3 },
    { z: 412, v: 0.3 },
    { z: 440, v: 0.58 },
    { z: 540, v: 0.5 },
    { z: 620, v: 0.27 },
    { z: 676, v: 0.25 },
    { z: 694, v: 0.56 },
    { z: 800, v: 0.5 },
    { z: 880, v: 0.3 },
  ],
  halfWidth: [
    { z: 0, v: 15 },
    { z: 90, v: 15 },
    { z: 200, v: 32 },
    { z: 640, v: 36 },
    { z: 800, v: 32 },
    { z: 890, v: 26 },
  ],
  // The snow falls away on both sides until the ridge widens out.
  bank: [
    { z: -40, v: -4 },
    { z: 90, v: -4 },
    { z: 210, v: 1 },
    { z: 560, v: 1 },
    { z: 690, v: 0.6 },
    { z: 880, v: 1 },
  ],
  tilt: [
    { z: 110, v: 0 },
    { z: 165, v: 0.15 },
    { z: 225, v: -0.06 },
    { z: 262, v: 0 },
    { z: 330, v: -0.15 },
    { z: 385, v: 0 },
    { z: 500, v: 0 },
    { z: 555, v: 0.1 },
    { z: 635, v: 0 },
    { z: 790, v: -0.1 },
    { z: 880, v: 0 },
  ],
  gullies: [
    { path: [{ x: -4, z: 480 }, { x: 14, z: 540 }, { x: 4, z: 620 }], halfWidth: 15, depth: 4.5 },
    // Right of the cornice the snow falls away early, so the run below shows past it.
    { path: [{ x: 22, z: 610 }, { x: 24, z: 660 }, { x: 24, z: 730 }, { x: 22, z: 790 }], halfWidth: 12, depth: 6 },
    { path: [{ x: 8, z: 740 }, { x: -12, z: 810 }, { x: 0, z: 895 }], halfWidth: 14, depth: 4 },
  ],
  drifts: [
    { edge: [{ x: -26, z: 170 }, { x: 8, z: 184 }], height: 1.5, run: 16, fall: 7 },
    { edge: [{ x: -4, z: 352 }, { x: 30, z: 340 }], height: 1.6, run: 16, fall: 7 },
    // The snow rises to the edge of the cornice itself.
    { edge: [{ x: -60, z: 689.5 }, { x: 15, z: 689.5 }], height: 1.7, run: 20, fall: 1 },
  ],
  forest: [
    { z: 120, v: 0 },
    { z: 260, v: 0.6 },
    { z: 620, v: 0.9 },
    { z: 880, v: 1.3 },
  ],
  rollers: [
    { z: 100, v: 0 },
    { z: 200, v: 0.4 },
    { z: 500, v: 0.4 },
    { z: 640, v: 0.1 },
  ],

  kickers: [
    { x: -9, z: 262, halfWidth: 8, length: 12, height: 2 },
    { x: 0, z: 410, halfWidth: 12, length: 18, height: 4 },
  ],
  // Two thirds of the run goes over the cornice. On the left the same drop is a smooth roll down.
  cliffs: [{ edge: [{ x: -80, z: 690 }, { x: 10, z: 690 }], drop: 12, around: 90, side: 17, ragged: 0.8, cornice: true }],
  ice: [{ x: 14, z: 640, halfWidth: 7, length: 34 }],

  walls: [
    { from: 230, to: 440, side: 1, out: 7, height: 26 },
    { from: 300, to: 560, side: -1, out: 6, height: 34 },
    { from: 700, to: 900, side: -1, out: 7, height: 40 },
    { from: 740, to: 900, side: 1, out: 7, height: 26 },
  ],
  stands: [
    { x: 22, z: 330, count: 5, spread: 5 },
    { x: -33, z: 600, count: 5, spread: 3 },
  ],
  rocks: [
    { x: 21, z: 520, radius: 2.4 },
    { x: -26, z: 236, radius: 2 },
  ],
  rails: [
    { kind: 'log', x: 13, z: 200, length: 44, height: 0.9, endX: 10, rideOn: true, natural: 'ice' },
    { kind: 'log', x: -15, z: 785, length: 40, height: 0.9, endX: -11, rideOn: true, natural: 'tree' },
  ],
  // Around the cornice.
  views: [{ x: 0, z: 560, halfWidth: 40, length: 190 }],
  crowds: [{ x: 39, z: 672, halfWidth: 3, length: 20, count: 26 }],
  fences: [
    { from: -10, to: 170, side: -1 },
    { from: -10, to: 170, side: 1 },
  ],
};
