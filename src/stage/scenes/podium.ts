// The last joke: Duke lost, and Mabel is at bingo. One camera, no cuts. Neither line is recorded yet.

import type { StageScene } from '../scene';

export const PODIUM_SCENE: StageScene = {
  id: 'podium',
  name: 'Gran wins and takes a call',
  course: 'big-mountain',
  length: 3.5,
  riders: [
    { who: 'mabel', place: 1, drive: 'stand' },
    { who: 'duke', place: 2, damage: 4, drive: 'stand' },
    { who: 'vadim', place: 3, drive: 'stand' },
  ],
  cues: [
    { at: 0, who: 'mabel', pose: 'gate', move: 'answer', cut: true },
    { at: 0, who: 'duke', pose: 'gate', face: 'hurt', move: 'excuse', cut: true },
    { at: 0, who: 'vadim', pose: 'gate', move: 'idle', cut: true },
    { at: 0.2, who: 'duke', face: 'neutral', mouth: 0.8 },
    { at: 1.05, who: 'duke', face: 'hurt' },
    { at: 1.3, who: 'mabel', mouth: 2.2 }, // her phone rings at 0.9
  ],
  shots: [
    { at: 0, name: '15 podium', from: { with: 'mabel', ahead: -7, x: 0.5, up: 0.8 }, look: { with: 'mabel', ahead: 0, x: 1.12, up: 1.25 }, lens: 16 },
  ],
};
