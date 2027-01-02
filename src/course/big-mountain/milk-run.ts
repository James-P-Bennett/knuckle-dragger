// Milk Run: nothing to fear. A frozen waterfall, then through the ice and out into light fog, with
// the lamps of the snowcats to steer by.

import type { Piece } from '../join';

export const MILK_RUN: Piece = {
  name: 'Milk Run',
  length: 760,
  moods: [{ z: 0, warm: [0.95, 0.99, 1.02], cool: [0.95, 1, 1.02], sky: [0.95, 0.98, 1] }],

  line: [
    { z: 0, x: 0 },
    { z: 100, x: 20 },
    { z: 190, x: 14 },
    { z: 310, x: -14 },
    { z: 430, x: 6 },
    { z: 560, x: 40 },
    { z: 670, x: 72 },
    { z: 760, x: 92 },
  ],
  grade: [{ z: 20, v: 0.28 }, { z: 150, v: 0.3 }, { z: 420, v: 0.28 }, { z: 740, v: 0.28 }],
  halfWidth: [
    { z: 20, v: 30 },
    { z: 120, v: 26 },
    { z: 180, v: 17 },
    { z: 430, v: 17 },
    { z: 500, v: 30 },
    { z: 740, v: 32 },
  ],
  tilt: [
    { z: 0, v: 0 },
    { z: 60, v: 0.16 },
    { z: 140, v: -0.05 },
    { z: 240, v: -0.14 },
    { z: 350, v: 0.14 },
    { z: 430, v: 0 },
    { z: 510, v: 0.14 },
    { z: 620, v: -0.15 },
    { z: 720, v: 0 },
  ],
  crates: [{ x: -2, z: 710 }],
  gullies: [{ path: [{ x: 0, z: 150 }, { x: 5, z: 240 }, { x: -5, z: 340 }, { x: 0, z: 470 }], halfWidth: 17, depth: 4 }],
  drifts: [
    { edge: [{ x: -28, z: 548 }, { x: 4, z: 534 }], height: 1.5, run: 18, fall: 8 },
    { edge: [{ x: -2, z: 648 }, { x: 30, z: 662 }], height: 1.5, run: 18, fall: 8 },
  ],
  forest: [{ z: 20, v: 0.6 }, { z: 150, v: 0 }, { z: 440, v: 0 }, { z: 540, v: 1.4 }, { z: 740, v: 1.2 }],
  rollers: [{ z: 20, v: 0.2 }, { z: 450, v: 0.2 }, { z: 560, v: 0.8 }, { z: 740, v: 0.2 }],

  walls: [
    { from: 20, to: 180, side: -1, out: 6, height: 30 },
    { from: 110, to: 520, side: 1, out: 3, height: 26 },
    { from: 110, to: 500, side: -1, out: 3, height: 26 },
    { from: 530, to: 745, side: -1, out: 2, height: 62 },
  ],
  caves: [{ from: 178, to: 428, rise: 17 }],
  ice: [
    { x: -9, z: 215, halfWidth: 6, length: 50 },
    { x: 8, z: 320, halfWidth: 6, length: 60 },
  ],
  scenery: [
    { kind: 'icefall', x: -36, z: 96 },
    { kind: 'snowcat', x: 17, z: 500, yaw: -0.35 },
    { kind: 'snowcat', x: -17, z: 590, yaw: 0.4 },
    { kind: 'snowcat', x: 18, z: 665, yaw: -0.3 },
    { kind: 'snowcat', x: -19, z: 735, yaw: 0.4 },
  ],
  stands: [
    { x: -20, z: 520, count: 5, spread: 5 },
    { x: 22, z: 600, count: 5, spread: 4 },
  ],
  rails: [
    { kind: 'log', x: 12, z: 62, length: 46, height: 0.9, endX: 8, rideOn: true, natural: 'ice' },
    { kind: 'log', x: -9, z: 275, length: 50, height: 0.9, endX: -6, rideOn: true, natural: 'ice' },
    { kind: 'log', x: 10, z: 560, length: 40, height: 0.9, endX: 6, rideOn: true, natural: 'tree' },
  ],
  fog: [{ from: 380, to: 790, blend: 110, near: 18, far: 230 }],
};
