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
  made?: 'timber' | 'ice' | 'steel'; // what holds it up, timber if left out
}

/** A group of trees inside the course to steer around. */
export interface Stand {
  x: number;
  z: number;
  count: number;
  spread: number; // how far from the middle the trees can be, in meters
}

/** LOST AND FOUND crates: a row of five across the run, or a single one hanging in the air over a jump. */
export interface CrateSpec {
  x: number;
  z: number;
  up?: number; // meters over the snow, and then there is only the one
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
  on?: 'block'; // lies on top of whatever is built there, a roof ridge for one
  cable?: number; // a lift cable: straight from end to end, hanging this many meters low in the middle
}

/** A sheer drop. Everything past the edge is lower from there on. */
export interface Cliff {
  grows?: boolean; // starts from nothing and gets its full drop over the length of around
  edge: { x: number; z: number }[]; // the lip, from the lowest x to the highest, and it can slant
  drop: number;
  around: number; // meters of slope that make the same drop on either side of the cliff
  side?: number; // meters over which the drop turns into the slope beside it, 6 if left out
  ragged?: number; // meters the lip wanders
  cornice?: boolean; // wind packed snow curls out over the lip
}

/** A crevasse: a path with a width at each point, so it can run any way and close at its ends. */
export interface Gap {
  path: { x: number; z: number; width: number }[];
  depth: number;
  ragged?: number;
  rock?: boolean; // a gorge with rock walls and a frozen river, not a crack in the ice
}

/** A second surface above the snow: a snow bridge, the top of an arch, the roof of a tunnel. */
export interface Deck {
  x: number;
  z: number;
  halfWidth: number;
  length: number;
  rise: number; // above the snow as it would be without any crevasse
  sign?: string; // words over the way in
  rope?: number; // meters up the slope that the ropes leading to it start
  built?: boolean; // a bridge of steel and planks, not of snow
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

/** A rock ridge standing in the run, with a way past on either side. */
export interface Spine {
  path: { x: number; z: number }[];
  halfWidth: number;
  height: number;
  apart?: number; // meters past its end over which the two ways still cannot be crossed
}

/** Something built that can be landed on and ridden, with solid sides. */
export interface Block {
  kind: 'container' | 'shed' | 'logs';
  x: number;
  z: number;
  halfWidth: number;
  length: number;
  height: number;
  ridge?: number; // meters the roof rises to a ridge down its middle
}

/** A stretch with a roof of ice over it. The walls are ordinary walls. */
export interface Cave {
  from: number;
  to: number;
  rise: number; // from the snow to the roof, in the middle
}

/** People who came to watch, standing in a box lined up with the course. */
export interface Crowd {
  x: number;
  z: number;
  halfWidth: number;
  length: number;
  count: number;
  tiers?: number; // rows of benches rising away from the run
}

/** Big scenery nobody rides on. */
export interface Scenery {
  kind: 'snowcat' | 'icefall' | 'station' | 'sawmill' | 'crane' | 'screen';
  x: number;
  z: number;
  yaw?: number;
}

/** A great outcrop beside the run, made of scanned boulders. */
export interface Landmark {
  x: number;
  z: number;
  size: number; // meters tall
}

/** A rock wall standing along one side of the run. */
export interface WallSpec {
  sheer?: boolean; // the uphill end is a rock face and not a snow slope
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

/** The light of a section, as three multipliers for red, green and blue. All ones is plain midday. */
export interface Mood {
  z: number; // from here on, blending in from the one before
  warm: [number, number, number]; // on lit snow
  cool: [number, number, number]; // in the shade
  sky: [number, number, number];
  glow?: [number, number, number, number]; // a color near the horizon, and how much of it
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
  tilt?: Key[]; // meters of side slope per meter on top of that, lower toward +x when positive
  gullies?: Gully[];
  drifts?: Drift[];
  markers?: { x: number; z: number }[]; // tall striped masts, to be seen from far up the slope
  landmarks?: Landmark[];
  bank?: Key[]; // how the edges lie: 1 they rise, which is normal, below 0 they fall away
  spines?: Spine[];
  blocks?: Block[];
  caves?: Cave[];
  crowds?: Crowd[];
  scenery?: Scenery[];
  moods?: Mood[];
  kickers: Kicker[];
  stands: Stand[];
  /** Patches kept free of trees, so the chase camera sees the big moments. */
  views?: IcePatch[];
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
  crates?: CrateSpec[];
  /** Where the three steps stand, past where the riders stop. They face up the slope. */
  podium?: { x: number; z: number };
  edges?: EdgeSpec[];
  fog: FogZone[];
  sections: Section[];
  fences: FenceSpec[];
  lifts: LiftSpec[];
  startSlots: number;
  slotSpacing: number;
}
