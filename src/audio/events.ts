// What happens in the game, and what it sounds like. The game says what happened and how hard.
// This file decides which sounds that means, so nobody else needs to know a file name.

import type { Bank, SoundName } from './bank';
import { Bus, DUCKS, DuckLevels, Mixer, PlayOptions, Point, Voice } from './mixer';
import type { Rail, Ride, Surface } from './ride-mix';

export interface EventOptions {
  power?: number; // 0 soft to 1 as hard as it gets
  at?: Point; // where it happens. Leave out for the player and the interface
  ride?: Ride;
  surface?: Surface;
  rail?: Rail;
  step?: number; // for chains: how many tricks deep
}

type Full = Required<Pick<EventOptions, 'power' | 'ride' | 'surface' | 'rail' | 'step'>> & { mine: boolean };
type Play = (name: SoundName, o?: PlayOptions, bus?: Bus) => void;
/** Pulls the music and the world down, but only if the event made a sound worth hearing. */
type DuckFor = (levels: DuckLevels, seconds: number, attack: number, release: number) => void;
type Recipe = (play: Play, o: Full, duck: DuckFor) => void;

const near = (amount: number): PlayOptions => ({ rate: 1 - amount / 2 + amount * Math.random() });
/** Semitones of A minor pentatonic, climbing. A chain always sounds like it is going somewhere. */
const CLIMB = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
export const chainRate = (step: number): number => Math.pow(2, CLIMB[Math.max(0, Math.min(CLIMB.length - 1, Math.floor(step)))] / 12);

const one = (name: SoundName, o: PlayOptions = {}, wobble = 0.06): Recipe => (play) => play(name, { ...near(wobble), ...o });
/** Interface and score sounds are in tune, so they never wobble. */
const cue = (name: SoundName, gain = 1): Recipe => (play) => play(name, { gain });

interface Entry { group: string; label: string; run: Recipe }

