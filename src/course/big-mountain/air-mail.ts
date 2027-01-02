// Air Mail: one jump after another, each bigger than the last, with a crevasse in the middle.
//
// Between jumps the snow leans from one wall toward the other. It is level again 30 m before a lip.

import type { Piece } from '../join';

export const AIR_MAIL: Piece = {
  name: 'Air Mail',
  length: 1780,
  moods: [{ z: 0, warm: [1, 1, 1], cool: [1, 1, 1], sky: [1, 1, 1] }],
  pennants: [136, 460, 590, 1125, 1600],
  crates: [{ x: 1, z: 1490 }],

  line: [
    { z: 0, x: 0 },
    { z: 140, x: -12 },
    { z: 250, x: 0 },
    { z: 380, x: 22 },
    { z: 520, x: 48 },
    { z: 640, x: 36 },
    { z: 730, x: 32 },
    { z: 860, x: 44 },
    { z: 960, x: 42 },
    { z: 1100, x: 32 },
    { z: 1230, x: 24 },
    { z: 1380, x: 20 },
    { z: 1520, x: 4 },
    { z: 1660, x: 4 },
    { z: 1780, x: 6 },
  ],

  tilt: [
    { z: 10, v: 0 },
    { z: 75, v: 0 },
    { z: 132, v: -0.17 },
    { z: 200, v: 0 },
    { z: 330, v: 0 },
    { z: 400, v: 0.16 },
    { z: 460, v: 0.05 },
    { z: 540, v: -0.15 },
    { z: 635, v: 0 },
    { z: 780, v: 0 },
    { z: 835, v: 0.09 },
    { z: 890, v: 0 },
    { z: 1000, v: 0 },
    { z: 1070, v: -0.1 },
    { z: 1150, v: -0.1 },
    { z: 1212, v: 0 },
    { z: 1400, v: 0 },
    { z: 1500, v: 0.18 },
    { z: 1570, v: 0 },
    { z: 1650, v: -0.12 },
    { z: 1740, v: 0 },
  ],

  gullies: [
    // Left of the line out of the first landing, swinging across under the shelf.
    { path: [{ x: 22, z: 325 }, { x: 10, z: 400 }, { x: 18, z: 490 }, { x: 8, z: 590 }], halfWidth: 13, depth: 4 },
    { path: [{ x: 4, z: 995 }, { x: 14, z: 1060 }, { x: 2, z: 1125 }, { x: 14, z: 1200 }], halfWidth: 14, depth: 4 },
    // The long one that winds away from the biggest landing.
    { path: [{ x: 0, z: 1440 }, { x: -16, z: 1510 }, { x: 14, z: 1600 }, { x: -10, z: 1690 }, { x: 0, z: 1770 }], halfWidth: 17, depth: 5.5 },
    // The snow beside the crevasse ramp falls away toward the rim, so the blue shows from up the slope.
    { path: [{ x: 11.5, z: 825 }, { x: 11.5, z: 900 }, { x: 11.5, z: 936 }, { x: 11.5, z: 975 }], halfWidth: 8, depth: 4.5 },
    { path: [{ x: -38, z: 810 }, { x: -36, z: 900 }, { x: -36, z: 936 }, { x: -36, z: 980 }], halfWidth: 17, depth: 7 },
  ],

  drifts: [
    { edge: [{ x: -28, z: 126 }, { x: 4, z: 114 }], height: 1.8, run: 18, fall: 7 },
    { edge: [{ x: -6, z: 386 }, { x: 30, z: 400 }], height: 1.6, run: 16, fall: 7 },
    { edge: [{ x: -30, z: 812 }, { x: 8, z: 798 }], height: 1.8, run: 18, fall: 7 },
    { edge: [{ x: 2, z: 1106 }, { x: 32, z: 1092 }], height: 1.8, run: 18, fall: 7 },
    { edge: [{ x: -34, z: 1572 }, { x: 2, z: 1588 }], height: 2.2, run: 20, fall: 8 },
    { edge: [{ x: -4, z: 1682 }, { x: 32, z: 1666 }], height: 2, run: 20, fall: 8 },
  ],

  // Five great knuckles of rock, in sight from the top of the biggest drop.
  markers: [{ x: -14, z: 462 }],
  landmarks: [{ x: 66, z: 1700, size: 60 }],

  grade: [
    { z: 30, v: 0.36 },
    { z: 75, v: 0.5 },
    { z: 190, v: 0.3 },
    { z: 245, v: 0.3 },
    { z: 275, v: 0.58 },
    { z: 370, v: 0.55 },
    { z: 440, v: 0.3 },
    { z: 680, v: 0.28 },
    { z: 710, v: 0.58 },
    { z: 810, v: 0.55 },
    { z: 880, v: 0.3 },
    { z: 928, v: 0.24 },
    { z: 956, v: 0.2 },
    { z: 978, v: 0.58 },
    { z: 1080, v: 0.5 },
    { z: 1170, v: 0.27 },
    { z: 1260, v: 0.26 },
    { z: 1290, v: 0.6 },
    { z: 1500, v: 0.55 },
    { z: 1630, v: 0.3 },
    { z: 1760, v: 0.28 },
  ],

  halfWidth: [
    { z: 40, v: 26 },
    { z: 400, v: 32 },
    { z: 600, v: 30 },
    { z: 700, v: 32 },
    { z: 960, v: 34 },
    { z: 1150, v: 30 },
    { z: 1300, v: 36 },
    { z: 1760, v: 30 },
  ],

  forest: [
    { z: 20, v: 0.7 },
    { z: 400, v: 1 },
    { z: 900, v: 0.4 },
    { z: 1300, v: 0.9 },
  ],

  rollers: [
    { z: 40, v: 0.2 },
    { z: 440, v: 0.5 },
    { z: 640, v: 0.2 },
    { z: 1760, v: 0.1 },
  ],

  kickers: [
    // Small: one to warm up on.
    { x: -9, z: 50, halfWidth: 7, length: 12, height: 2 },
    // Medium, over a steep landing.
    { x: 0, z: 230, halfWidth: 12, length: 18, height: 4 },
    // Large, off a 12 m cliff.
    { x: -6, z: 670, halfWidth: 12, length: 24, height: 7 },
    // Medium again, over the crevasse.
    { x: -8, z: 912, halfWidth: 12, length: 18, height: 4, made: 'ice' },
    // The big one, off a 20 m cliff.
    { x: -8, z: 1246, halfWidth: 15, length: 30, height: 10 },
  ],

  cliffs: [
    // A shelf on the left that stays high while the run drops away beside it. Its lip runs down the hill.
    { edge: [{ x: -30, z: 590 }, { x: -9, z: 445 }], drop: 10, around: 110, ragged: 1.2, grows: true },
    { edge: [{ x: -75, z: 696 }, { x: 7, z: 696 }], drop: 12, around: 110, side: 17, ragged: 0.5 },
    { edge: [{ x: -80, z: 1278 }, { x: 8, z: 1278 }], drop: 20, around: 150, side: 28, ragged: 0.6 },
  ],

  gaps: [
    // The crevasse, right across the run.
    {
      path: [{ x: -70, z: 940, width: 20 }, { x: -20, z: 946, width: 27 }, { x: 12, z: 947, width: 27 }, { x: 70, z: 956, width: 18 }],
      depth: 38,
      ragged: 1,
    },
    // A crack that runs on down the hill, with a rim to grind.
    { path: [{ x: -29, z: 1020, width: 0 }, { x: -28.5, z: 1038, width: 6 }, { x: -26, z: 1108, width: 7 }, { x: -25, z: 1132, width: 0 }], depth: 26, ragged: 0.5 },
  ],

  // The safe way over.
  decks: [{ x: 25, z: 928, halfWidth: 7, length: 38, rise: 0, sign: 'SNOW BRIDGE', rope: 128 }],

  edges: [
    { on: 'cliff', index: 0, fromX: -10, toX: -28, natural: 'rock' },
    { on: 'gap', index: 1, side: 1, from: 0.14, to: 0.86, natural: 'ice' },
  ],

  ice: [{ x: 12, z: 1140, halfWidth: 9, length: 50 }],

  walls: [
    { from: 0, to: 110, side: -1, out: 7, height: 26 },
    { from: 10, to: 220, side: 1, out: 6, height: 24 },
    { from: 100, to: 420, side: -1, out: 7, height: 34 },
    { from: 460, to: 800, side: 1, out: 6, height: 30 },
    { from: 470, to: 900, side: -1, out: 6, height: 36 },
    { from: 980, to: 1250, side: 1, out: 6, height: 40 },
    { from: 1020, to: 1265, side: -1, out: 6, height: 44 },
    { from: 1310, to: 1600, side: -1, out: 9, height: 46 },
    { from: 1370, to: 1550, side: 1, out: 9, height: 30 },
  ],

  // On the way to the two big jumps.
  views: [{ x: 0, z: 490, halfWidth: 34, length: 70 }, { x: 0, z: 1120, halfWidth: 34, length: 120 }],
  stands: [
    { x: 31, z: 150, count: 5, spread: 3 },
    { x: 25, z: 520, count: 6, spread: 5 },
    { x: 24, z: 1170, count: 4, spread: 4 },
  ],
  rocks: [
    { x: 25, z: 370, radius: 2.4 },
    { x: -28, z: 850, radius: 2.4 },
  ],

  rails: [
    // A ridge of ice beside the first ramp.
    { kind: 'log', x: 12, z: 40, length: 52, height: 0.9, rideOn: true, natural: 'ice' },
    // A fallen tree in the low line, under the shelf.
    { kind: 'log', x: 6, z: 500, length: 34, height: 0.9, endX: 9, rideOn: true, natural: 'tree' },
    // And one lying across the crevasse, for anyone who trusts it.
    { kind: 'log', x: 12.5, z: 922, length: 52, height: 0.5, endX: 11, span: true, natural: 'tree' },
    { kind: 'rail', x: -14, z: 1162, length: 54, height: 0.9, endX: -9 },
  ],
};
