// Tall Timber: tighter bends between big trees. A spine of rock splits the run into a banked gully
// on the low side and a shelf with a rock lip to grind on the high side. They meet again below.

import type { Piece } from '../join';

export const TALL_TIMBER: Piece = {
  name: 'Tall Timber',
  length: 900,
  moods: [{ z: 0, warm: [1, 0.98, 0.86], cool: [0.82, 0.97, 0.96], sky: [0.93, 1, 0.97] }],
  pennants: [210, 640],
  crates: [{ x: -8, z: 755 }],

  line: [
    { z: 0, x: 0 },
    { z: 90, x: 18 },
    { z: 190, x: 2 },
    { z: 300, x: -12 },
    { z: 420, x: -26 },
    { z: 540, x: -10 },
    { z: 640, x: -6 },
    { z: 740, x: 16 },
    { z: 830, x: 2 },
    { z: 900, x: 0 },
  ],
  grade: [
    { z: 20, v: 0.3 },
    { z: 190, v: 0.3 },
    { z: 250, v: 0.34 },
    { z: 560, v: 0.28 },
    { z: 600, v: 0.34 },
    { z: 618, v: 0.4 },
    { z: 648, v: 0.3 },
    { z: 668, v: 0.6 },
    { z: 715, v: 0.45 },
    { z: 760, v: 0.3 },
    { z: 880, v: 0.33 },
  ],
  halfWidth: [
    { z: 20, v: 25 },
    { z: 150, v: 26 },
    { z: 260, v: 39 },
    { z: 600, v: 38 },
    { z: 720, v: 27 },
    { z: 880, v: 26 },
  ],
  tilt: [
    { z: 0, v: 0 },
    { z: 45, v: 0.15 },
    { z: 120, v: -0.15 },
    { z: 210, v: 0 },
    { z: 600, v: 0 },
    { z: 690, v: 0.15 },
    { z: 770, v: -0.15 },
    { z: 860, v: 0 },
  ],
  gullies: [
    // The creek bed of the low line.
    { path: [{ x: 2, z: 205 }, { x: -12, z: 290 }, { x: -6, z: 370 }, { x: -16, z: 450 }, { x: -6, z: 540 }, { x: -2, z: 620 }], halfWidth: 16, depth: 5.5 },
    { path: [{ x: 4, z: 690 }, { x: -8, z: 760 }, { x: 6, z: 850 }], halfWidth: 13, depth: 4 },
  ],
  drifts: [
    { edge: [{ x: -22, z: 132 }, { x: 6, z: 120 }], height: 1.5, run: 15, fall: 7 },
    { edge: [{ x: -4, z: 812 }, { x: 25, z: 826 }], height: 1.6, run: 16, fall: 7 },
  ],
  forest: [{ z: 20, v: 2.4 }, { z: 880, v: 2.2 }],
  rollers: [{ z: 20, v: 0.2 }, { z: 700, v: 0.3 }, { z: 880, v: 0.1 }],

  spines: [{ path: [{ x: 12, z: 232 }, { x: 13, z: 340 }, { x: 12, z: 455 }], halfWidth: 4.5, height: 15, apart: 145 }],
  // The shelf keeps its height while the low line drops away, and ends in a 10 m step across the run.
  cliffs: [
    { edge: [{ x: 11.5, z: 262 }, { x: 13.5, z: 590 }, { x: 60, z: 612 }], drop: 10, around: 260, side: 3.5, ragged: 0.5 },
    // A natural step where the two ways meet again.
    { edge: [{ x: -70, z: 652 }, { x: 14, z: 652 }], drop: 10, around: 80, side: 16, ragged: 0.6, cornice: true },
  ],
  edges: [{ on: 'cliff', index: 0, fromX: 12.8, toX: 13.45, natural: 'rock' }],

  kickers: [{ x: 26, z: 588, halfWidth: 8, length: 12, height: 2 }],
  walls: [
    { from: 30, to: 210, side: -1, out: 6, height: 26 },
    { from: 220, to: 520, side: -1, out: 5, height: 40 },
    { from: 250, to: 600, side: 1, out: 6, height: 30 },
    { from: 690, to: 880, side: 1, out: 6, height: 28 },
  ],
  // Where the run splits, and under the cornice where it meets again.
  views: [{ x: 0, z: 165, halfWidth: 34, length: 70 }, { x: 0, z: 630, halfWidth: 34, length: 140 }],
  stands: [
    { x: 16, z: 40, count: 6, spread: 4 },
    { x: -17, z: 70, count: 5, spread: 4 },
    { x: -17, z: 180, count: 5, spread: 4 },
    { x: -27, z: 300, count: 5, spread: 4 },
    { x: -27, z: 410, count: 5, spread: 4 },
    { x: 37, z: 490, count: 4, spread: 3 },
    { x: 25, z: 735, count: 5, spread: 3 },
    { x: -20, z: 745, count: 4, spread: 4 },
    { x: 16, z: 800, count: 6, spread: 4 },
    { x: -16, z: 850, count: 6, spread: 4 },
  ],
  rocks: [{ x: -20, z: 560, radius: 2.4 }],
  rails: [
    // Two trunks on the shelf, and one in the creek.
    { kind: 'log', x: 25, z: 290, length: 46, height: 1, endX: 28, rideOn: true, natural: 'tree' },
    { kind: 'log', x: 25, z: 400, length: 52, height: 1.2, endX: 27, rideOn: true, natural: 'tree' },
    { kind: 'log', x: -4, z: 480, length: 44, height: 1, endX: -9, rideOn: true, natural: 'tree' },
  ],
};
