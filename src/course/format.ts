// What a course is. A course is plain data: no code, no drawing. The terrain functions and the
// scenery are both built from it, so a second course is one more file like first-chair.ts.
//
// Two coordinates are used everywhere. z runs downhill, in meters from the start gate.
// x is an offset to the side of the center line, so a feature stays on the course if the line moves.

/** A point the center line passes through. x here is in world space. */
export interface LinePoint {
  z: number;
  x: number;
}

/** A value that holds at z and blends smoothly to the next key. */
export interface Key {
  z: number;
  v: number;
}

/** A snow ramp. */
export interface Kicker {
  x: number; // offset from the course center line
  z: number; // where the ramp starts
  halfWidth: number;
  length: number;
  height: number;
}

/** A group of trees inside the course to steer around. */
export interface Stand {
  x: number;
  z: number;
  count: number;
  spread: number; // how far from the middle the trees can be, in meters
}

/** One rock. */
export interface RockSpec {
  x: number;
  z: number;
  radius: number;
}

/** A rail, box or log, from one end to the other. Heights are above the snow. */
export interface RailSpec {
  kind: 'rail' | 'box' | 'log';
  x: number;
  z: number;
  length: number;
  height: number;
  endX?: number; // offset at the far end, same as x if left out
  endHeight?: number;
  rideOn?: boolean; // starts low, so no jump is needed to get on
}

export interface FogZone {
  from: number;
  to: number;
  blend: number; // meters over which the fog comes in and clears
  near: number;
  far: number; // how far a rider can see in the thick of it
}

/** A named stretch of the course. Each one starts with a checkpoint, apart from the first. */
export interface Section {
  name: string;
  z: number;
}

export interface FenceSpec {
  from: number;
  to: number;
  side: -1 | 1;
}

export interface LiftSpec {
  from: number;
  to: number;
  x: number; // offset from the center line at the first tower; the line itself is straight
  endX: number;
}

export interface Course {
  id: string;
  name: string;
  seed: number;
  length: number; // start gate to the end of the slope
  runout: number; // meters over which the slope eases to flat
  line: LinePoint[];
  grade: Key[]; // meters of drop per meter traveled
  halfWidth: Key[]; // groomed snow on each side of the center line
  forest: Key[]; // how thick the trees stand on the banks, 1 is normal
  rollers: Key[]; // height of the rolling bumps, in meters
  bankGain: number; // how strongly the snow tilts into a bend
  kickers: Kicker[];
  stands: Stand[];
  rocks: RockSpec[];
  rails: RailSpec[];
  fog: FogZone[];
  sections: Section[];
  fences: FenceSpec[];
  lifts: LiftSpec[];
  startSlots: number;
  slotSpacing: number;
}
