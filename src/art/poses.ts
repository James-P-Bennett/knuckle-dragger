// Every pose and move in the game. A pose lists only what it changes from the riding stance.
// "all" applies to everyone, "board" and "skis" add what differs between the two.

import type { Ride, OutfitId } from './cast';
import type { Expression } from './face';
import type { PoseSpec } from './rig';

export interface PoseDef {
  all?: PoseSpec;
  board?: PoseSpec;
  skis?: PoseSpec;
  face?: Expression;
  rate?: number; // how fast the body gets there, higher is snappier
}

type ArmShape = Partial<Record<'x' | 'y' | 'z' | 'px' | 'py' | 'pz' | 'twist' | 'flex' | 'fan' | 'index' | 'rest' | 'thumb' | 'gear' | 'gx' | 'gy' | 'gz' | 'shrug', number>>;
function arm(s: 'L' | 'R', a: ArmShape): PoseSpec {
  const o: Record<string, number> = {};
  for (const k in a) o[k + s] = a[k as keyof ArmShape]!;
  return o as PoseSpec;
}
const both = (a: ArmShape): PoseSpec => ({ ...arm('L', a), ...arm('R', a) });
const grip = (n: number): ArmShape => ({ index: n, rest: n, thumb: n });
const FIST = grip(1);
const OPEN = grip(0.08);
// On the back with the board turned across, soles facing the hill.
const LYING: PoseSpec = { gearYaw: 74, hipYaw: -14, spineYaw: 4, chestYaw: 4, headYaw: 6, kneeOut: 0.3 };
const GRABBING: ArmShape = { gear: 1, index: 0.8, rest: 0.8, thumb: 0.5 };

const STANCE: PoseDef = {
  all: {
    hipY: -0.13, hipZ: -0.05, hipPitch: 20, spinePitch: 8, chestPitch: 8, headPitch: -26, kneeOut: 0.1,
    ...both({ x: 0.5, y: -0.55, z: 0.28, px: 0.7, py: -0.2, pz: -0.8, flex: 8, index: 0.35, rest: 0.45, thumb: 0.35 }),
    polePitch: 62, poleOut: 10,
    stickX: -0.1, stickY: -0.16, stickZ: 0.3, stickPitch: 20, stickYaw: 0, stickRoll: -52, twoHands: 1,
  },
  board: {
    hipYaw: -72, spineYaw: 18, chestYaw: 14, headYaw: 42, hipZ: -0.06,
    ...arm('L', { x: 0.72, y: -0.3, z: 0.3 }),
    ...arm('R', { x: 0.66, y: -0.42, z: 0.05 }),
  },
  skis: { ...both({ x: 0.3, y: -0.5, z: 0.52, ...FIST, px: 0.9, pz: -0.5 }), hipZ: -0.06 },
};

