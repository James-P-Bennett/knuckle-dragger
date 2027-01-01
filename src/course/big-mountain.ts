// Big Mountain: the steep replacement for First Chair. Only Air Mail is built so far, with a short
// run in from the gate and a short run out, so it can be ridden and judged on its own.
//
// Big air comes from the drop behind a lip, not from a taller ramp. Every gap can be cleared by
// rolling off the ramp at 26 m/s, and there is a way around each one.
//
// Between jumps the snow leans from one wall toward the other. It is level again 30 m before a lip.

import type { Course } from './format';

export const BIG_MOUNTAIN: Course = {
  id: 'big-mountain',
  name: 'Big Mountain',
  seed: 4411,
  length: 1900,
  runout: 300,
  bankGain: 10,
  look: 'mountain',
  tallTrees: 2.3,
  pennants: [84, 236, 560, 690, 1225, 1700],

  line: [
    { z: -240, x: 0 },
    { z: 0, x: 0 },
    { z: 120, x: 0 },
    { z: 240, x: -12 },
    { z: 350, x: 0 },
    { z: 480, x: 22 },
    { z: 620, x: 48 },
    { z: 740, x: 36 },
    { z: 830, x: 32 },
    { z: 960, x: 44 },
    { z: 1060, x: 42 },
    { z: 1200, x: 20 },
    { z: 1330, x: 16 },
    { z: 1480, x: 16 },
    { z: 1620, x: -4 },
    { z: 1760, x: 4 },
    { z: 1900, x: 6 },
    { z: 2720, x: 6 },
  ],

  tilt: [
    { z: 40, v: 0 },
    { z: 80, v: 0.1 },
    { z: 118, v: 0 },
    { z: 175, v: 0 },
    { z: 232, v: -0.17 },
    { z: 300, v: 0 },
    { z: 430, v: 0 },
    { z: 500, v: 0.16 },
    { z: 560, v: 0.05 },
    { z: 640, v: -0.15 },
    { z: 735, v: 0 },
    { z: 880, v: 0 },
    { z: 935, v: 0.16 },
    { z: 990, v: 0 },
    { z: 1100, v: 0 },
    { z: 1170, v: -0.17 },
    { z: 1250, v: -0.1 },
    { z: 1312, v: 0 },
    { z: 1500, v: 0 },
    { z: 1600, v: 0.18 },
    { z: 1670, v: 0 },
    { z: 1750, v: -0.12 },
    { z: 1840, v: 0 },
  ],

  gullies: [
    // Left of the line out of the first landing, swinging across under the shelf.
    { path: [{ x: 22, z: 425 }, { x: 10, z: 500 }, { x: 18, z: 590 }, { x: 8, z: 690 }], halfWidth: 13, depth: 4 },
    { path: [{ x: 4, z: 1095 }, { x: 14, z: 1160 }, { x: 2, z: 1225 }, { x: 14, z: 1300 }], halfWidth: 14, depth: 4 },
    // The long one that winds away from the biggest landing.
    { path: [{ x: 0, z: 1540 }, { x: -16, z: 1610 }, { x: 14, z: 1700 }, { x: -10, z: 1790 }, { x: 0, z: 1870 }], halfWidth: 17, depth: 5.5 },
    // The snow beside the crevasse ramp falls away toward the rim, so the blue shows from up the slope.
    { path: [{ x: 11.5, z: 925 }, { x: 11.5, z: 1000 }, { x: 11.5, z: 1036 }, { x: 11.5, z: 1075 }], halfWidth: 8, depth: 4.5 },
    { path: [{ x: -38, z: 910 }, { x: -36, z: 1000 }, { x: -36, z: 1036 }, { x: -36, z: 1080 }], halfWidth: 17, depth: 7 },
  ],

  drifts: [
    { edge: [{ x: -28, z: 226 }, { x: 4, z: 214 }], height: 1.8, run: 18, fall: 7 },
    { edge: [{ x: -6, z: 486 }, { x: 30, z: 500 }], height: 1.6, run: 16, fall: 7 },
    { edge: [{ x: -30, z: 912 }, { x: 8, z: 898 }], height: 1.8, run: 18, fall: 7 },
    { edge: [{ x: 2, z: 1206 }, { x: 32, z: 1192 }], height: 1.8, run: 18, fall: 7 },
    { edge: [{ x: -34, z: 1672 }, { x: 2, z: 1688 }], height: 2.2, run: 20, fall: 8 },
    { edge: [{ x: -4, z: 1782 }, { x: 32, z: 1766 }], height: 2, run: 20, fall: 8 },
  ],

  // Five great knuckles of rock, in sight from the top of the biggest drop.
  landmarks: [{ x: 66, z: 1800, size: 60 }],

  grade: [
    { z: 0, v: 0.35 },
    { z: 40, v: 0.5 },
    { z: 130, v: 0.36 },
    { z: 175, v: 0.5 },
    { z: 290, v: 0.3 },
    { z: 345, v: 0.3 },
    { z: 375, v: 0.58 },
    { z: 470, v: 0.55 },
    { z: 540, v: 0.3 },
    { z: 780, v: 0.28 },
    { z: 810, v: 0.58 },
    { z: 910, v: 0.55 },
    { z: 980, v: 0.3 },
    { z: 1028, v: 0.24 },
    { z: 1056, v: 0.2 },
    { z: 1078, v: 0.58 },
    { z: 1180, v: 0.5 },
    { z: 1270, v: 0.27 },
    { z: 1360, v: 0.26 },
    { z: 1390, v: 0.6 },
    { z: 1600, v: 0.55 },
    { z: 1730, v: 0.3 },
    { z: 1900, v: 0.18 },
  ],

  halfWidth: [
    { z: 0, v: 24 },
    { z: 140, v: 26 },
    { z: 500, v: 32 },
    { z: 700, v: 30 },
    { z: 800, v: 32 },
    { z: 1060, v: 34 },
    { z: 1250, v: 30 },
    { z: 1400, v: 36 },
    { z: 1900, v: 32 },
  ],

  forest: [
    { z: 0, v: 0.7 },
    { z: 500, v: 1 },
    { z: 1000, v: 0.4 },
    { z: 1400, v: 0.9 },
  ],

  rollers: [
    { z: 0, v: 0.1 },
    { z: 60, v: 0.5 },
    { z: 140, v: 0.2 },
    { z: 540, v: 0.5 },
    { z: 740, v: 0.2 },
    { z: 1900, v: 0.1 },
  ],

  kickers: [
    // Small: one to warm up on.
    { x: -9, z: 150, halfWidth: 7, length: 12, height: 2 },
    // Medium, over a steep landing.
    { x: 0, z: 330, halfWidth: 12, length: 18, height: 4 },
    // Large, off a 12 m cliff.
    { x: -6, z: 770, halfWidth: 12, length: 24, height: 7 },
    // Medium again, over the crevasse.
    { x: -8, z: 1012, halfWidth: 12, length: 18, height: 4 },
    // The big one, off a 20 m cliff.
    { x: -8, z: 1346, halfWidth: 15, length: 30, height: 10 },
  ],

  cliffs: [
    // A shelf on the left that stays high while the run drops away beside it. Its lip runs down the hill.
    { edge: [{ x: -30, z: 690 }, { x: -9, z: 545 }], drop: 10, around: 110, ragged: 1.2 },
    { edge: [{ x: -75, z: 796 }, { x: 7, z: 796 }], drop: 12, around: 110, side: 14, ragged: 0.5 },
    { edge: [{ x: -80, z: 1378 }, { x: 8, z: 1378 }], drop: 20, around: 150, side: 18, ragged: 0.6 },
  ],

  gaps: [
    // The crevasse, right across the run.
    {
      path: [{ x: -70, z: 1040, width: 20 }, { x: -20, z: 1046, width: 27 }, { x: 12, z: 1047, width: 27 }, { x: 70, z: 1056, width: 18 }],
      depth: 38,
      ragged: 1,
    },
    // A crack that runs on down the hill, with a rim to grind.
    { path: [{ x: -25, z: 1092, width: 0 }, { x: -24, z: 1112, width: 7 }, { x: -19, z: 1190, width: 8 }, { x: -18, z: 1215, width: 0 }], depth: 26, ragged: 0.5 },
  ],

  // The safe way over.
  decks: [{ x: 25, z: 1028, halfWidth: 6, length: 38, rise: 0, sign: 'SNOW BRIDGE', rope: 900 }],

  edges: [
    { on: 'cliff', index: 0, fromX: -10, toX: -28, natural: 'rock' },
    { on: 'gap', index: 1, side: 1, from: 0.14, to: 0.86, natural: 'ice' },
  ],

  ice: [{ x: 12, z: 1240, halfWidth: 9, length: 50 }],

  walls: [
    { from: 20, to: 190, side: -1, out: 7, height: 26 },
    { from: 60, to: 320, side: 1, out: 6, height: 24 },
    { from: 200, to: 520, side: -1, out: 7, height: 34 },
    { from: 560, to: 900, side: 1, out: 6, height: 30 },
    { from: 570, to: 1000, side: -1, out: 6, height: 36 },
    { from: 1080, to: 1350, side: 1, out: 6, height: 40 },
    { from: 1120, to: 1365, side: -1, out: 6, height: 44 },
    { from: 1410, to: 1700, side: -1, out: 9, height: 46 },
    { from: 1470, to: 1650, side: 1, out: 9, height: 30 },
  ],

  stands: [
    { x: 20, z: 250, count: 5, spread: 5 },
    { x: 25, z: 620, count: 6, spread: 5 },
    { x: 24, z: 1270, count: 4, spread: 4 },
  ],
  rocks: [
    { x: 18, z: 470, radius: 2.4 },
    { x: -22, z: 960, radius: 2.6 },
  ],

  rails: [
    // A ridge of ice beside the first ramp.
    { kind: 'log', x: 12, z: 140, length: 52, height: 0.9, rideOn: true, natural: 'ice' },
    // A fallen tree in the low line, under the shelf.
    { kind: 'log', x: 6, z: 600, length: 34, height: 0.9, endX: 9, rideOn: true, natural: 'tree' },
    // And one lying across the crevasse, for anyone who trusts it.
    { kind: 'log', x: 12.5, z: 1022, length: 52, height: 0.5, endX: 11, span: true, natural: 'tree' },
    { kind: 'rail', x: -14, z: 1262, length: 54, height: 0.9, endX: -9 },
  ],

  fog: [],
  sections: [
    { name: 'Top Gate', z: 0 },
    { name: 'Air Mail', z: 110 },
  ],
  fences: [
    { from: -10, to: 60, side: -1 },
    { from: -10, to: 60, side: 1 },
  ],
  lifts: [],
  startSlots: 8,
  slotSpacing: 3.4,
};
