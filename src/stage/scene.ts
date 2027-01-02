// What a staged scene is: plain data, like a course. Who stands where, what happens at which
// second, and where the camera is. play.ts runs it, show.ts draws it. Times are seconds from the
// start of the scene. Places are course places: z is meters from the gate, x is meters to the side
// of the center line, and up is meters over the snow.

import type { OutfitId } from '../art/cast';
import type { Expression, MoveName, PoseName } from '../art/character';
import type { Dir } from '../sim/fight';
import type { ItemKind } from '../sim/items';
import type { Input } from '../sim/rider';
import type { Panel } from '../ui/panel';

export interface StageRider {
  who: OutfitId;
  z?: number; // 0 if left out, like x
  x?: number;
  up?: number; // over the snow, for a start in the air
  place?: 1 | 2 | 3; // on the podium, facing up the hill, instead of at z and x
  speed?: number; // meters per second down the course
  damage?: number; // 0 clean to 4 missing teeth
  meter?: number; // 0 to 1. A full one is lit
  turn?: number; // degrees the whole rider is turned to the side, for someone standing still
  /** ride goes where the keys say, pilot steers itself, stand does not move at all. */
  drive?: 'ride' | 'pilot' | 'stand';
}

/** One punch. It lands at this second, if the two are still holding on to each other. */
export interface Blow {
  lands: number;
  by: OutfitId;
  dir: Dir;
  blocked?: boolean;
}

export interface StageFight {
  a: OutfitId; // feels the mountain, b hangs on
  b: OutfitId;
  hits?: [number, number]; // landed so far by a and by b. The third one ends it
  blows: Blow[];
}

/** An item used on this second. Whoever uses it holds it from the start of the scene. */
export interface StageItem {
  at: number;
  by: OutfitId;
  kind: ItemKind;
  target?: OutfitId;
}

/** Something one rider does at a set second. Any mix of these in one cue. */
export interface Cue {
  at: number;
  who: OutfitId;
  keys?: Partial<Input>;
  for?: number; // seconds the keys stay down, 0.1 if left out
  pose?: PoseName | null; // stays until the next pose, null goes back to riding
  move?: MoveName; // plays once
  /** The move and the head start on a camera cut, so nothing blends into them. */
  cut?: boolean;
  face?: Expression | null; // stays until the next face, null lets the action decide
  /** Degrees the head turns on top of the pose, above zero is to their left and up. Stays until the next one. */
  head?: [yaw: number, pitch: number];
  eyes?: [x: number, y: number]; // -1 to 1 each way
  /** A recorded line by its file name. The mouth follows the recording. */
  line?: string;
  /** With no recording yet: how long the mouth should move. */
  mouth?: number;
}

export interface Spot {
  z: number;
  x: number;
  up: number;
}

/** A place that moves with a rider: meters ahead of them, to the side and over their feet. */
export interface Beside {
  with: OutfitId;
  ahead: number;
  x: number;
  up: number;
}

export interface Shot {
  at: number; // the cut to this camera
  name: string;
  from: Spot | Beside;
  /** One rider, the middle between two, a fixed place, or a place beside a rider. */
  look: OutfitId | [OutfitId, OutfitId] | Spot | Beside;
  lookUp?: number; // meters over their feet, 1.1 if left out
  lens: number; // degrees from the bottom of the picture to the top
  roll?: number; // degrees
}

/** The name of the game slapped over the picture. */
export interface LogoCard {
  at: number;
  until?: number; // the end of the scene if left out
  line?: boolean; // with the words under it
}

export interface StageScene {
  id: string;
  name: string;
  course: string;
  length: number; // seconds
  riders: StageRider[]; // two to eight of them, or one alone
  fights?: StageFight[];
  items?: StageItem[];
  cues?: Cue[];
  shots: Shot[];
  panels?: Panel[]; // comic pages with a name and a balloon. Move the balloon when its camera moves
  logo?: LogoCard[];
  close?: boolean; // the detailed models, on unless set to false
}