export const POSES = {
  ride: {},
  // Left and right are the turn direction. A boarder turns right on the toes and left on the heels.
  carveLeft: {
    all: { hipY: -0.24 },
    board: { hipZ: -0.17, hipPitch: 34, spinePitch: 12, headPitch: -34, hipYaw: -62, chestYaw: 24, ...arm('L', { x: 0.75, y: -0.1, z: 0.5 }), ...arm('R', { x: 0.85, y: 0.05, z: 0.2 }) },
    skis: { hipX: 0.13, hipRoll: -6, spineRoll: 16, chestRoll: 8, headRoll: 6, headYaw: 16, skiScissor: 3, ...arm('L', { x: 0.45, y: -0.5, z: 0.55 }), ...arm('R', { x: 0.62, y: -0.2, z: 0.55 }) },
    face: 'focus',
  },
  carveRight: {
    all: { hipY: -0.24 },
    board: { hipZ: 0.08, hipPitch: 6, spinePitch: 6, chestPitch: 6, headPitch: -12, hipYaw: -84, chestYaw: 20, kneeOut: 0.2, ...arm('L', { x: 0.85, y: 0.0, z: 0.12 }), ...arm('R', { x: 0.75, y: -0.5, z: 0.2 }) },
    skis: { hipX: -0.13, hipRoll: 6, spineRoll: -16, chestRoll: -8, headRoll: -6, headYaw: -16, skiScissor: -3, ...arm('R', { x: 0.45, y: -0.5, z: 0.55 }), ...arm('L', { x: 0.62, y: -0.2, z: 0.55 }) },
    face: 'focus',
  },
  tuck: {
    all: { hipY: -0.34, hipZ: -0.15, hipPitch: 46, spinePitch: 20, chestPitch: 14, headPitch: -66, ...both({ ...FIST }), polePitch: 92, poleOut: 2, stickPitch: 60, stickRoll: -80, stickY: -0.18, stickZ: 0.32 },
    board: { ...arm('L', { x: 0.2, y: -0.35, z: 0.78, px: 0.9, py: -0.5, pz: 0 }), ...arm('R', { x: 0.05, y: -0.72, z: -0.45, px: 0.9, py: 0.2, pz: -0.3 }), hipYaw: -66, headYaw: 34, chestYaw: 14, spineYaw: 16, headRoll: 10 },
    skis: both({ x: -0.18, y: -0.3, z: 0.62, px: 1, py: -0.6, pz: 0 }),
    face: 'focus',
  },
  crouch: {
    all: { hipY: -0.4, hipZ: -0.13, hipPitch: 42, spinePitch: 18, chestPitch: 8, headPitch: -50, ...both({ x: 0.45, y: -0.6, z: -0.35, px: 0.8, py: 0.3, pz: -0.6 }), polePitch: 80, stickPitch: 45, stickY: -0.2 },
    skis: both({ x: 0.3, y: -0.55, z: -0.45 }),
    face: 'focus',
    rate: 11,
  },
  brake: {
    all: { hipY: -0.28, hipZ: -0.16, hipPitch: 30, headPitch: -32, ...both({ x: 0.85, y: 0.05, z: 0.3, ...OPEN }) },
    board: { gearYaw: -62, hipYaw: -112, spineYaw: 34, chestYaw: 30, headYaw: 46 },
    skis: { skiWedge: 24, skiSpread: 0.13, kneeOut: -0.35, ...both({ x: 0.7, y: -0.2, z: 0.5, ...FIST }) },
    face: 'hurt',
  },
  // Stretched tall for a moment off the lip.
  jump: {
    all: { hipY: -0.01, hipZ: 0, hipPitch: 2, spinePitch: -6, chestPitch: -8, headPitch: -4, ...both({ x: 0.5, y: 0.72, z: 0.3, ...OPEN, shrug: 14 }), stickY: 0.28, stickZ: 0.3, stickPitch: 0, stickRoll: -75 },
    skis: both({ ...FIST }),
    face: 'grin',
    rate: 22,
  },
  air: {
    all: { hipY: -0.06, gearY: 0.2, hipPitch: 20, spinePitch: 8, headPitch: -18, ...both({ x: 0.88, y: 0.2, z: 0.18, ...OPEN, shrug: 6 }), polePitch: 50, poleOut: 22, stickY: 0.02, stickZ: 0.36, stickRoll: -82 },
    board: { gearPitch: -6 },
    skis: { ...both({ x: 0.72, y: 0.12, z: 0.35, ...FIST }), skiSpread: 0.03, gearPitch: -8 },
    rate: 9,
  },
  spinLeft: {
    all: { hipY: -0.1, gearY: 0.2, spineYaw: 34, chestYaw: 30, headYaw: 40, hipPitch: 14, headPitch: -10, ...both({ ...FIST }), polePitch: 30, ...arm('L', { x: 0.5, y: 0.05, z: -0.3, px: 0.6, py: -0.8, pz: 0 }), ...arm('R', { x: -0.35, y: -0.05, z: 0.55, px: 1, py: -0.3, pz: 0.2 }) },
    face: 'focus',
  },
  spinRight: {
    all: { hipY: -0.1, gearY: 0.2, hipPitch: 14, headPitch: -10, ...both({ ...FIST }), polePitch: 30, ...arm('R', { x: 0.5, y: 0.05, z: -0.3, px: 0.6, py: -0.8, pz: 0 }), ...arm('L', { x: -0.35, y: -0.05, z: 0.55, px: 1, py: -0.3, pz: 0.2 }) },
    board: { spineYaw: -22, chestYaw: -20, headYaw: 6 },
    skis: { spineYaw: -34, chestYaw: -30, headYaw: -40 },
    face: 'focus',
  },
  flip: {
    all: { hipY: -0.22, gearY: 0.3, hipPitch: 46, spinePitch: 26, chestPitch: 16, headPitch: 6, ...both({ x: 0.2, y: -0.6, z: 0.5, ...FIST }), polePitch: 85 },
    face: 'scream',
  },
  // ---- The grabs, by their trick names in src/sim/tricks.ts ----
  // Snack Reach: back hand to the front edge between the feet. On skis, right hand to its own ski.
  snack: {
    all: { hipY: -0.13, gearY: 0.42, hipPitch: 44, spinePitch: 24, chestPitch: 10, headPitch: -36, twoHands: 0, ...arm('R', { ...GRABBING, pz: 0.1, px: 0.9, shrug: -12 }), ...arm('L', { x: 0.75, y: 0.62, z: -0.1, ...OPEN, shrug: 12 }) },
    board: { gxR: -0.15, gyR: 0, gzR: -0.06, gearRoll: 14, hipYaw: -84, spineYaw: 4, chestYaw: 6, spineRoll: 10, chestRoll: 8 },
    skis: { gxR: -0.2, gyR: 0, gzR: 0.1, spineRoll: 22, chestRoll: 14, hipRoll: 8, skiCross: 12, gearRoll: 10, headRoll: -12 },
    face: 'grin',
    rate: 16,
  },
  // Wallet Check: front hand reaches behind to the heel edge, like patting a back pocket.
  wallet: {
    all: { hipY: -0.16, gearY: 0.42, headPitch: -20, twoHands: 0, ...arm('L', { ...GRABBING, pz: -0.9, px: 0.6, shrug: -14 }), ...arm('R', { x: 0.8, y: 0.66, z: 0.1, ...OPEN, shrug: 12 }) },
    board: { gxL: 0.15, gyL: 0, gzL: 0.08, gearRoll: -24, hipPitch: 16, spinePitch: 6, chestPitch: 0, hipYaw: -96, spineYaw: 4, chestYaw: 26, spineRoll: -18, chestRoll: -16, hipRoll: -10, hipZ: 0.04 },
    skis: { gxL: 0.19, gyL: 0, gzL: -0.14, hipPitch: 24, spinePitch: 8, spineRoll: -24, chestRoll: -18, hipRoll: -8, chestYaw: 20, skiScissor: 6, gearRoll: -10, gearPitch: 14, headYaw: 24 },
    face: 'smug',
    rate: 16,
  },
  // Itch Scratcher: back hand all the way to the tail, chin up.
  itch: {
    all: { hipY: -0.16, gearY: 0.38, twoHands: 0, ...arm('R', { ...GRABBING, pz: -0.4, px: 0.9, shrug: -10 }), ...arm('L', { x: 0.85, y: 0.55, z: 0.3, ...OPEN, shrug: 12 }) },
    board: { gxR: 0.02, gyR: 0.02, gzR: -0.66, gearPitch: 32, gearZ: 0.05, hipPitch: 30, spinePitch: 14, chestPitch: 8, hipYaw: -104, spineYaw: -6, chestYaw: -6, spineRoll: 24, chestRoll: 16, headYaw: 60, headPitch: -16 },
    skis: { gxR: -0.14, gyR: 0.02, gzR: -0.5, gearPitch: 42, gearZ: 0.1, hipPitch: 20, spinePitch: 4, spineRoll: 20, chestRoll: 16, chestYaw: -30, spineYaw: -24, headYaw: 30, headPitch: -12 },
    face: 'smug',
    rate: 16,
  },
  // Untied Shoe: folded flat, both hands down at the front boot.
  shoe: {
    all: { hipY: -0.13, gearY: 0.4, hipPitch: 62, spinePitch: 32, chestPitch: 20, headPitch: -30, twoHands: 0, ...both({ ...GRABBING, px: 0.9, py: 0, pz: 0.1, shrug: -10 }) },
    board: { gxL: -0.06, gyL: 0.08, gzL: 0.36, gxR: -0.1, gyR: 0.08, gzR: 0.18, hipYaw: -74, spineYaw: 8, chestYaw: 8, spineRoll: -12, gearPitch: -14 },
    skis: { gxL: 0.18, gyL: 0.08, gzL: 0.16, gxR: 0.06, gyR: 0.1, gzR: 0.16, skiScissor: -12, spineRoll: -8, skiSpread: 0.02 },
    face: 'focus',
    rate: 15,
  },
  // Thrown Out Back: arched hard backward, gear kicked up behind, one hand on the heel edge.
  back: {
    all: { twoHands: 0, headPitch: -34, ...arm('R', { x: 0.7, y: 0.75, z: -0.15, ...OPEN, shrug: 14 }), ...arm('L', { ...GRABBING, px: 0.7, py: 0.4, pz: -0.4, shrug: -14 }) },
    board: { hipY: -0.05, hipZ: 0.12, gearX: 0.3, gearY: 0.46, gearRoll: -66, gxL: 0.14, gyL: 0, gzL: 0.1, hipPitch: -16, spinePitch: -20, chestPitch: -18, hipYaw: -90, spineYaw: 0, chestYaw: 16, spineRoll: -8, headYaw: 20 },
    skis: { hipY: -0.05, hipZ: 0.1, gearZ: -0.36, gearY: 0.42, gearPitch: 62, gxL: 0.17, gyL: 0.02, gzL: -0.1, hipPitch: -14, spinePitch: -20, chestPitch: -18, chestRoll: -12 },
    face: 'hurt',
    rate: 15,
  },
  // Human Pretzel: arms crossed to the wrong sides and the whole body wrung like a towel.
  pretzel: {
    all: { hipY: -0.13, gearY: 0.42, hipPitch: 50, spinePitch: 28, chestPitch: 14, headPitch: -40, twoHands: 0, ...both({ ...GRABBING, px: 0.3, py: 0, pz: 0.9, shrug: -8 }) },
    board: { gxL: -0.14, gyL: 0.0, gzL: -0.16, gxR: -0.14, gyR: 0.0, gzR: 0.14, gearYaw: 26, hipYaw: -70, spineYaw: -14, chestYaw: -18, headYaw: 60, headRoll: 20 },
    skis: { gxL: -0.17, gyL: 0, gzL: 0.16, gxR: 0.17, gyR: 0, gzR: 0.2, skiCross: 24, gearYaw: 14, spineYaw: -12, chestYaw: -14, headRoll: 22, headYaw: 20 },
    face: 'dizzy',
    rate: 15,
  },
  // ---- Super moves. The game turns the whole body, the pose only sets its shape. ----
  helicopter: {
    all: { hipY: -0.02, gearY: 0.1, hipPitch: 6, spinePitch: -14, chestPitch: -14, headPitch: -10, ...both({ x: 1, y: 0.1, z: 0, ...OPEN, shrug: 4 }), polePitch: 0, poleOut: 86, twoHands: 0, stickX: -0.25, stickRoll: 86, stickY: 0.18, stickZ: 0.05 },
    face: 'scream',
    rate: 14,
  },
  // Insurance Claim: a ball of regret.
  cannonball: {
    all: { hipY: -0.3, gearY: 0.34, hipPitch: 50, spinePitch: 34, chestPitch: 22, headPitch: 20, twoHands: 0, ...both({ x: -0.1, y: -0.55, z: 0.62, px: 1, py: 0, pz: 0, ...FIST, shrug: -6 }), polePitch: 95, poleOut: 8 },
    face: 'shocked',
    rate: 16,
  },
  // Power Nap: flat out, hands behind the head, ankles up.
  nap: {
    all: { hipY: -0.03, gearY: 0.08, hipPitch: -6, spinePitch: -4, chestPitch: -4, headPitch: 14, twoHands: 0, ...both({ x: 0.12, y: 0.42, z: -0.2, px: 1, py: 0.2, pz: -0.1, ...OPEN, shrug: 10 }), polePitch: -10, poleOut: 70 },
    face: 'sleep',
    rate: 14,
  },
  // Balanced low over a rail.
  grind: {
    all: { hipY: -0.22, hipPitch: 24, hipZ: -0.07, headPitch: -28, ...both({ x: 0.95, y: 0.14, z: 0.12, ...OPEN, shrug: 5 }), poleOut: 40, polePitch: 20 },
    skis: { ...both({ ...FIST }) },
    face: 'focus',
    rate: 16,
  },
  // Across the rail. The sim has already turned the board, travel is to the rider's right.
  slide: {
    all: { hipY: -0.28, hipPitch: 28, hipZ: -0.1, headPitch: -28, ...both({ x: 0.95, y: 0.12, z: 0.2, ...OPEN, shrug: 5 }), poleOut: 40, polePitch: 20 },
    board: { hipYaw: -90, spineYaw: 0, chestYaw: 0, headYaw: 0 },
    skis: { hipYaw: -24, spineYaw: -22, chestYaw: -20, headYaw: -26, hipPitch: 18, kneeOut: -0.1, ...both({ ...FIST }) },
    face: 'shocked',
    rate: 16,
  },
  nosePress: {
    all: { hipY: -0.24, headPitch: -26, gearPitch: 13, gearY: 0.15, ...both({ x: 0.9, y: 0.3, z: 0.05, ...OPEN, shrug: 8 }), poleOut: 40, polePitch: 20 },
    board: { hipX: 0.2, spineRoll: -6, hipPitch: 20, hipRoll: -8 },
    skis: { hipZ: 0.16, hipPitch: 34, ...both({ ...FIST }) },
    face: 'grin',
    rate: 16,
  },
  tailPress: {
    all: { hipY: -0.24, headPitch: -20, gearPitch: -13, gearY: 0.15, ...both({ x: 0.9, y: 0.3, z: 0.05, ...OPEN, shrug: 8 }), poleOut: 40, polePitch: 20 },
    board: { hipX: -0.2, spineRoll: 8, hipPitch: 20, hipRoll: 8 },
    skis: { hipZ: -0.26, hipPitch: 34, ...both({ x: 0.5, y: 0.1, z: 0.7, ...FIST }) },
    face: 'grin',
    rate: 16,
  },
  block: {
    all: { hipY: -0.22, hipPitch: 20, spinePitch: 14, chestPitch: 12, headPitch: -18, ...arm('L', { x: -0.3, y: 0.24, z: 0.5, px: 0.7, py: -0.9, pz: 0.3, ...FIST, shrug: 14 }), ...arm('R', { x: -0.3, y: 0.18, z: 0.58, px: 0.7, py: -0.9, pz: 0.3, ...FIST, shrug: 14 }), polePitch: 20, poleOut: 50, stickY: 0.1, stickZ: 0.38, stickPitch: 0, stickRoll: -86 },
    face: 'hurt',
    rate: 24,
  },
  // Locked together with another rider, pushing for position.
  grapple: {
    all: { hipY: -0.24, hipPitch: 30, spinePitch: 12, chestPitch: 6, headPitch: -28, twoHands: 0, ...both({ x: 0.06, y: 0.0, z: 0.82, px: 0.9, py: -0.5, pz: 0, index: 0.7, rest: 0.75, thumb: 0.6, shrug: 8 }), polePitch: 75, poleOut: 30 },
    face: 'angry',
    rate: 18,
  },
  // Still locked together, but off the ground: same hands, legs kicking for snow that is not there.
  grappleAir: {
    all: { hipY: -0.1, hipZ: -0.1, gearY: 0.16, gearZ: -0.2, hipPitch: 34, spinePitch: 10, chestPitch: 4, headPitch: -30, twoHands: 0, ...both({ x: 0.06, y: 0.04, z: 0.82, px: 0.9, py: -0.5, pz: 0, index: 0.7, rest: 0.75, thumb: 0.6, shrug: 12 }), polePitch: 60, poleOut: 48 },
    board: { gearPitch: 14, gearRoll: -20, gearYaw: 16, kneeOut: 0.3 },
    skis: { skiScissor: 26, skiWedge: -10, skiSpread: 0.05, gearPitch: 16, kneeOut: 0.15 },
    face: 'scream',
    rate: 12,
  },
  // Yanked along by a rope: arms straight out in front, sitting back against it.
  towed: {
    all: { hipY: -0.3, hipZ: -0.3, hipPitch: 22, spinePitch: 14, chestPitch: 6, headPitch: -26, gearPitch: -7, twoHands: 0, ...both({ x: -0.12, y: 0.08, z: 0.96, px: 0.8, py: -0.6, pz: 0, ...FIST, shrug: 12 }), polePitch: 96, poleOut: 6 },
    face: 'scream',
    rate: 20,
  },
  // Flat on the back after a crash or a knockout.
  down: {
    all: { hipY: -0.06, hipPitch: -4, hipZ: 0, spinePitch: -4, chestPitch: -8, headPitch: -10, tumblePitch: -84, rise: -0.53, ...both({ x: 0.9, y: 0.25, z: -0.16, px: 0.2, py: -1, pz: -0.2, ...OPEN, index: 0.25, rest: 0.3 }), polePitch: 10, poleOut: 80, twoHands: 0 },
    board: { ...LYING },
    skis: { skiWedge: -16, skiScissor: 8, skiSpread: 0.05 },
    face: 'dizzy',
    rate: 12,
  },
  // In the gate: upright and loose. Each rider has an idle move on top of this.
  gate: {
    all: { hipY: -0.045, hipZ: -0.01, hipPitch: 5, spinePitch: 1, chestPitch: 0, headPitch: -5, ...both({ x: 0.2, y: -0.86, z: 0.14, flex: 6, index: 0.3, rest: 0.4, thumb: 0.3 }), polePitch: 8, poleOut: 6, stickPitch: 8, stickRoll: -30, stickZ: 0.28, stickX: -0.14, stickY: -0.22 },
    board: { hipYaw: -56, spineYaw: 20, chestYaw: 16, headYaw: 20 },
    skis: both({ x: 0.3, y: -0.62, z: 0.4, ...FIST }),
    rate: 8,
  },
  win: {
    all: { hipY: -0.02, hipZ: 0, hipPitch: -2, spinePitch: -8, chestPitch: -10, headPitch: -12, twoHands: 0, ...both({ x: 0.42, y: 0.86, z: 0.12, ...FIST, px: 1, py: 0, pz: 0.2, shrug: 16 }), polePitch: 0, poleOut: 150, stickX: -0.24, stickY: 0.62, stickZ: 0.06, stickRoll: -165, stickPitch: 0 },
    board: { hipYaw: -40, spineYaw: 20, chestYaw: 12, headYaw: 8 },
    face: 'grin',
    rate: 12,
  },
  lose: {
    all: { hipY: -0.1, hipPitch: 10, spinePitch: 24, chestPitch: 20, headPitch: 26, ...both({ x: 0.06, y: -0.95, z: 0.12, index: 0.2, rest: 0.25, thumb: 0.2, shrug: -16 }), polePitch: 4, poleOut: 2, stickRoll: -14, stickY: -0.3, stickPitch: -4 },
    board: { hipYaw: -46, spineYaw: 18, chestYaw: 14, headYaw: 14 },
    face: 'hurt',
    rate: 7,
  },
} satisfies Record<string, PoseDef>;
export type PoseName = keyof typeof POSES;

