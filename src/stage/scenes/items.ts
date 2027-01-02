// One second each: the Tow Rope and the Snowball, on the straight in Tall Timber. The rope pulls
// whoever threw it, as it does in a race, so it is Bex who flies past the lens.

import type { StageScene } from '../scene';

export const ROPE: StageScene = {
  id: 'rope',
  name: 'Bex ropes Moss',
  course: 'big-mountain',
  length: 1.15,
  riders: [
    { who: 'moss', z: 1323, x: -0.4, speed: 20, drive: 'pilot' },
    { who: 'bex', z: 1310, x: 1.9, speed: 20, drive: 'pilot' },
  ],
  items: [{ at: 0.05, by: 'bex', kind: 'rope', target: 'moss' }],
  cues: [
    { at: 0, who: 'moss', pose: 'ride', face: 'stoned' },
    { at: 0, who: 'bex', pose: 'ride', face: 'eager' },
    { at: 0.46, who: 'bex', pose: 'towed', face: 'grin' },
    { at: 0.5, who: 'moss', face: 'paranoid', head: [55, 0] },
  ],
  shots: [
    { at: 0, name: '9 rope', from: { z: 1338.5, x: 4.4, up: 0.7 }, look: { z: 1326, x: 1.7, up: 1 }, lens: 42 },
  ],
};

export const SNOWBALL: StageScene = {
  id: 'snowball',
  name: 'Brayden takes a snowball',
  course: 'big-mountain',
  length: 1.3,
  riders: [
    { who: 'brayden', z: 1322, x: 0, speed: 20, drive: 'pilot' },
    { who: 'bex', z: 1341, x: 2.4, speed: 20, drive: 'pilot' },
  ],
  items: [{ at: 0, by: 'bex', kind: 'snowball', target: 'brayden' }],
  cues: [
    { at: 0, who: 'brayden', pose: 'ride', face: 'smug' },
    { at: 0.4, who: 'brayden', face: 'shocked' },
  ],
  shots: [
    { at: 0, name: '10 snowball', from: { with: 'brayden', ahead: 2.3, x: -0.5, up: 0.55 }, look: { with: 'brayden', ahead: 0.3, x: 0.1, up: 0.75 }, lens: 34 },
  ],
};
