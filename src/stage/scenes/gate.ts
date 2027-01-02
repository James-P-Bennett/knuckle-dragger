// Who is who: four riders in the start gate, one line each. Chest up, and the camera never moves.
// Only Serenity's line is recorded. The other mouths move for as long as the lines should last.

import type { OutfitId } from '../../art/cast';
import type { StageRider, StageScene } from '../scene';

const at = (who: OutfitId, x: number, z = 6): StageRider => ({ who, x, z, drive: 'stand' });

// Nobody sees the whole line, so everyone stands where they fill a picture.
const RIDERS = [
  at('serenity', -5.1),
  at('joe', -3.9), // in her lane, which is his mistake
  at('mabel', -6.7, 1.6),
  at('moss', -2, 0.8),
  at('bex', 5.1),
  at('duke', 6.4, 4.7), // behind Bex
  at('vadim', 5.2, -0.4),
  at('tori', 8.4, 0.4),
];

const DUKE = 0;
const SERENITY = 2.2;
const JOE = 4.6;
const BEX = 5.8;

export const GATE: StageScene = {
  id: 'gate',
  name: 'Four riders in the gate',
  course: 'big-mountain',
  length: 8,
  riders: RIDERS,
  cues: [
    ...RIDERS.map(({ who }) => ({ at: 0, who, pose: 'gate' as const, move: 'idle' as const })),
    { at: DUKE, who: 'duke', move: 'hairSweep', cut: true },
    { at: DUKE + 0.15, who: 'duke', mouth: 1.8 },
    { at: SERENITY, who: 'joe', pose: 'gate', move: 'lookAway', cut: true },
    { at: SERENITY, who: 'serenity', move: 'peekShove', line: 'serenity-gate-1', cut: true },
    { at: SERENITY + 1.72, who: 'joe', move: 'shoved' },
    { at: JOE, who: 'joe', move: 'bangStick', cut: true },
    { at: JOE + 0.1, who: 'joe', mouth: 0.9 },
    { at: BEX, who: 'bex', move: 'toCamera', cut: true },
    { at: BEX, who: 'duke', move: 'idle', cut: true },
    { at: BEX + 0.1, who: 'bex', mouth: 1.9 },
  ],
  panels: [
    { at: DUKE, until: SERENITY, who: 'duke', words: 'Duke has equipment problems.', says: DUKE + 0.15, balloon: [1062, 152, 270], mouth: [800, 330] },
  ],
  shots: [
    { at: DUKE, name: '4 Duke', from: { with: 'duke', ahead: 2.4, x: -0.4, up: 1.5 }, look: { with: 'duke', ahead: 0.2, x: 0, up: 1.68 }, lens: 32 },
    { at: SERENITY, name: '5 Serenity', from: { with: 'serenity', ahead: 2.7, x: 0.3, up: 1.45 }, look: { with: 'serenity', ahead: 0.2, x: 0.55, up: 1.5 }, lens: 34 },
    { at: JOE, name: '6 Joe', from: { with: 'joe', ahead: 2.5, x: -0.4, up: 1.2 }, look: { with: 'joe', ahead: 0.2, x: 0, up: 1.5 }, lens: 36 },
    { at: BEX, name: '7 Bex', from: { with: 'bex', ahead: 2.3, x: -0.5, up: 1 }, look: { with: 'bex', ahead: 0.25, x: 0.35, up: 1.45 }, lens: 37 },
  ],
};