export function poseLayers(def: PoseDef, ride: Ride): PoseSpec[] {
  return [STANCE.all!, STANCE[ride]!, def.all ?? {}, def[ride] ?? {}];
}

// ---------- moves that play over time ----------

export type Ease = 'in' | 'out' | 'both' | 'snap' | 'line';
// At this time, hold these numbers on top of whatever the rider is doing. An empty key returns to it.
export type Key = readonly [time: number, pose: PoseSpec, ease?: Ease];
export interface Clip {
  keys: readonly Key[];
  board?: readonly (PoseSpec | null)[]; // extra numbers for a boarder, key by key
  skis?: readonly (PoseSpec | null)[];
  face?: readonly (readonly [number, Expression])[];
  loop?: boolean;
  hold?: boolean; // stay on the last key until something else plays
  hit?: number; // when the blow lands, for sound and damage
}

const PUNCH_R: ArmShape = { ...FIST, px: 0.9, py: -0.3, pz: -0.3 };
const GUARD_L = arm('L', { x: -0.05, y: 0.02, z: 0.48, ...FIST, px: 0.8, py: -0.7, pz: 0 });
const GUARD_R = arm('R', { x: -0.05, y: 0.02, z: 0.48, ...FIST, px: 0.8, py: -0.7, pz: 0 });

const PALMS: PoseSpec = both({ x: -0.2, y: -0.12, z: 0.44, px: 1, py: -0.3, pz: 0, index: 0, rest: 0, thumb: 0.5, flex: -20, twist: -30 });
const ON_HIP = arm('L', { x: 0.34, y: -0.55, z: 0.0, px: 1, py: 0, pz: -0.4 });
const STICK_UP: PoseSpec = { hipY: -0.06, hipPitch: 8, spinePitch: 2, headPitch: -6, stickRoll: -58, stickPitch: 4, stickX: -0.08, stickY: 0.2, stickZ: 0.38 };
const STICK_DOWN: PoseSpec = { hipY: -0.16, hipPitch: 20, spinePitch: 8, headPitch: -18, stickRoll: -34, stickPitch: 26, stickX: -0.1, stickY: -0.18, stickZ: 0.36 };
const PHONE: PoseSpec = { prop: 1, twoHands: 0, ...arm('R', { x: 0.08, y: 0.38, z: 0.12, px: 0.9, py: -0.8, pz: 0.3, index: 0.55, rest: 0.6, thumb: 0.4, twist: -30, shrug: 10 }) };
const SLUMP: PoseSpec = { hipPitch: 6, spinePitch: 16, chestPitch: 12, twoHands: 0 };
const SELFIE = arm('R', { x: 0.25, y: 0.25, z: 0.85, ...FIST });

