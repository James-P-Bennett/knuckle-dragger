// Scrap Yard: an old lift station and its sawmill, left to the snow. Roofs and containers on the
// left, open snow in the middle, and on the right a dead lift cable that runs for 180 m.

import type { Piece } from '../join';

export const SCRAP_YARD: Piece = {
  name: 'Scrap Yard',
  length: 940,
  moods: [{ z: 0, warm: [1.0, 0.93, 0.77], cool: [1.0, 0.93, 0.97], sky: [1, 0.98, 0.96], glow: [1, 0.86, 0.6, 0.7] }],
  pennants: [560],
  crates: [{ x: -16.7, z: 260, up: 12 }, { x: -1, z: 905 }],

  line: [
    { z: 0, x: 0 },
    { z: 120, x: 4 },
    { z: 500, x: 4 },
    { z: 620, x: -24 },
    { z: 740, x: -56 },
    { z: 850, x: -82 },
    { z: 940, x: -92 },
  ],
  grade: [
    { z: 20, v: 0.3 },
    { z: 80, v: 0.27 },
    { z: 500, v: 0.29 },
    { z: 560, v: 0.4 },
    { z: 660, v: 0.3 },
    { z: 730, v: 0.27 },
    { z: 756, v: 0.5 },
    { z: 850, v: 0.42 },
    { z: 920, v: 0.34 },
  ],
  halfWidth: [{ z: 20, v: 34 }, { z: 540, v: 34 }, { z: 640, v: 29 }, { z: 920, v: 33 }],
  tilt: [
    { z: 190, v: 0 },
    { z: 270, v: 0.1 },
    { z: 350, v: -0.1 },
    { z: 440, v: 0.1 },
    { z: 510, v: 0 },
    { z: 570, v: -0.15 },
    { z: 650, v: 0.15 },
    { z: 712, v: 0 },
    { z: 800, v: -0.12 },
    { z: 900, v: 0 },
  ],
  gullies: [
    { path: [{ x: 2, z: 100 }, { x: -2, z: 200 }, { x: 4, z: 300 }, { x: -2, z: 420 }], halfWidth: 9, depth: 2.5 },
    { path: [{ x: 6, z: 530 }, { x: -10, z: 600 }, { x: 8, z: 690 }], halfWidth: 14, depth: 4 },
  ],
  drifts: [{ edge: [{ x: -28, z: 862 }, { x: 6, z: 848 }], height: 1.8, run: 18, fall: 7 }],
  forest: [{ z: 20, v: 0.7 }, { z: 500, v: 0.5 }, { z: 900, v: 1 }],
  rollers: [{ z: 20, v: 0 }, { z: 500, v: 0 }, { z: 640, v: 0.3 }, { z: 920, v: 0.1 }],

  kickers: [
    // Up onto the containers.
    { x: 17, z: 62, halfWidth: 3.5, length: 14, height: 3.1, made: 'steel' },
    // Everybody gets one early.
    { x: 0, z: 118, halfWidth: 9, length: 16, height: 3.8, made: 'steel' },
    // Up to the cable.
    { x: -17, z: 232, halfWidth: 4, length: 20, height: 5.5, made: 'steel' },
    // Onto the sawmill roof.
    { x: 18, z: 262, halfWidth: 4, length: 16, height: 4.3, made: 'steel' },
    // Back to everybody on one ramp.
    { x: 0, z: 716, halfWidth: 13, length: 20, height: 5, made: 'steel' },
  ],
  blocks: [
    { kind: 'container', x: 17, z: 79, halfWidth: 2.6, length: 25, height: 2.9 },
    { kind: 'container', x: 17, z: 109, halfWidth: 2.6, length: 25, height: 2.6 },
    { kind: 'container', x: 17, z: 139, halfWidth: 2.6, length: 38, height: 2.3 },
    { kind: 'shed', x: 18, z: 281, halfWidth: 6, length: 36, height: 3.2, ridge: 1.6 },
    { kind: 'shed', x: 18, z: 322, halfWidth: 6, length: 48, height: 2.6, ridge: 1.6 },
    { kind: 'logs', x: 27, z: 205, halfWidth: 3, length: 16, height: 2.4 },
    { kind: 'container', x: -24, z: 470, halfWidth: 2.6, length: 25, height: 2.7 },
    { kind: 'logs', x: 24, z: 520, halfWidth: 3, length: 18, height: 2.6 },
    { kind: 'container', x: 23, z: 575, halfWidth: 2.6, length: 25, height: 2.7 },
    { kind: 'container', x: -22, z: 672, halfWidth: 2.6, length: 25, height: 2.7 },
  ],
  rails: [
    { kind: 'rail', x: -17, z: 254, length: 180, height: 5.8, endX: -12, endHeight: 2.4, cable: 1.6 },
    { kind: 'rail', x: 18, z: 282, length: 34, height: 0.3, on: 'block' },
    { kind: 'rail', x: 18, z: 323, length: 46, height: 0.3, on: 'block' },
    { kind: 'rail', x: 17, z: 140, length: 36, height: 0.35, on: 'block' },
    { kind: 'box', x: 5, z: 236, length: 26, height: 0.7, rideOn: true },
    { kind: 'rail', x: 5, z: 352, length: 56, height: 0.9, endX: 0 },
    { kind: 'log', x: -8, z: 462, length: 40, height: 1, endX: -4, rideOn: true, natural: 'tree' },
    { kind: 'rail', x: 12, z: 452, length: 50, height: 0.9, endX: 6 },
    { kind: 'rail', x: -14, z: 800, length: 44, height: 0.9, endX: -10 },
  ],
  walls: [
    { from: 10, to: 190, side: -1, out: 9, height: 32 },
    { from: 20, to: 230, side: 1, out: 9, height: 24 },
    { from: 410, to: 570, side: 1, out: 8, height: 30 },
    { from: 440, to: 575, side: -1, out: 8, height: 30 },
    { from: 590, to: 760, side: -1, out: 7, height: 34 },
    // Inside the bend, tall enough to hide the peak for a while.
    { from: 590, to: 900, side: 1, out: 3, height: 62 },
  ],
  scenery: [
    { kind: 'station', x: -42, z: 214, yaw: 0 },
    { kind: 'sawmill', x: 48, z: 300, yaw: 0 },
    { kind: 'crane', x: -44, z: 400, yaw: 0.5 },
  ],
  rocks: [{ x: -24, z: 630, radius: 2.4 }],
  stands: [
    { x: 24, z: 640, count: 4, spread: 3 },
    { x: -22, z: 790, count: 5, spread: 4 },
  ],
  fences: [{ from: 190, to: 250, side: -1 }],
  crowds: [{ x: -29, z: 700, halfWidth: 3, length: 20, count: 22 }],
};