export const EVENTS = {
  // ---------- riding ----------
  jump: { group: 'Riding', label: 'Jump', run: (play, o) => play(o.ride === 'board' ? 'pop-board' : 'pop-skis', { ...near(0.08), gain: 0.5 + 0.5 * o.power }) },
  land: {
    group: 'Riding', label: 'Landing',
    run: (play, o, duck) => {
      const soft = o.surface === 'powder';
      const p = soft ? o.power * 0.7 : o.power;
      const cutoff = soft ? 2200 : 20000;
      play('land-soft', { ...near(0.1), gain: 0.55 + 0.45 * Math.min(1, p * 2), cutoff });
      if (p > 0.3) play('land-hard', { ...near(0.08), gain: Math.min(1, 0.35 + (p - 0.3) * 1.5), cutoff });
      if (p > 0.78) {
        play('land-brutal', { ...near(0.06), gain: 0.7 + 0.3 * p, cutoff, echo: 0.25 });
        if (o.mine) duck(DUCKS.bigHit, 0.25, 0.01, 0.5);
      }
      if (o.surface === 'ice') play('gear', { ...near(0.1), gain: 0.35 * p });
    },
  },
  crash: {
    group: 'Riding', label: 'Crash',
    run: (play, o, duck) => {
      const cutoff = o.surface === 'powder' ? 3000 : 20000;
      play('crash', { ...near(0.1), gain: 0.55 + 0.45 * o.power, cutoff, echo: 0.3 });
      play('tumble', { ...near(0.14), gain: 0.9, delay: 0.3, cutoff });
      if (o.power > 0.4) play('tumble', { ...near(0.14), gain: 0.6, delay: 0.78, cutoff });
      play('gear', { ...near(0.12), gain: 0.4 + 0.6 * o.power, delay: 0.14 });
      if (o.mine) duck(DUCKS.bigHit, 0.7, 0.01, 0.7);
    },
  },
  tree: {
    group: 'Riding', label: 'Hit a tree',
    run: (play) => {
      play('tree', { ...near(0.1), echo: 0.25 });
      play('gear', { ...near(0.1), gain: 0.6, delay: 0.1 });
    },
  },
  pop: { group: 'Riding', label: 'Well timed jump', run: cue('pop-timed') },
  sketchy: { group: 'Riding', label: 'Shaky landing', run: one('sketchy', {}, 0.1) },
  perfect: { group: 'Riding', label: 'Perfect landing', run: (play) => play('perfect', { delay: 0.05 }) },
  passby: { group: 'Riding', label: 'Something rushes past', run: (play, o) => play('pass-by', { ...near(0.2), gain: 0.3 + 0.7 * o.power }) },

  // ---------- tricks ----------
  spin: { group: 'Tricks', label: 'Spin or flip', run: (play, o) => play('spin', { ...near(0.15), gain: 0.5 + 0.5 * o.power }) },
  grab: { group: 'Tricks', label: 'Grab', run: one('hand-grab', {}, 0.12) },
  rail: {
    group: 'Tricks', label: 'Onto a rail',
    run: (play, o) => play(o.rail === 'metal' ? 'rail-on' : 'wood-on', { ...near(0.1), gain: 0.5 + 0.5 * o.power, echo: 0.12 }),
  },
  swap: { group: 'Tricks', label: 'Change grind', run: (play, o) => play(o.rail === 'metal' ? 'rail-swap' : 'wood-on', { ...near(0.1), gain: o.rail === 'metal' ? 1 : 0.5 }) },
  railEnd: {
    group: 'Tricks', label: 'Off a rail',
    run: (play, o) => play(o.rail === 'metal' ? 'rail-off' : 'hand-grab', { ...near(0.1), gain: 0.5 + 0.5 * o.power }),
  },
  trick: { group: 'Tricks', label: 'Chain grows', run: (play, o) => play('combo', { rate: chainRate(o.step), gain: 0.5 + 0.5 * o.power }) },
  bank: { group: 'Tricks', label: 'Chain scored', run: (play, o) => play('combo-bank', { gain: 0.6 + 0.4 * o.power }) },
  chainLost: { group: 'Tricks', label: 'Chain lost', run: (play) => play('combo-lost', { delay: 0.3 }) }, // after the crash itself
  meterFull: { group: 'Tricks', label: 'Meter full', run: cue('meter-full') },
  meterOut: { group: 'Tricks', label: 'Meter runs out', run: cue('meter-out') },
  super: {
    group: 'Tricks', label: 'Super move',
    run: (play, o, duck) => {
      play('super', { echo: 0.3 });
      if (o.mine) duck(DUCKS.bigHit, 0.4, 0.01, 0.6);
    },
  },

  // ---------- fights ----------
  grabRider: { group: 'Fights', label: 'Grab a rider', run: one('snatch', {}, 0.1) },
  windup: { group: 'Fights', label: 'Wind up', run: one('windup', {}, 0.15) },
  punch: {
    group: 'Fights', label: 'Punch',
    run: (play, o) => play('punch', { ...near(0.14), gain: 0.65 + 0.35 * o.power, echo: 0.08 }),
  },
  block: { group: 'Fights', label: 'Block', run: one('block', {}, 0.12) },
  knockout: {
    group: 'Fights', label: 'Knockout',
    run: (play, o, duck) => {
      play('knockout', { ...near(0.06), echo: 0.45 });
      play('tumble', { ...near(0.1), delay: 0.5 });
      play('gear', { ...near(0.1), gain: 0.7, delay: 0.62 });
      if (o.mine) duck(DUCKS.knockout, 0.7, 0.01, 0.9);
    },
  },
  bail: { group: 'Fights', label: 'Break free', run: one('break-free') },

  // ---------- items ----------
  itemBox: { group: 'Items', label: 'Item box', run: cue('item-box') },
  rocketWax: { group: 'Items', label: 'Rocket Wax', run: one('item-wax') },
  snowball: { group: 'Items', label: 'Snowball thrown', run: one('snowball-throw', {}, 0.12) },
  snowballHit: { group: 'Items', label: 'Snowball hits', run: one('snowball-hit', { echo: 0.1 }, 0.12) },
  iceSlick: { group: 'Items', label: 'Ice Slick', run: one('item-slick') },
  airbag: { group: 'Items', label: 'Airbag opens', run: one('item-airbag', { echo: 0.15 }) },
  airbagHit: { group: 'Items', label: 'Airbag takes a hit', run: one('airbag-hit', {}, 0.15) },
  mouthguard: { group: 'Items', label: 'Mouthguard', run: cue('item-mouthguard') },
  avalancheHorn: {
    group: 'Items', label: 'Avalanche Horn',
    run: (play, _o, duck) => {
      play('item-horn', { echo: 0.5 });
      play('avalanche', { delay: 0.9 });
      duck(DUCKS.bigHit, 2.6, 0.2, 1);
    },
  },

  // ---------- race ----------
  count: { group: 'Race', label: 'Countdown', run: cue('count') },
  go: { group: 'Race', label: 'Go', run: (play) => { play('go', { echo: 0.2 }); play('gate', { echo: 0.2 }); } },
  checkpoint: { group: 'Race', label: 'Checkpoint', run: cue('checkpoint') },
  passed: { group: 'Race', label: 'Gain a place', run: cue('passed') },
  gotPassed: { group: 'Race', label: 'Lose a place', run: cue('got-passed') },
  finish: { group: 'Race', label: 'Finish, on the podium', run: cue('finish') },
  lose: { group: 'Race', label: 'Finish, off the podium', run: cue('lose') },

  // ---------- crowd ----------
  cheer: {
    group: 'Crowd', label: 'Cheer',
    run: (play, o) => {
      play('crowd-cheer', { ...near(0.08), gain: 0.5 + 0.5 * o.power }, 'world');
      if (o.power > 0.5) play('cowbell', { ...near(0.1), gain: 0.7, delay: 0.3, pan: 0.4 }, 'world');
    },
  },
  ooh: { group: 'Crowd', label: 'Ooh', run: (play, o) => play('crowd-ooh', { ...near(0.08), gain: 0.5 + 0.5 * o.power }, 'world') },
  gasp: { group: 'Crowd', label: 'Gasp', run: (play) => play('crowd-gasp', near(0.08), 'world') },
  cowbell: { group: 'Crowd', label: 'Cowbell', run: (play) => play('cowbell', near(0.1), 'world') },

  // ---------- menus ----------
  uiMove: { group: 'Menus', label: 'Move', run: cue('ui-move') },
  uiPick: { group: 'Menus', label: 'Choose', run: cue('ui-pick') },
  uiBack: { group: 'Menus', label: 'Back', run: cue('ui-back') },
  uiNo: { group: 'Menus', label: 'Not allowed', run: cue('ui-no') },
  uiTab: { group: 'Menus', label: 'Change page', run: cue('ui-tab') },
  uiStart: { group: 'Menus', label: 'Start the run', run: cue('ui-start') },
  unlock: { group: 'Menus', label: 'Achievement', run: cue('unlock') },
} satisfies Record<string, Entry>;

export type EventName = keyof typeof EVENTS;
export const EVENT_NAMES = Object.keys(EVENTS) as EventName[];

export class EventSounds {
  constructor(private mixer: Mixer, private bank: Bank) {}

  play(name: EventName, o: EventOptions = {}): void {
    const full: Full = {
      power: Math.max(0, Math.min(1, o.power ?? 0.6)),
      ride: o.ride ?? 'board', surface: o.surface ?? 'packed', rail: o.rail ?? 'metal', step: o.step ?? 0, mine: !o.at,
    };
    let heard = false;
    const play: Play = (sound, p = {}, bus = 'effects') => {
      if (this.bank.play(this.mixer, sound, bus, { ...p, at: o.at })) heard = true;
    };
    const duck: DuckFor = (...d) => { if (heard) this.mixer.duck(...d); };
    (EVENTS[name] as Entry).run(play, full, duck);
  }

  /** Cover swearing. Starts now, or after a delay, and lasts exactly as long as asked. */
  bleep(seconds: number, o: { at?: Point; delay?: number } = {}): Voice | null {
    return this.bank.play(this.mixer, 'bleep', 'voice', { at: o.at, delay: o.delay, seconds });
  }
}
