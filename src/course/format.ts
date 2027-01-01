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
  span?: boolean; // hangs straight from end to end, over whatever is below
  natural?: Natural; // an ice ridge or a fallen tree, not something built
}

/** A sheer drop. Everything past the edge is lower from there on. */
export interface Cliff {
  edge: { x: number; z: number }[]; // the lip, from the lowest x to the highest, and it can slant
  drop: number;
  around: number; // meters of slope that make the same drop on either side of the cliff
  side?: number; // meters over which the drop turns into the slope beside it, 6 if left out
  ragged?: number; // meters the lip wanders
}

/** A crevasse: a path with a width at each point, so it can run any way and close at its ends. */
export interface Gap {
  path: { x: number; z: number; width: number }[];
  depth: number;
  ragged?: number;
}

/** A second surface above the snow: a snow bridge, the top of an arch, the roof of a tunnel. */
export interface Deck {
  x: number;
  z: number;
  halfWidth: number;
  length: number;
  rise: number; // above the snow as it would be without any crevasse
  sign?: string; // words over the way in
  rope?: number; // where the ropes that lead to it start
}

/** A trough down the hill that winds with its path. A negative depth makes it a ridge. */
export interface Gully {
  path: { x: number; z: number }[];
  halfWidth: number;
  depth: number;
}

/** Snow piled up by the wind: a long gentle rise to a curled edge, then a short drop behind it. */
export interface Drift {
  edge: { x: number; z: number }[]; // the crest, from the lowest x to the highest
  height: number;
  run: number; // meters of rise before the crest
  fall: number; // meters in which it drops away again
}

/** A great outcrop beside the run, made of scanned boulders. */
export interface Landmark {
  x: number;
  z: number;
  size: number; // meters tall
}

/** A rock wall standing along one side of the run. */
export interface WallSpec {
  from: number;
  to: number;
  side: -1 | 1;
  out: number; // meters past the groomed snow
  height: number;
}

/** A patch of ice, a box lined up with the course. */
export interface IcePatch {
  x: number;
  z: number;
  halfWidth: number;
  length: number;
}

/** A natural edge to grind: the lip of a cliff or the rim of a crevasse. */
export type EdgeSpec =
  | { on: 'cliff'; index: number; fromX: number; toX: number; natural: Natural }
  | { on: 'gap'; index: number; side: -1 | 1; from: number; to: number; natural: Natural }; // from and to are shares of its path

export type Natural = 'rock' | 'ice' | 'tree';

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
  tilt?: Key[]; // meters of side slope per meter on top of that, lower toward +x when positive
  gullies?: Gully[];
  drifts?: Drift[];
  landmarks?: Landmark[];
  kickers: Kicker[];
  stands: Stand[];
  rocks: RockSpec[];
  rails: RailSpec[];
  cliffs?: Cliff[];
  gaps?: Gap[];
  decks?: Deck[];
  ice?: IcePatch[];
  walls?: WallSpec[];
  /** 'mountain' draws it with scanned rock, long shadows and tall trees. Left out, it is drawn the first way. */
  look?: 'mountain';
  /** Trees this many times taller than usual, and standing in groves instead of spread evenly. */
  tallTrees?: number;
  /** Where a line of pennants hangs across the run. */
  pennants?: number[];
  edges?: EdgeSpec[];
  fog: FogZone[];
  sections: Section[];
  fences: FenceSpec[];
  lifts: LiftSpec[];
  startSlots: number;
  slotSpacing: number;
}
