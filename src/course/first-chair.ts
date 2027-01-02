// Course one: First Chair. The basic peak, where a new player learns the game.
//
// The rhythm, top to bottom:
//   First Chair    wide and fast, long easy bends, two small kickers to learn on
//   Tall Timber    narrow and turny, banked bends, trees to pick a way through
//   Air Mail       straight, one jump after another, each bigger than the last
//   Milk Run       light fog, calm rolling snow, a rest before the finale
//   Scrap Yard     rails, boxes and logs in lanes
//   Last Call      the steepest pitch, then one huge jump into the finish

import type { Course } from './format';

export const FIRST_CHAIR: Course = {
  id: 'first-chair',
  name: 'First Chair',
  seed: 2027,
  length: 4900,
  runout: 130,

  line: [
    { z: -400, x: 0 },
    { z: 0, x: 0 },
    { z: 120, x: 0 },
    { z: 330, x: 26 },
    { z: 560, x: -14 },
    { z: 760, x: 6 },
    // Tall Timber
    { z: 920, x: 34 },
    { z: 1070, x: -12 },
    { z: 1225, x: 36 },
    { z: 1375, x: -14 },
    { z: 1540, x: 30 },
    { z: 1700, x: 8 },
    // Air Mail
    { z: 1860, x: 0 },
    { z: 2200, x: -6 },
    { z: 2560, x: 0 },
    { z: 2740, x: 10 },
    // Milk Run
    { z: 2960, x: 48 },
    { z: 3200, x: -6 },
    { z: 3430, x: 32 },
    // Scrap Yard
    { z: 3620, x: 18 },
    { z: 3900, x: 10 },
    { z: 4160, x: 16 },
    // Last Call
    { z: 4330, x: -14 },
    { z: 4500, x: 0 },
    { z: 4660, x: 0 },
    { z: 5600, x: 0 },
  ],

  grade: [
    { z: 0, v: 0.24 },
    { z: 60, v: 0.38 },
    { z: 330, v: 0.34 },
    { z: 780, v: 0.3 },
    { z: 900, v: 0.27 },
    { z: 1620, v: 0.27 },
    { z: 1780, v: 0.33 },
    // Each landing on the jump line drops away, and the snow levels before the next ramp.
    { z: 1880, v: 0.29 },
    { z: 1950, v: 0.38 },
    { z: 2040, v: 0.27 },
    { z: 2115, v: 0.4 },
    { z: 2215, v: 0.27 },
    { z: 2300, v: 0.42 },
    { z: 2420, v: 0.27 },
    { z: 2510, v: 0.43 },
    { z: 2640, v: 0.28 },
    { z: 2800, v: 0.26 },
    { z: 3420, v: 0.26 },
    { z: 3560, v: 0.3 },
    { z: 4180, v: 0.28 },
    { z: 4330, v: 0.42 },
    { z: 4560, v: 0.36 },
    { z: 4700, v: 0.5 },
    { z: 4830, v: 0.28 },
    { z: 4900, v: 0.22 },
  ],

  halfWidth: [
    { z: 0, v: 30 },
    { z: 120, v: 38 },
    { z: 700, v: 38 },
    { z: 880, v: 24 },
    { z: 1620, v: 24 },
    { z: 1780, v: 32 },
    { z: 2660, v: 32 },
    { z: 2820, v: 28 },
    { z: 3420, v: 28 },
    { z: 3560, v: 36 },
    { z: 4180, v: 36 },
    { z: 4330, v: 28 },
    { z: 4560, v: 28 },
    { z: 4800, v: 36 },
  ],

  forest: [
    { z: 0, v: 0.9 },
    { z: 740, v: 1.1 },
    { z: 880, v: 2.6 },
    { z: 1640, v: 2.6 },
    { z: 1800, v: 1 },
    { z: 2700, v: 1.2 },
    { z: 2880, v: 2 },
    { z: 3420, v: 1.8 },
    { z: 3560, v: 0.9 },
    { z: 4260, v: 1.4 },
    { z: 4540, v: 1 },
  ],

  rollers: [
    { z: 60, v: 0 },
    { z: 200, v: 0.7 },
    { z: 760, v: 0.7 },
    { z: 880, v: 0.25 },
    { z: 1700, v: 0.2 },
    { z: 2680, v: 0.1 },
    { z: 2820, v: 1.1 },
    { z: 3400, v: 1.1 },
    { z: 3540, v: 0.1 },
    { z: 4300, v: 0.1 },
  ],

  bankGain: 13,

  // A row to a section, after the landings and well before the next lip, and two over side hits.
  crates: [
    { x: 1, z: 790 },
    { x: -11.5, z: 1310, up: 6 },
    { x: -3, z: 1640 },
    { x: 4, z: 2600 },
    { x: 0, z: 3340 },
    { x: 3, z: 3730 },
    { x: -20, z: 3927, up: 7 },
    { x: 1, z: 4440 },
  ],

  kickers: [
    // First Chair: small ones, off the racing line, so the first jump is a choice.
    { x: -11, z: 420, halfWidth: 6, length: 15, height: 2.3 },
    { x: 13, z: 640, halfWidth: 6, length: 16, height: 2.7 },
    // Tall Timber: a side hit for riders who take the inside.
    { x: -13, z: 1290, halfWidth: 4, length: 12, height: 1.9 },
    // Air Mail: big on one side, small on the other, then one everybody shares.
    { x: 11, z: 1890, halfWidth: 7, length: 17, height: 3 },
    { x: -12, z: 1896, halfWidth: 6, length: 13, height: 1.9 },
    { x: -11, z: 2054, halfWidth: 7, length: 18, height: 3.5 },
    { x: 12, z: 2060, halfWidth: 6, length: 14, height: 2.2 },
    { x: 11, z: 2232, halfWidth: 7.5, length: 20, height: 4 },
    { x: -12, z: 2238, halfWidth: 6, length: 15, height: 2.5 },
    { x: 0, z: 2436, halfWidth: 15, length: 23, height: 4.7 },
    // Scrap Yard: a hip into the last set of rails.
    { x: -20, z: 3905, halfWidth: 5, length: 14, height: 2.4 },
    // Last Call.
    { x: 0, z: 4582, halfWidth: 21, length: 34, height: 10 },
  ],

  stands: [
    { x: -24, z: 250, count: 5, spread: 6 },
    { x: 22, z: 500, count: 6, spread: 7 },
    { x: -14, z: 935, count: 6, spread: 5 },
    { x: 15, z: 1000, count: 6, spread: 5 },
    { x: 14, z: 1085, count: 7, spread: 5 },
    { x: -14, z: 1150, count: 7, spread: 5 },
    { x: -15, z: 1225, count: 7, spread: 5 },
    { x: 14, z: 1310, count: 7, spread: 5 },
    { x: 15, z: 1385, count: 7, spread: 5 },
    { x: -14, z: 1455, count: 8, spread: 5 },
    { x: -14, z: 1545, count: 8, spread: 5 },
    { x: 14, z: 1610, count: 6, spread: 5 },
    { x: -18, z: 2910, count: 5, spread: 6 },
    { x: 17, z: 3090, count: 5, spread: 6 },
    { x: -17, z: 3270, count: 5, spread: 6 },
    { x: 20, z: 4390, count: 5, spread: 5 },
    { x: -20, z: 4455, count: 5, spread: 5 },
  ],

  rocks: [
    { x: 27, z: 320, radius: 2.2 },
    { x: -27, z: 590, radius: 2.4 },
    { x: 17, z: 1160, radius: 1.8 },
    { x: 19, z: 1440, radius: 2 },
    { x: 20, z: 2960, radius: 2.2 },
    { x: -20, z: 3170, radius: 2.4 },
    { x: 16, z: 3330, radius: 2 },
    { x: -19, z: 4370, radius: 2.2 },
  ],

  rails: [
    // One to meet early, on the calm snow after the jump line.
    { kind: 'log', x: 12, z: 2690, length: 28, height: 0.7, rideOn: true },
    // First set: three easy lanes.
    { kind: 'box', x: 0, z: 3590, length: 26, height: 0.6, rideOn: true },
    { kind: 'rail', x: -14, z: 3596, length: 34, height: 0.8, rideOn: true },
    { kind: 'log', x: 14, z: 3596, length: 32, height: 0.8, rideOn: true },
    // Second set: longer, and the side lanes lead back to the middle.
    { kind: 'rail', x: 18, z: 3690, length: 64, height: 0.9, endX: 9 },
    { kind: 'rail', x: -18, z: 3690, length: 64, height: 0.9, endX: -9 },
    // Third set: one rail into the next.
    { kind: 'box', x: 7, z: 3800, length: 24, height: 0.7, rideOn: true },
    { kind: 'rail', x: 7, z: 3836, length: 46, height: 1 },
    { kind: 'log', x: -9, z: 3806, length: 44, height: 0.8 },
    // The long one.
    { kind: 'rail', x: 16, z: 3920, length: 150, height: 1, endX: 4, endHeight: 1.3, rideOn: true },
    { kind: 'box', x: -8, z: 3985, length: 30, height: 0.7 },
    { kind: 'rail', x: -14, z: 4040, length: 56, height: 0.9, endX: -8 },
  ],

  fog: [{ from: 2790, to: 3520, blend: 170, near: 18, far: 210 }],

  sections: [
    { name: 'First Chair', z: 0 },
    { name: 'Tall Timber', z: 830 },
    { name: 'Air Mail', z: 1760 },
    { name: 'Milk Run', z: 2770 },
    { name: 'Scrap Yard', z: 3540 },
    { name: 'Last Call', z: 4260 },
  ],

  fences: [
    { from: -10, to: 130, side: -1 },
    { from: -10, to: 130, side: 1 },
    { from: 860, to: 1000, side: 1 },
    { from: 1010, to: 1130, side: -1 },
    { from: 1160, to: 1290, side: 1 },
    { from: 1310, to: 1440, side: -1 },
    { from: 1470, to: 1610, side: 1 },
    { from: 2890, to: 3030, side: 1 },
    { from: 3130, to: 3270, side: -1 },
    { from: 3560, to: 4180, side: -1 },
    { from: 3560, to: 4180, side: 1 },
    { from: 4540, to: 5040, side: -1 },
    { from: 4540, to: 5040, side: 1 },
  ],

  lifts: [
    { from: 40, to: 800, x: -62, endX: -60 },
    { from: 1800, to: 2720, x: 60, endX: 60 },
    { from: 4180, to: 4960, x: -58, endX: -62 },
  ],

  podium: { x: 0, z: 5082 },

  startSlots: 8,
  slotSpacing: 3.4,
};