const SHARED = {
  jump: {
    keys: [[0, {}], [0.09, { ...both({ x: 0.5, y: 0.8, z: 0.25, shrug: 16 }), hipY: 0, hipPitch: 0, spinePitch: -8, chestPitch: -8, gearY: 0 }, 'out'], [0.2, { ...both({ x: 0.7, y: 0.6, z: 0.2 }), hipY: -0.01, gearY: 0.05 }], [0.45, {}]],
  },
  land: {
    keys: [[0, {}], [0.08, { hipY: -0.44, hipZ: -0.13, hipPitch: 46, spinePitch: 20, headPitch: -44, gearY: 0, ...both({ x: 0.8, y: -0.35, z: 0.3 }) }, 'out'], [0.22, { hipY: -0.34, hipPitch: 36, hipZ: -0.1, ...both({ x: 0.85, y: -0.1, z: 0.3 }) }], [0.48, {}]],
    face: [[0, 'hurt'], [0.25, 'grin']],
  },
  landHard: {
    keys: [[0, {}], [0.07, { hipY: -0.5, hipZ: -0.16, hipPitch: 64, spinePitch: 30, headPitch: -20, gearY: 0, ...both({ x: 0.9, y: -0.2, z: 0.1, ...OPEN }) }, 'out'], [0.25, { hipY: -0.3, hipPitch: -6, spinePitch: -14, spineRoll: 16, ...both({ x: 0.9, y: 0.6, z: 0.2, ...OPEN }) }], [0.45, { hipY: -0.26, hipPitch: 34, spineRoll: -14, ...both({ x: 0.9, y: 0.1, z: 0.3, ...OPEN }) }], [0.75, {}]],
    face: [[0, 'shocked'], [0.5, 'hurt']],
  },
  // Head over heels, arms and legs everywhere, ending flat on the back.
  crash: {
    board: [null, null, null, null, null, null, LYING, LYING, LYING],
    keys: [
      [0, {}],
      [0.16, { tumblePitch: 80, rise: 0.25, hipPitch: 50, hipY: -0.05, headPitch: -40, ...both({ x: 0.55, y: 0.75, z: 0.4, ...OPEN }), twoHands: 0, poleOut: 60 }, 'line'],
      [0.34, { tumblePitch: 190, tumbleRoll: 22, rise: 0.3, hipPitch: 70, spinePitch: 30, hipY: -0.3, headPitch: 20, ...both({ x: 0.95, y: -0.2, z: 0.3, ...OPEN }), twoHands: 0, poleOut: 100, skiWedge: 30, skiScissor: 20 }, 'line'],
      [0.52, { tumblePitch: 300, tumbleRoll: -14, rise: 0.12, hipPitch: 10, spinePitch: -16, hipY: -0.02, headPitch: -30, ...both({ x: 0.5, y: 0.85, z: -0.1, ...OPEN }), twoHands: 0, poleOut: 30, skiWedge: -20, skiScissor: -24 }, 'line'],
      [0.72, { tumblePitch: 415, tumbleRoll: 18, rise: 0.16, hipPitch: 60, spinePitch: 34, hipY: -0.25, headPitch: 10, ...both({ x: 0.9, y: 0.1, z: 0.5, ...OPEN }), twoHands: 0, poleOut: 120, skiWedge: 24, skiScissor: 16 }, 'line'],
      [0.92, { tumblePitch: 530, tumbleRoll: -10, rise: 0.02, hipPitch: 30, hipY: -0.12, headPitch: -20, ...both({ x: 0.7, y: 0.7, z: 0.1, ...OPEN }), twoHands: 0, poleOut: 70, skiWedge: -10 }, 'line'],
      [1.14, { tumblePitch: 642, tumbleRoll: 0, rise: -0.38, hipPitch: 2, spinePitch: -6, hipY: -0.04, headPitch: -14, ...both({ x: 0.9, y: 0.3, z: 0.1, ...OPEN }), twoHands: 0, poleOut: 80 }, 'line'],
      [1.26, { tumblePitch: 630, rise: -0.44, hipPitch: 8, hipY: -0.1, headPitch: 20, ...both({ x: 0.9, y: 0.3, z: 0.25, ...OPEN }), twoHands: 0, poleOut: 80 }, 'out'],
      [1.42, { tumblePitch: 636, rise: -0.53, hipPitch: -4, spinePitch: -4, chestPitch: -8, hipY: -0.06, headPitch: -10, ...both({ x: 0.92, y: 0.25, z: -0.16, px: 0.2, py: -1, ...OPEN }), twoHands: 0, poleOut: 80, skiWedge: -16 }, 'in'],
    ],
    face: [[0, 'shocked'], [0.5, 'scream'], [1.2, 'dizzy']],
    hold: true,
  },
  // Plays from flat on the back to standing.
  getUp: {
    board: [LYING, LYING, null, null, null, null],
    keys: [
      [0, { tumblePitch: -84, rise: -0.53, hipPitch: -4, spinePitch: -4, chestPitch: -8, headPitch: -10, ...both({ x: 0.92, y: 0.25, z: -0.16, px: 0.2, py: -1, ...OPEN }), twoHands: 0, poleOut: 80 }],
      [0.22, { tumblePitch: -66, rise: -0.5, hipPitch: 50, spinePitch: 34, chestPitch: 20, headPitch: 0, hipY: -0.2, ...both({ x: 0.45, y: -0.6, z: -0.5, ...OPEN }), twoHands: 0, poleOut: 50 }],
      [0.48, { tumblePitch: -16, rise: -0.12, hipY: -0.46, hipZ: -0.22, hipPitch: 50, spinePitch: 26, headPitch: -36, ...both({ x: 0.55, y: -0.75, z: 0.1, ...OPEN }), twoHands: 0, poleOut: 30 }],
      [0.68, { tumblePitch: 0, rise: 0, hipY: -0.32, hipPitch: 40, headYaw: 30, headPitch: -20, ...both({ x: 0.7, y: -0.4, z: 0.4 }) }],
      [0.82, { headYaw: -24, headRoll: 8, hipY: -0.2 }],
      [1.0, {}],
    ],
    face: [[0, 'dizzy'], [0.5, 'hurt'], [0.8, 'angry']],
  },
  // Four ways to hit someone. Each winds up so the other rider can read it.
  punchUp: {
    keys: [
      [0, {}],
      [0.17, { hipY: -0.42, spineYaw: -30, chestYaw: -26, spineRoll: 14, hipPitch: 30, headPitch: -36, twoHands: 0, ...GUARD_L, ...arm('R', { ...PUNCH_R, x: 0.3, y: -0.9, z: -0.1, twist: -60 }) }, 'out'],
      [0.27, { hipY: 0, hipPitch: -4, spinePitch: -14, chestPitch: -12, spineYaw: 24, chestYaw: 22, headPitch: -24, twoHands: 0, ...GUARD_L, ...arm('R', { ...PUNCH_R, x: -0.25, y: 0.84, z: 0.4, px: 0.9, py: -0.6, pz: 0.4, twist: -80, shrug: 22 }) }, 'snap'],
      [0.38, { hipY: 0, hipPitch: -6, spinePitch: -16, chestPitch: -10, spineYaw: 28, chestYaw: 24, headPitch: -24, twoHands: 0, ...GUARD_L, ...arm('R', { ...PUNCH_R, x: -0.3, y: 0.9, z: 0.3, twist: -80, shrug: 24 }) }],
      [0.6, {}],
    ],
    face: [[0, 'angry'], [0.25, 'scream']],
    hit: 0.25,
  },
  punchDown: {
    keys: [
      [0, {}],
      [0.19, { hipY: 0, hipPitch: -8, spinePitch: -18, chestPitch: -14, headPitch: 0, twoHands: 0, ...both({ x: -0.28, y: 0.92, z: -0.2, ...FIST, px: 1, py: 0.2, pz: 0.5, shrug: 22 }), stickY: 0.6, stickRoll: -60 }, 'out'],
      [0.29, { hipY: -0.42, hipZ: -0.14, hipPitch: 52, spinePitch: 32, chestPitch: 20, headPitch: -44, twoHands: 0, ...both({ x: -0.3, y: -0.42, z: 0.84, ...FIST, px: 1, py: 0.2, pz: 0 }) }, 'snap'],
      [0.42, { hipY: -0.4, hipZ: -0.14, hipPitch: 52, spinePitch: 30, chestPitch: 20, headPitch: -44, twoHands: 0, ...both({ x: -0.3, y: -0.5, z: 0.78, ...FIST }) }],
      [0.66, {}],
    ],
    face: [[0, 'angry'], [0.25, 'scream']],
    hit: 0.27,
  },
  // Swings toward the rider's left with the right fist.
  punchLeft: {
    keys: [
      [0, {}],
      [0.16, { spineYaw: -42, chestYaw: -34, headYaw: 50, hipY: -0.2, twoHands: 0, ...GUARD_L, ...arm('R', { ...PUNCH_R, x: 0.62, y: 0.12, z: -0.42, py: 0.1, shrug: 8 }) }, 'out'],
      [0.25, { spineYaw: 40, chestYaw: 34, headYaw: -30, hipY: -0.16, twoHands: 0, ...GUARD_L, ...arm('R', { ...PUNCH_R, x: -0.3, y: 0.12, z: 0.88, px: 1, py: 0.1, pz: 0, twist: 60, shrug: 10 }) }, 'snap'],
      [0.36, { spineYaw: 50, chestYaw: 40, headYaw: -36, hipY: -0.18, twoHands: 0, ...GUARD_L, ...arm('R', { ...PUNCH_R, x: -0.62, y: 0.08, z: 0.66, px: 1, py: 0.1, pz: 0, twist: 60 }) }],
      [0.56, {}],
    ],
    face: [[0, 'angry'], [0.22, 'scream']],
    hit: 0.24,
  },
  punchRight: {
    keys: [
      [0, {}],
      [0.16, { spineYaw: 46, chestYaw: 36, headYaw: -40, hipY: -0.2, twoHands: 0, ...GUARD_R, ...arm('L', { ...PUNCH_R, x: 0.62, y: 0.12, z: -0.42, py: 0.1, shrug: 8 }) }, 'out'],
      [0.25, { spineYaw: -26, chestYaw: -26, headYaw: 44, hipY: -0.16, twoHands: 0, ...GUARD_R, ...arm('L', { ...PUNCH_R, x: -0.3, y: 0.12, z: 0.88, px: 1, py: 0.1, pz: 0, twist: 60, shrug: 10 }) }, 'snap'],
      [0.36, { spineYaw: -34, chestYaw: -32, headYaw: 52, hipY: -0.18, twoHands: 0, ...GUARD_R, ...arm('L', { ...PUNCH_R, x: -0.62, y: 0.08, z: 0.66, px: 1, py: 0.1, pz: 0, twist: 60 }) }],
      [0.56, {}],
    ],
    face: [[0, 'angry'], [0.22, 'scream']],
    hit: 0.24,
  },
  // Taking a hit: head snaps, arms windmill, then shakes it off.
  stagger: {
    keys: [
      [0, {}],
      [0.06, { headPitch: -46, headYaw: 40, headRoll: -18, spinePitch: -24, chestPitch: -16, hipPitch: -12, hipZ: -0.06, twoHands: 0, ...both({ x: 0.7, y: 0.4, z: 0.5, ...OPEN }) }, 'snap'],
      [0.24, { headPitch: -20, headYaw: -10, headRoll: 16, spinePitch: -20, chestRoll: 14, hipPitch: -14, hipY: -0.22, twoHands: 0, ...arm('L', { x: 0.8, y: 0.7, z: -0.2, ...OPEN }), ...arm('R', { x: 0.9, y: -0.3, z: 0.3, ...OPEN }) }],
      [0.42, { headRoll: -12, spinePitch: 16, chestRoll: -12, hipPitch: 26, hipY: -0.28, twoHands: 0, ...arm('R', { x: 0.8, y: 0.7, z: -0.2, ...OPEN }), ...arm('L', { x: 0.9, y: -0.3, z: 0.3, ...OPEN }) }],
      [0.62, { headYaw: 20, hipY: -0.2 }],
      [0.8, {}],
    ],
    face: [[0, 'shocked'], [0.2, 'dizzy'], [0.6, 'hurt']],
  },
  // Spun off the feet by a knockout blow.
  knockdown: {
    board: [null, null, LYING, LYING, LYING, LYING],
    keys: [
      [0, {}],
      [0.07, { headPitch: -50, headYaw: 30, spinePitch: -30, chestPitch: -16, hipPitch: -16, twoHands: 0, ...both({ x: 0.6, y: 0.5, z: 0.6, ...OPEN }) }, 'snap'],
      [0.34, { tumblePitch: -46, tumbleYaw: 50, rise: 0.42, hipPitch: 10, hipY: -0.1, spinePitch: -20, headPitch: -40, twoHands: 0, ...both({ x: 0.6, y: 0.8, z: 0.3, ...OPEN }), skiWedge: 24, skiScissor: 20, poleOut: 90 }, 'line'],
      [0.62, { tumblePitch: -88, tumbleYaw: 20, rise: -0.5, hipPitch: 4, spinePitch: -4, headPitch: -24, twoHands: 0, ...both({ x: 0.9, y: 0.4, z: 0.2, ...OPEN }), skiWedge: -12, poleOut: 80 }, 'in'],
      [0.74, { tumblePitch: -78, rise: -0.4, hipPitch: 16, headPitch: 14, twoHands: 0, ...both({ x: 0.9, y: 0.3, z: 0.3, ...OPEN }), poleOut: 80 }, 'out'],
      [0.9, { tumblePitch: -84, rise: -0.53, hipPitch: -4, spinePitch: -4, chestPitch: -8, headPitch: -10, twoHands: 0, ...both({ x: 0.92, y: 0.25, z: -0.16, px: 0.2, py: -1, ...OPEN }), poleOut: 80, skiWedge: -16 }, 'in'],
    ],
    face: [[0, 'shocked'], [0.6, 'dizzy']],
    hold: true,
  },
  // Right hand out, two firm pumps.
  handshake: {
    keys: [
      [0, {}],
      [0.3, { ...arm('R', { x: -0.1, y: -0.18, z: 0.82, index: 0.25, rest: 0.3, thumb: 0.1, px: 0.5, py: -1, pz: -0.2, twist: 10 }), twoHands: 0, chestYaw: 14, spinePitch: 8, polePitch: 0 }],
      [0.5, { ...arm('R', { x: -0.1, y: 0.0, z: 0.82, index: 0.55, rest: 0.6, thumb: 0.5, px: 0.5, py: -1, pz: -0.2, twist: 10 }), twoHands: 0, chestYaw: 14, spinePitch: 6 }],
      [0.7, { ...arm('R', { x: -0.1, y: -0.3, z: 0.8, index: 0.55, rest: 0.6, thumb: 0.5, px: 0.5, py: -1, pz: -0.2, twist: 10 }), twoHands: 0, chestYaw: 14, spinePitch: 12 }],
      [0.9, { ...arm('R', { x: -0.1, y: 0.0, z: 0.82, index: 0.55, rest: 0.6, thumb: 0.5, px: 0.5, py: -1, pz: -0.2, twist: 10 }), twoHands: 0, chestYaw: 14, spinePitch: 6 }],
      [1.1, { ...arm('R', { x: -0.1, y: -0.3, z: 0.8, index: 0.55, rest: 0.6, thumb: 0.5, px: 0.5, py: -1, pz: -0.2, twist: 10 }), twoHands: 0, chestYaw: 14, spinePitch: 12 }],
      [1.35, { ...arm('R', { x: -0.1, y: -0.18, z: 0.82, index: 0.4, rest: 0.45, thumb: 0.3, px: 0.5, py: -1, pz: -0.2, twist: 10 }), twoHands: 0, chestYaw: 14, spinePitch: 8 }],
      [1.7, {}],
    ],
    face: [[0, 'grin']],
  },
  // Bouncing on the podium.
  cheer: {
    keys: [
      [0, {}], [0.14, { hipY: -0.24, hipPitch: 14, ...both({ x: 0.45, y: 0.5, z: 0.3 }) }], [0.34, { rise: 0.24, gearY: 0.05, hipY: 0, ...both({ x: 0.38, y: 0.92, z: 0.05 }) }, 'out'], [0.56, { hipY: -0.2, hipPitch: 12, ...both({ x: 0.5, y: 0.6, z: 0.25 }) }, 'in'], [0.9, {}],
    ],
    loop: true,
  },
  // ---- Short acts for staged scenes, each timed to its line ----
  // One slow hand through the hair, then the good side.
  hairSweep: {
    keys: [
      [0, { ...ON_HIP, ...arm('R', { x: -0.22, y: 0.66, z: 0.36, ...OPEN, px: 1, py: -0.1, pz: 0.3, shrug: 14 }), twoHands: 0, chestPitch: -6, headPitch: -6, headRoll: -4 }],
      [0.55, { ...ON_HIP, ...arm('R', { x: -0.16, y: 0.74, z: 0.02, ...OPEN, px: 1, py: 0.1, pz: 0.3, shrug: 18 }), twoHands: 0, chestPitch: -10, headPitch: -18, headYaw: 10, headRoll: -10 }],
      [0.85, { ...ON_HIP, ...arm('R', { x: 0.3, y: 0.5, z: -0.16, ...OPEN, px: 1, py: 0.1, pz: 0.3, shrug: 8 }), twoHands: 0, chestPitch: -9, headPitch: -12, headYaw: 6, headRoll: 2 }],
      [1.25, { ...ON_HIP, chestPitch: -7, headPitch: -8, headYaw: -4, hipRoll: -3 }],
      [2.2, { ...ON_HIP, chestPitch: -9, headPitch: -12, headYaw: -12, headRoll: 5, hipRoll: -3 }],
    ],
    face: [[0, 'smug']],
    hold: true,
  },
  // Palms together and eyes shut, one eye opens, and then the left arm goes out at whoever is next to her.
  peekShove: {
    keys: [
      [0, { ...PALMS, hipY: -0.02, chestPitch: -4, headPitch: -4 }],
      [0.6, { ...PALMS, hipY: -0.03, headPitch: 2 }],
      [0.85, { ...PALMS, hipY: -0.03, headPitch: 0, headYaw: 20, headRoll: -6 }],
      [1.5, { ...PALMS, hipY: -0.03, headPitch: 0, headYaw: 22, headRoll: -6 }],
      [1.66, { ...PALMS, ...arm('L', { x: 0.1, y: 0.02, z: 0.3, px: 0.4, py: -0.8, pz: 0.2, flex: -60, ...OPEN }), chestYaw: -16, headYaw: 30, hipRoll: -4 }, 'out'],
      [1.78, { ...PALMS, ...arm('L', { x: 0.98, y: 0.06, z: 0.16, px: 0, py: -1, pz: 0.2, flex: -70, ...OPEN, shrug: 8 }), chestYaw: 18, chestRoll: -8, headYaw: 30, hipX: 0.08 }, 'snap'],
      [2.05, { ...PALMS, ...arm('L', { x: 0.94, y: 0.04, z: 0.18, px: 0, py: -1, pz: 0.2, flex: -70, ...OPEN, shrug: 6 }), chestYaw: 14, chestRoll: -6, headYaw: 20, hipX: 0.06 }],
      [2.35, { ...PALMS, hipY: -0.02, headPitch: -4 }],
    ],
    face: [[0, 'sleep'], [0.7, 'peek'], [1.6, 'angry'], [2.1, 'sweet']],
    hold: true,
  },
  // Standing around with the head turned to the left, seeing nothing coming.
  lookAway: {
    keys: [[0, { headYaw: 34, headPitch: -6, chestYaw: 8 }], [0.9, { headYaw: 42, headPitch: 2, chestYaw: 10 }], [1.8, { headYaw: 36, headPitch: -6, chestYaw: 8 }]],
    face: [[0, 'focus']],
    loop: true,
  },
  // Pushed from the right while looking the other way, and over to the left.
  shoved: {
    keys: [
      [0, {}],
      [0.1, { tumbleRoll: -14, spineRoll: 16, headRoll: 22, twoHands: 0, ...both({ x: 0.9, y: 0.3, z: 0.3, ...OPEN }) }, 'out'],
      [0.5, { tumbleRoll: -78, rise: -0.1, headRoll: 10, twoHands: 0, ...both({ x: 0.9, y: 0.6, z: 0.2, ...OPEN }), skiWedge: 14 }, 'in'],
    ],
    face: [[0, 'shocked']],
    hold: true,
  },
  // Bangs the stick on the snow twice and wants to start.
  bangStick: {
    keys: [[0, STICK_UP], [0.1, STICK_DOWN, 'snap'], [0.26, STICK_UP], [0.36, STICK_DOWN, 'snap'], [0.56, { ...STICK_UP, headPitch: -24 }], [1.2, { ...STICK_UP, hipPitch: 14, headPitch: -14 }]],
    face: [[0, 'scream'], [0.8, 'eager']],
    hold: true,
  },
  // Plays to the camera on the pole, then a thumb over the shoulder at the victim.
  toCamera: {
    keys: [
      [0, { ...SELFIE, ...arm('L', { x: 0.12, y: 0.3, z: 0.3, index: 0, rest: 1, thumb: 0.8, px: 0.8, py: -1, pz: 0, twist: -40 }), headRoll: 10, hipRoll: -6 }],
      [0.5, { ...SELFIE, ...arm('L', { x: 0.2, y: 0.36, z: 0.34, index: 0, rest: 1, thumb: 0.8, px: 0.8, py: -1, pz: 0, twist: -40 }), headRoll: -8, hipRoll: 6 }],
      [0.95, { ...SELFIE, ...arm('L', { x: 0.5, y: 0.22, z: 0.1, index: 1, rest: 1, thumb: 0, px: 0.2, py: 0.2, pz: -1, shrug: 8 }), headRoll: 6, headYaw: 6 }, 'out'],
      [1.2, { ...SELFIE, ...arm('L', { x: 0.56, y: 0.26, z: -0.02, index: 1, rest: 1, thumb: 0, px: 0.2, py: 0.2, pz: -1, shrug: 10 }), headRoll: 10, headYaw: 6 }],
      [1.45, { ...SELFIE, ...arm('L', { x: 0.5, y: 0.22, z: 0.1, index: 1, rest: 1, thumb: 0, px: 0.2, py: 0.2, pz: -1, shrug: 8 }), headRoll: 4, headYaw: 6 }],
      [2.2, { ...SELFIE, ...arm('L', { x: 0.54, y: 0.26, z: 0, index: 1, rest: 1, thumb: 0, px: 0.2, py: 0.2, pz: -1, shrug: 10 }), headRoll: 12, hipRoll: -6 }],
    ],
    face: [[0, 'sweet'], [0.9, 'smug'], [1.7, 'grin']],
    hold: true,
  },
  // Second place. Looks up, says whose fault it was with one open hand, looks away.
  excuse: {
    keys: [
      [0, { ...SLUMP, headPitch: 18 }],
      [0.18, { ...SLUMP, headPitch: -14, headRoll: 4, ...arm('R', { x: 0.3, y: -0.2, z: 0.6, ...OPEN, px: 0.8, py: -0.8, pz: 0, flex: -30 }) }, 'out'],
      [0.8, { ...SLUMP, headPitch: -12, headRoll: 6, ...arm('R', { x: 0.42, y: -0.14, z: 0.56, ...OPEN, px: 0.8, py: -0.8, pz: 0, flex: -30, shrug: 10 }) }],
      [1.3, { ...SLUMP, headPitch: 6, headYaw: 20 }],
      [1.9, { ...SLUMP, headPitch: 4, headYaw: -30 }],
      [3.5, { ...SLUMP, headPitch: 2, headYaw: -34 }],
    ],
    hold: true,
  },
  // Celebrating, until the phone rings. Everything drops and she is at bingo.
  answer: {
    keys: [
      [0, { ...both({ x: 0.4, y: 0.86, z: 0.12, ...FIST, px: 1, py: 0, pz: 0.2, shrug: 16 }), twoHands: 0, chestPitch: -8, headPitch: -12 }],
      [0.3, { ...both({ x: 0.5, y: 0.7, z: 0.15, ...FIST, px: 1, py: 0, pz: 0.2, shrug: 12 }), twoHands: 0, hipY: -0.1, chestPitch: -4, headPitch: -6 }],
      [0.6, { ...both({ x: 0.4, y: 0.86, z: 0.12, ...FIST, px: 1, py: 0, pz: 0.2, shrug: 16 }), twoHands: 0, chestPitch: -8, headPitch: -12 }],
      [0.84, { ...both({ x: 0.44, y: 0.8, z: 0.12, ...FIST, px: 1, py: 0, pz: 0.2, shrug: 14 }), twoHands: 0, hipY: -0.07, headPitch: -4 }],
      [0.98, { ...PHONE, ...arm('R', { x: 0.1, y: 0.12, z: 0.55, px: 1, py: -0.4, pz: 0, index: 0.55, rest: 0.6, thumb: 0.4 }), ...arm('L', { x: 0.3, y: 0.2, z: 0.3, ...OPEN }), headPitch: 12, headYaw: -14 }, 'out'],
      [1.15, { ...PHONE, ...arm('R', { x: 0.1, y: 0.12, z: 0.55, px: 1, py: -0.4, pz: 0, index: 0.55, rest: 0.6, thumb: 0.4 }), ...arm('L', { x: 0.3, y: 0.2, z: 0.3, ...OPEN }), headPitch: 12, headYaw: -14 }],
      [1.32, { ...PHONE, ...arm('L', { x: 0.3, y: -0.2, z: 0.3, ...OPEN }), headRoll: 12, headYaw: 8 }, 'out'],
      [2.0, { ...PHONE, ...arm('L', { x: 0.42, y: 0.1, z: 0.6, px: 0.8, py: -0.8, pz: 0, ...OPEN, flex: 40 }), headRoll: 14, headPitch: 6, headYaw: 4 }],
      [2.6, { ...PHONE, ...arm('L', { x: 0.3, y: -0.3, z: 0.3, px: 1, py: 0, pz: -0.3, index: 0.6, rest: 0.6, thumb: 0.4 }), headRoll: 10, headPitch: -4, headYaw: 10 }],
      [3.5, { ...PHONE, ...arm('L', { x: 0.3, y: -0.4, z: 0.25, px: 1, py: 0, pz: -0.3, index: 0.6, rest: 0.6, thumb: 0.4 }), headRoll: 14, headPitch: 4, headYaw: 6 }],
    ],
    face: [[0, 'grin'], [0.95, 'shocked'], [1.25, 'sweet']],
    hold: true,
  },
} satisfies Record<string, Clip>;

