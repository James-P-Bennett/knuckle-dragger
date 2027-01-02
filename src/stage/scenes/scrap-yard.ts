// Two quick shots in the Scrap Yard, both without words: three riders off the steel ramp at once,
// and Moss a long way up on the lift cable.

import type { StageScene } from '../scene';

export const RAMPS: StageScene = {
  id: 'ramps',
  name: 'Three riders off the steel ramp',
  course: 'big-mountain',
  length: 1,
  riders: [
    { who: 'tori', z: 4471, x: 0.2, speed: 23 },
    { who: 'vadim', z: 4469.5, x: -4.2, speed: 23 },
    { who: 'joe', z: 4469, x: 4.4, speed: 23 },
  ],
  cues: [
    { at: 0.2, who: 'tori', keys: { trick: 1 }, for: 0.9, face: 'scream' },
    { at: 0, who: 'vadim', face: 'neutral' },
    { at: 0.3, who: 'joe', keys: { trick: 2 }, for: 0.8, face: 'eager' },
  ],
  shots: [
    { at: 0, name: '11 ramps', from: { z: 4492, x: 0, up: 0.6 }, look: { z: 4478, x: 0, up: 7.8 }, lens: 44 },
  ],
};

export const CABLE: StageScene = {
  id: 'cable',
  name: 'Moss on the lift cable',
  course: 'big-mountain',
  length: 1,
  riders: [{ who: 'moss', z: 4638, x: -15.8, up: 4.55, speed: 21 }],
  cues: [{ at: 0, who: 'moss', face: 'stoned' }, { at: 0.5, who: 'moss', face: 'paranoid' }],
  shots: [
    { at: 0, name: '12 cable', from: { with: 'moss', ahead: 2, x: -4.5, up: 0.7 }, look: 'moss', lookUp: 0.9, lens: 42 },
  ],
};
