// The first thing anyone sees: Mabel punches Duke off the cornice and follows him down.

import type { StageScene } from '../scene';

export const COLD_OPEN: StageScene = {
  id: 'cold-open',
  name: 'Gran punches the Champ off a cliff',
  course: 'big-mountain',
  length: 7,
  riders: [
    { who: 'mabel', z: 656, x: -8, speed: 17, meter: 1 },
    { who: 'duke', z: 656, x: -9.15, speed: 17, damage: 1 },
  ],
  fights: [{
    a: 'mabel', b: 'duke', hits: [2, 2],
    blows: [
      { lands: 0.7, by: 'duke', dir: 'right', blocked: true },
      { lands: 1.8, by: 'mabel', dir: 'up' },
    ],
  }],
  cues: [
    { at: 0, who: 'duke', face: 'smug', head: [-48, 4] },
    { at: 0, who: 'mabel', face: 'angry', head: [42, -14] },
    { at: 0.72, who: 'duke', face: 'shocked' },
    { at: 1.1, who: 'mabel', face: 'eager' },
    { at: 1.78, who: 'duke', face: 'scream', head: [0, 0] },
    { at: 1.9, who: 'mabel', face: 'grin', head: [0, 0] },
    { at: 2.1, who: 'mabel', keys: { super: true }, for: 0.95 },
  ],
  logo: [{ at: 3.4 }], // on her landing
  shots: [
    { at: 0, name: '1a faces', from: { with: 'mabel', ahead: 2.1, x: -0.5, up: 0.75 }, look: ['mabel', 'duke'], lookUp: 1.15, lens: 46 },
    { at: 1.5, name: '1b punch', from: { z: 693.5, x: -7.6, up: 15.6 }, look: ['mabel', 'duke'], lookUp: 1.2, lens: 27 },
    { at: 2.05, name: '1c over the lens', from: { z: 713, x: -8.8, up: 6.5 }, look: 'mabel', lookUp: 0.9, lens: 55 },
    { at: 3, name: '2 landing', from: { z: 733, x: -8.5, up: 0.8 }, look: 'mabel', lookUp: 0.9, lens: 45 },
  ],
};