// What each rider does while waiting. This is where their personality shows first.
const IDLES: Record<OutfitId, Clip> = {
  // Thumbs at himself, a few punches at nobody, then dares somebody twice his size to come closer.
  brayden: {
    loop: true,
    keys: [
      [0, { ...both({ x: -0.16, y: -0.3, z: 0.34, index: 1, rest: 1, thumb: 0, px: 1, py: 0, pz: -0.2, twist: -20 }), chestPitch: -10, headPitch: -10, headRoll: 6 }],
      [0.4, { ...both({ x: -0.16, y: -0.3, z: 0.34, index: 1, rest: 1, thumb: 0, px: 1, py: 0, pz: -0.2, twist: -20 }), chestPitch: -14, headPitch: -16, headRoll: -6, hipY: -0.02 }],
      [1.0, { ...both({ x: -0.16, y: -0.3, z: 0.34, index: 1, rest: 1, thumb: 0, px: 1, py: 0, pz: -0.2, twist: -20 }), chestPitch: -10, headPitch: -10, headRoll: 6 }],
      [1.3, { ...arm('L', { x: 0.02, y: 0.02, z: 0.42, index: 1, rest: 1, thumb: 0.8, px: 0.9, py: 0, pz: -0.2 }), ...arm('R', { x: 0.02, y: 0.02, z: 0.42, index: 1, rest: 1, thumb: 0.8, px: 0.9, py: 0, pz: -0.2 }), hipY: -0.1, hipPitch: 10, headPitch: 4, chestYaw: 10 }],
      [1.42, { ...arm('L', { x: -0.1, y: 0.06, z: 0.96, index: 1, rest: 1, thumb: 0.8, px: 0.9, py: 0, pz: -0.2 }), ...arm('R', { x: 0.02, y: 0.02, z: 0.42, index: 1, rest: 1, thumb: 0.8, px: 0.9, py: 0, pz: -0.2 }), hipY: -0.08, hipPitch: 12, headPitch: 0, chestYaw: -18 }, 'snap'],
      [1.62, { ...arm('L', { x: 0.02, y: 0.02, z: 0.42, index: 1, rest: 1, thumb: 0.8, px: 0.9, py: 0, pz: -0.2 }), ...arm('R', { x: 0.02, y: 0.02, z: 0.42, index: 1, rest: 1, thumb: 0.8, px: 0.9, py: 0, pz: -0.2 }), hipY: -0.1, hipPitch: 10, headPitch: 4, chestYaw: 6 }],
      [1.74, { ...arm('L', { x: 0.02, y: 0.02, z: 0.42, index: 1, rest: 1, thumb: 0.8, px: 0.9, py: 0, pz: -0.2 }), ...arm('R', { x: -0.1, y: 0.06, z: 0.96, index: 1, rest: 1, thumb: 0.8, px: 0.9, py: 0, pz: -0.2 }), hipY: -0.08, hipPitch: 12, headPitch: 0, chestYaw: 20 }, 'snap'],
      [2.0, { ...arm('L', { x: 0.02, y: 0.02, z: 0.42, index: 1, rest: 1, thumb: 0.8, px: 0.9, py: 0, pz: -0.2 }), ...arm('R', { x: 0.02, y: 0.02, z: 0.42, index: 1, rest: 1, thumb: 0.8, px: 0.9, py: 0, pz: -0.2 }), hipY: -0.1, hipPitch: 10, headPitch: 4 }],
      [2.5, { ...arm('L', { x: 0.34, y: -0.55, z: 0, px: 1, py: 0, pz: -0.4 }), ...arm('R', { x: 0.1, y: -0.1, z: 0.86, px: 0, py: 1, pz: 0.1, index: 0.1, rest: 0.1, thumb: 0.2 }), chestPitch: -10, headPitch: -18, headRoll: 8 }],
      [2.7, { ...arm('L', { x: 0.34, y: -0.55, z: 0, px: 1, py: 0, pz: -0.4 }), ...arm('R', { x: 0.1, y: -0.1, z: 0.86, px: 0, py: 1, pz: 0.1, index: 0.9, rest: 0.9, thumb: 0.2 }), chestPitch: -10, headPitch: -18, headRoll: 8 }],
      [2.9, { ...arm('L', { x: 0.34, y: -0.55, z: 0, px: 1, py: 0, pz: -0.4 }), ...arm('R', { x: 0.1, y: -0.1, z: 0.86, px: 0, py: 1, pz: 0.1, index: 0.1, rest: 0.1, thumb: 0.2 }), chestPitch: -10, headPitch: -18, headRoll: 8 }],
      [3.1, { ...arm('L', { x: 0.34, y: -0.55, z: 0, px: 1, py: 0, pz: -0.4 }), ...arm('R', { x: 0.1, y: -0.1, z: 0.86, px: 0, py: 1, pz: 0.1, index: 0.9, rest: 0.9, thumb: 0.2 }), chestPitch: -10, headPitch: -18, headRoll: 8 }],
      [3.7, { ...both({ x: -0.16, y: -0.3, z: 0.34, index: 1, rest: 1, thumb: 0, px: 1, py: 0, pz: -0.2, twist: -20 }), chestPitch: -10, headPitch: -10, headRoll: 6 }],
    ],
    face: [[0, 'smug'], [1.2, 'focus'], [2.3, 'grin'], [3.4, 'smug']],
  },
  // Slow nod, slow sway. Then a noise. Checks one side, checks the other, pulls the beanie down tight.
  moss: {
    loop: true,
    keys: [
      [0, { hipX: 0.03, hipRoll: 4, hipPitch: -5, spinePitch: 6, headPitch: -6, headRoll: 8, ...both({ x: 0.16, y: -0.84, z: 0.1, px: 0.3, py: 0, pz: -0.6, index: 0.35, rest: 0.45, thumb: 0.2 }) }],
      [0.8, { hipX: -0.03, hipRoll: -4, hipPitch: -5, spinePitch: 8, headPitch: 9, headRoll: -6, ...both({ x: 0.16, y: -0.84, z: 0.1, px: 0.3, py: 0, pz: -0.6, index: 0.35, rest: 0.45, thumb: 0.2 }) }, 'both'],
      [1.6, { hipX: 0.03, hipRoll: 4, hipPitch: -5, spinePitch: 6, headPitch: -6, headRoll: 8, ...both({ x: 0.16, y: -0.84, z: 0.1, px: 0.3, py: 0, pz: -0.6, index: 0.35, rest: 0.45, thumb: 0.2 }) }, 'both'],
      [2.3, { hipX: -0.02, hipRoll: -3, hipPitch: -5, spinePitch: 8, headPitch: 8, headRoll: -5, ...both({ x: 0.16, y: -0.84, z: 0.1, px: 0.3, py: 0, pz: -0.6, index: 0.35, rest: 0.45, thumb: 0.2 }) }, 'both'],
      [2.42, { hipY: -0.07, hipPitch: 8, chestYaw: 22, headYaw: 58, headPitch: -4, shrugL: 14, shrugR: 14, ...both({ x: 0.16, y: -0.84, z: 0.1, px: 0.3, py: 0, pz: -0.6, index: 0.35, rest: 0.45, thumb: 0.2 }) }, 'snap'],
      [3.1, { hipY: -0.08, hipPitch: 9, chestYaw: 24, headYaw: 62, headPitch: -2, shrugL: 14, shrugR: 14, ...both({ x: 0.16, y: -0.84, z: 0.1, px: 0.3, py: 0, pz: -0.6, index: 0.35, rest: 0.45, thumb: 0.2 }) }],
      [3.24, { hipY: -0.1, hipPitch: 10, chestYaw: -26, headYaw: -60, headPitch: -2, shrugL: 16, shrugR: 16, ...both({ x: 0.16, y: -0.84, z: 0.1, px: 0.3, py: 0, pz: -0.6, index: 0.35, rest: 0.45, thumb: 0.2 }) }, 'snap'],
      [3.8, { hipY: -0.1, hipPitch: 10, chestYaw: -26, headYaw: -62, headPitch: 2, shrugL: 16, shrugR: 16, ...both({ x: 0.16, y: -0.84, z: 0.1, px: 0.3, py: 0, pz: -0.6, index: 0.35, rest: 0.45, thumb: 0.2 }) }],
      [4.15, { hipY: -0.12, hipPitch: 12, spinePitch: 14, headPitch: 6, ...both({ x: -0.02, y: 0.62, z: 0.14, px: 1, py: -0.3, pz: 0.2, index: 0.75, rest: 0.85, thumb: 0.5, shrug: 12 }) }, 'both'],
      [4.35, { hipY: -0.15, hipPitch: 13, spinePitch: 17, headPitch: 14, ...both({ x: -0.02, y: 0.62, z: 0.14, px: 1, py: -0.3, pz: 0.2, index: 0.75, rest: 0.85, thumb: 0.5, shrug: 12 }) }, 'snap'],
      [4.9, { hipY: -0.15, hipPitch: 13, spinePitch: 17, headPitch: 10, ...both({ x: -0.02, y: 0.62, z: 0.14, px: 1, py: -0.3, pz: 0.2, index: 0.75, rest: 0.85, thumb: 0.5, shrug: 12 }) }],
      [5.6, { hipX: 0.03, hipRoll: 4, hipPitch: -5, spinePitch: 6, headPitch: -6, headRoll: 8, ...both({ x: 0.16, y: -0.84, z: 0.1, px: 0.3, py: 0, pz: -0.6, index: 0.35, rest: 0.45, thumb: 0.2 }) }, 'both'],
    ],
    face: [[0, 'stoned'], [2.36, 'paranoid'], [5.1, 'stoned']],
  },
  // On the phone. Yes dear. At bingo. Yes.
  mabel: {
    loop: true,
    keys: [
      [0, { prop: 1, ...arm('R', { x: 0.08, y: 0.38, z: 0.12, px: 0.9, py: -0.8, pz: 0.3, index: 0.55, rest: 0.6, thumb: 0.4, twist: -30, shrug: 10 }), ...arm('L', { x: 0.32, y: -0.62, z: -0.02, px: 1, py: 0, pz: -0.5, index: 0.9, rest: 0.9, thumb: 0.4 }), headRoll: 12, headYaw: 12 }],
      [0.5, { prop: 1, ...arm('R', { x: 0.08, y: 0.38, z: 0.12, px: 0.9, py: -0.8, pz: 0.3, index: 0.55, rest: 0.6, thumb: 0.4, twist: -30, shrug: 10 }), ...arm('L', { x: 0.32, y: -0.62, z: -0.02, px: 1, py: 0, pz: -0.5, index: 0.9, rest: 0.9, thumb: 0.4 }), headRoll: 12, headPitch: 10, headYaw: 12 }],
      [0.85, { prop: 1, ...arm('R', { x: 0.08, y: 0.38, z: 0.12, px: 0.9, py: -0.8, pz: 0.3, index: 0.55, rest: 0.6, thumb: 0.4, twist: -30, shrug: 10 }), ...arm('L', { x: 0.32, y: -0.62, z: -0.02, px: 1, py: 0, pz: -0.5, index: 0.9, rest: 0.9, thumb: 0.4 }), headRoll: 12, headPitch: -6, headYaw: 12 }],
      [1.2, { prop: 1, ...arm('R', { x: 0.08, y: 0.38, z: 0.12, px: 0.9, py: -0.8, pz: 0.3, index: 0.55, rest: 0.6, thumb: 0.4, twist: -30, shrug: 10 }), ...arm('L', { x: 0.55, y: 0.2, z: 0.6, px: 0.8, py: -0.8, pz: 0, ...OPEN, flex: -20 }), headRoll: 14, headPitch: -6, headYaw: -6, hipRoll: 4 }],
      [1.45, { prop: 1, ...arm('R', { x: 0.08, y: 0.38, z: 0.12, px: 0.9, py: -0.8, pz: 0.3, index: 0.55, rest: 0.6, thumb: 0.4, twist: -30, shrug: 10 }), ...arm('L', { x: 0.55, y: 0.05, z: 0.68, px: 0.8, py: -0.8, pz: 0, ...OPEN, flex: 60 }), headRoll: 14, headPitch: 0, headYaw: -6, hipRoll: 4 }],
      [1.7, { prop: 1, ...arm('R', { x: 0.08, y: 0.38, z: 0.12, px: 0.9, py: -0.8, pz: 0.3, index: 0.55, rest: 0.6, thumb: 0.4, twist: -30, shrug: 10 }), ...arm('L', { x: 0.55, y: 0.2, z: 0.6, px: 0.8, py: -0.8, pz: 0, ...OPEN, flex: -20 }), headRoll: 14, headPitch: -6, headYaw: -6, hipRoll: 4 }],
      [1.95, { prop: 1, ...arm('R', { x: 0.08, y: 0.38, z: 0.12, px: 0.9, py: -0.8, pz: 0.3, index: 0.55, rest: 0.6, thumb: 0.4, twist: -30, shrug: 10 }), ...arm('L', { x: 0.55, y: 0.05, z: 0.68, px: 0.8, py: -0.8, pz: 0, ...OPEN, flex: 60 }), headRoll: 14, headPitch: 0, headYaw: -6, hipRoll: 4 }],
      [2.5, { prop: 1, ...arm('R', { x: 0.08, y: 0.38, z: 0.12, px: 0.9, py: -0.8, pz: 0.3, index: 0.55, rest: 0.6, thumb: 0.4, twist: -30, shrug: 10 }), ...arm('L', { x: 0.32, y: -0.62, z: -0.02, px: 1, py: 0, pz: -0.5, index: 0.9, rest: 0.9, thumb: 0.4 }), headRoll: 12, headYaw: 12 }],
    ],
    face: [[0, 'sweet'], [1.0, 'grin'], [2.2, 'sweet']],
  },
  // Handles an imaginary puck, then bangs the stick for a pass.
  joe: {
    loop: true,
    keys: [
      [0, { hipY: -0.2, hipPitch: 30, headPitch: -22, stickRoll: -34, stickPitch: 34, stickY: -0.3, stickX: -0.14, stickZ: 0.3 }],
      [0.3, { hipY: -0.2, hipPitch: 30, headPitch: -16, chestYaw: 16, headYaw: 10, stickRoll: -12, stickPitch: 36, stickY: -0.3, stickX: -0.02, stickZ: 0.32 }],
      [0.6, { hipY: -0.2, hipPitch: 30, headPitch: -22, chestYaw: -14, headYaw: -8, stickRoll: -50, stickPitch: 34, stickY: -0.3, stickX: -0.16, stickZ: 0.3 }],
      [0.9, { hipY: -0.2, hipPitch: 30, headPitch: -16, chestYaw: 16, headYaw: 10, stickRoll: -12, stickPitch: 36, stickY: -0.3, stickX: -0.02, stickZ: 0.32 }],
      [1.2, { hipY: -0.2, hipPitch: 30, headPitch: -30, chestYaw: 0, headYaw: 30, stickRoll: -40, stickPitch: 20, stickY: -0.18, stickZ: 0.34 }],
      [1.32, { hipY: -0.23, hipPitch: 32, headPitch: -30, headYaw: 30, stickRoll: -40, stickPitch: 34, stickY: -0.34, stickZ: 0.3 }, 'snap'],
      [1.5, { hipY: -0.2, hipPitch: 30, headPitch: -30, headYaw: 30, stickRoll: -40, stickPitch: 20, stickY: -0.18, stickZ: 0.34 }],
      [1.62, { hipY: -0.23, hipPitch: 32, headPitch: -30, headYaw: 30, stickRoll: -40, stickPitch: 34, stickY: -0.34, stickZ: 0.3 }, 'snap'],
      [2.2, { hipY: -0.2, hipPitch: 30, headPitch: -22, stickRoll: -34, stickPitch: 34, stickY: -0.3, stickX: -0.14, stickZ: 0.3 }],
    ],
    face: [[0, 'focus'], [1.1, 'eager'], [2.0, 'focus']],
  },
  // Breathes in, breathes out. One eye opens to check who is looking.
  serenity: {
    loop: true,
    keys: [
      [0, { ...PALMS, hipY: -0.03, headPitch: 2 }],
      [1.5, { ...PALMS, hipY: -0.005, chestPitch: -8, headPitch: -10, shrugL: 8, shrugR: 8 }],
      [3.0, { ...PALMS, hipY: -0.04, headPitch: 4 }],
      [3.3, { ...PALMS, hipY: -0.04, headPitch: 0, headYaw: 22 }],
      [3.9, { ...PALMS, hipY: -0.04, headPitch: 0, headYaw: 22 }],
      [4.3, { ...PALMS, hipY: -0.03, headPitch: 2 }],
    ],
    face: [[0, 'sweet'], [3.2, 'smug'], [4.0, 'sweet']],
  },
  // Straightens the tie. Cracks the knuckles. Says nothing.
  vadim: {
    loop: true,
    keys: [
      [0, { ...arm('L', { x: -0.28, y: -0.62, z: 0.3, ...FIST, px: 1, py: 0, pz: -0.2 }), ...arm('R', { x: -0.28, y: -0.58, z: 0.38, index: 0.6, rest: 0.6, thumb: 0.4, px: 1, py: 0, pz: -0.2 }), headPitch: 0 }],
      [1.2, { ...arm('L', { x: -0.28, y: -0.62, z: 0.3, ...FIST, px: 1, py: 0, pz: -0.2 }), ...arm('R', { x: -0.28, y: -0.58, z: 0.38, index: 0.6, rest: 0.6, thumb: 0.4, px: 1, py: 0, pz: -0.2 }), headPitch: 2, hipY: -0.05 }],
      [1.6, { ...arm('L', { x: -0.28, y: -0.62, z: 0.3, ...FIST, px: 1, py: 0, pz: -0.2 }), ...arm('R', { x: -0.4, y: -0.02, z: 0.38, index: 0.6, rest: 0.9, thumb: 0.7, px: 1, py: -0.3, pz: 0 }), headPitch: -10 }],
      [1.8, { ...arm('L', { x: -0.28, y: -0.62, z: 0.3, ...FIST, px: 1, py: 0, pz: -0.2 }), ...arm('R', { x: -0.42, y: 0.02, z: 0.38, index: 0.6, rest: 0.9, thumb: 0.7, px: 1, py: -0.3, pz: 0 }), headPitch: -12, headRoll: 10 }],
      [2.1, { ...arm('L', { x: -0.28, y: -0.62, z: 0.3, ...FIST, px: 1, py: 0, pz: -0.2 }), ...arm('R', { x: -0.4, y: -0.04, z: 0.38, index: 0.6, rest: 0.9, thumb: 0.7, px: 1, py: -0.3, pz: 0 }), headPitch: -10, headRoll: -12 }],
      [2.7, { ...arm('L', { x: -0.28, y: -0.62, z: 0.3, ...FIST, px: 1, py: 0, pz: -0.2 }), ...arm('R', { x: -0.28, y: -0.58, z: 0.38, index: 0.6, rest: 0.6, thumb: 0.4, px: 1, py: 0, pz: -0.2 }), headPitch: 0 }],
      [4.0, { ...arm('L', { x: -0.28, y: -0.62, z: 0.3, ...FIST, px: 1, py: 0, pz: -0.2 }), ...arm('R', { x: -0.28, y: -0.58, z: 0.38, index: 0.6, rest: 0.6, thumb: 0.4, px: 1, py: 0, pz: -0.2 }), headPitch: 0 }],
    ],
    face: [[0, 'neutral'], [1.5, 'angry'], [2.6, 'neutral']],
  },
  // Holds a pole out like a selfie stick and plays to it.
  bex: {
    loop: true,
    keys: [
      [0, { ...arm('R', { x: 0.25, y: 0.25, z: 0.85, ...FIST }), ...arm('L', { x: 0.1, y: 0.3, z: 0.3, index: 0, rest: 1, thumb: 0.8, px: 0.8, py: -1, pz: 0, twist: -40 }), chestYaw: -14, headYaw: -12, headRoll: 10, hipRoll: -6 }],
      [0.5, { ...arm('R', { x: 0.25, y: 0.3, z: 0.85, ...FIST }), ...arm('L', { x: 0.2, y: 0.36, z: 0.34, index: 0, rest: 1, thumb: 0.8, px: 0.8, py: -1, pz: 0, twist: -40 }), chestYaw: -14, headYaw: -12, headRoll: -10, hipRoll: 6 }],
      [1.0, { ...arm('R', { x: 0.25, y: 0.25, z: 0.85, ...FIST }), ...arm('L', { x: 0.1, y: 0.3, z: 0.3, index: 0, rest: 1, thumb: 0.8, px: 0.8, py: -1, pz: 0, twist: -40 }), chestYaw: -14, headYaw: -12, headRoll: 10, hipRoll: -6 }],
      [1.5, { ...arm('R', { x: 0.3, y: 0.3, z: 0.85, ...FIST }), ...arm('L', { x: 0.7, y: 0.7, z: 0.2, ...OPEN }), chestYaw: -14, chestPitch: -8, headYaw: -12, headRoll: 0, hipY: -0.01 }],
      [1.9, { ...arm('R', { x: 0.3, y: 0.3, z: 0.85, ...FIST }), ...arm('L', { x: 0.55, y: 0.8, z: 0.2, ...OPEN }), chestYaw: -14, chestPitch: -8, headYaw: -12, headRoll: -6, hipY: -0.01 }],
      [2.6, { ...arm('R', { x: 0.25, y: 0.25, z: 0.85, ...FIST }), ...arm('L', { x: 0.1, y: 0.3, z: 0.3, index: 0, rest: 1, thumb: 0.8, px: 0.8, py: -1, pz: 0, twist: -40 }), chestYaw: -14, headYaw: -12, headRoll: 10, hipRoll: -6 }],
    ],
    face: [[0, 'sweet'], [1.3, 'grin'], [2.3, 'sweet']],
  },
  // Hand through the hair, chin up, turn so the crowd gets the good side.
  duke: {
    loop: true,
    keys: [
      [0, { ...arm('L', { x: 0.34, y: -0.55, z: 0.0, px: 1, py: 0, pz: -0.4 }), chestPitch: -6, headPitch: -12, hipRoll: 3 }],
      [0.7, { ...arm('L', { x: 0.34, y: -0.55, z: 0.0, px: 1, py: 0, pz: -0.4 }), ...arm('R', { x: 0.05, y: 0.62, z: 0.34, ...OPEN, px: 1, py: -0.1, pz: 0.3, shrug: 12 }), chestPitch: -8, headPitch: -10, headYaw: 18, headRoll: -8 }],
      [1.2, { ...arm('L', { x: 0.34, y: -0.55, z: 0.0, px: 1, py: 0, pz: -0.4 }), ...arm('R', { x: 0.12, y: 0.66, z: -0.12, ...OPEN, px: 1, py: 0.1, pz: 0.3, shrug: 14 }), chestPitch: -10, headPitch: -22, headYaw: 26, headRoll: -10 }],
      [1.7, { ...arm('L', { x: 0.34, y: -0.55, z: 0.0, px: 1, py: 0, pz: -0.4 }), chestPitch: -6, headPitch: -12, headYaw: -24, hipRoll: -3 }],
      [2.8, { ...arm('L', { x: 0.34, y: -0.55, z: 0.0, px: 1, py: 0, pz: -0.4 }), chestPitch: -7, headPitch: -14, headYaw: -26, hipRoll: -3 }],
      [3.3, { ...arm('L', { x: 0.34, y: -0.55, z: 0.0, px: 1, py: 0, pz: -0.4 }), chestPitch: -6, headPitch: -12, hipRoll: 3 }],
    ],
    face: [[0, 'smug'], [1.7, 'grin'], [2.6, 'smug']],
  },
  // Double flex, kiss the left one, double flex again.
  tori: {
    loop: true,
    keys: [
      [0, { ...both({ x: 0.52, y: 0.42, z: 0.06, ...FIST, px: 1, py: -0.35, pz: 0, twist: -60, shrug: 8 }), chestPitch: -8, headPitch: -8 }],
      [0.35, { ...both({ x: 0.44, y: 0.46, z: 0.06, ...FIST, px: 1, py: -0.35, pz: 0, twist: -60, shrug: 12 }), chestPitch: -10, headPitch: -8, hipY: -0.07 }],
      [0.7, { ...both({ x: 0.52, y: 0.42, z: 0.06, ...FIST, px: 1, py: -0.35, pz: 0, twist: -60, shrug: 8 }), chestPitch: -8, headPitch: -8 }],
      [1.05, { ...both({ x: 0.44, y: 0.46, z: 0.06, ...FIST, px: 1, py: -0.35, pz: 0, twist: -60, shrug: 12 }), chestPitch: -10, headPitch: 4, headYaw: 50, hipY: -0.07 }],
      [1.7, { ...both({ x: 0.44, y: 0.46, z: 0.06, ...FIST, px: 1, py: -0.35, pz: 0, twist: -60, shrug: 14 }), chestPitch: -10, headPitch: 6, headYaw: 54, hipY: -0.06 }],
      [2.1, { ...both({ x: 0.1, y: -0.5, z: 0.45, ...FIST, px: 1, py: 0.1, pz: 0, shrug: 14 }), spinePitch: 14, chestPitch: 12, headPitch: -20, hipY: -0.1 }, 'out'],
      [2.7, { ...both({ x: 0.06, y: -0.48, z: 0.45, ...FIST, px: 1, py: 0.1, pz: 0, shrug: 18 }), spinePitch: 16, chestPitch: 12, headPitch: -20, hipY: -0.11 }],
      [3.2, { ...both({ x: 0.52, y: 0.42, z: 0.06, ...FIST, px: 1, py: -0.35, pz: 0, twist: -60, shrug: 8 }), chestPitch: -8, headPitch: -8 }],
    ],
    face: [[0, 'grin'], [0.9, 'smug'], [2.0, 'scream'], [2.9, 'grin']],
  },
};

export type MoveName = keyof typeof SHARED | 'idle';
export const MOVES = [...Object.keys(SHARED), 'idle'] as MoveName[];
export function moveFor(name: MoveName, who: OutfitId): Clip {
  return name === 'idle' ? IDLES[who] : (SHARED[name] as Clip);
}
