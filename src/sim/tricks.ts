// Tricks in the air: spins, flips, grabs and super moves, and the check at touchdown.
// Rotation finishes itself once a key is let go, so a tap is one clean half spin or one clean
// flip, and a hold keeps turning. The risk is in starting one more with too little air left.

import { clamp } from './vec';

/** Trick key bits. J, K and L can be held alone or in pairs. */
export const KEY_J = 1;
export const KEY_K = 2;
export const KEY_L = 4;

export type MoveId = 'snack' | 'wallet' | 'itch' | 'shoe' | 'back' | 'pretzel' | 'helicopter' | 'cannonball' | 'nap';

export interface Move {
  name: string;
  start: number; // points the moment the hand arrives
  perSecond: number; // points while held
  reach: number; // seconds from key press to scoring
  recover: number; // seconds from key release to being ready to land
  isSuper: boolean;
}

export const MOVES: Record<MoveId, Move> = {
  snack: { name: 'Snack Reach', start: 120, perSecond: 380, reach: 0.15, recover: 0.16, isSuper: false },
  wallet: { name: 'Wallet Check', start: 140, perSecond: 360, reach: 0.15, recover: 0.16, isSuper: false },
  itch: { name: 'Itch Scratcher', start: 130, perSecond: 370, reach: 0.15, recover: 0.16, isSuper: false },
  shoe: { name: 'Untied Shoe', start: 190, perSecond: 460, reach: 0.2, recover: 0.2, isSuper: false },
  back: { name: 'Thrown Out Back', start: 200, perSecond: 450, reach: 0.2, recover: 0.2, isSuper: false },
  pretzel: { name: 'Human Pretzel', start: 230, perSecond: 480, reach: 0.22, recover: 0.22, isSuper: false },
  helicopter: { name: 'Helicopter, Bitch!', start: 1600, perSecond: 1700, reach: 0.3, recover: 0.28, isSuper: true },
  cannonball: { name: 'Insurance Claim', start: 1500, perSecond: 1850, reach: 0.34, recover: 0.3, isSuper: true },
  nap: { name: 'Power Nap', start: 1400, perSecond: 2000, reach: 0.34, recover: 0.32, isSuper: true },
};

const BY_KEYS: Record<number, MoveId> = {
  [KEY_J]: 'snack',
  [KEY_K]: 'wallet',
  [KEY_L]: 'itch',
  [KEY_J | KEY_K]: 'shoe',
  [KEY_K | KEY_L]: 'back',
  [KEY_J | KEY_L]: 'pretzel',
  [KEY_J | KEY_K | KEY_L]: 'pretzel',
};

export const TRICK = {
  spinRate: 7.4, // radians per second
  flipRate: 8.0,
  spinIntent: 0.18,
  tinyAir: 0.5, // seconds, rolling off a bump with less air than this allows no spins or flips
  windup: 0.3, // extra rotation speed from a fully charged jump with a direction held
  rotateAccel: 60,
  spinSlack: 0.15, // share of a half turn past the mark that still counts as arrived
  flipSlack: 0.1, // share of a full flip past the mark that still counts as arrived
  follow: 3, // how fast an idle board lines up with the direction of travel
  perfect: 0.22, // radians off that still land perfect
  clean: 0.62,
  sketchy: 1.05, // anything past this is a crash
  repeatInAir: 0.4, // share paid for the same move twice in one air
  variety: 0.2, // bonus for each extra kind of trick in one air
  bigAir: 2.2, // seconds before air time itself pays
  bigAirRate: 500,
};

export type Phase = 'reach' | 'hold' | 'recover';

export interface HeldMove {
  id: MoveId;
  phase: Phase;
  t: number; // seconds in this phase
  points: number;
  keys: number; // the key state that keeps it held
}

export interface AirTrick {
  spin: number; // radians turned since takeoff, signed
  spinVel: number;
  flip: number; // radians, positive is a front flip
  flipVel: number;
  spinFrom: number; // the half turn this spin started from, so a tap always completes one
  flipFrom: number;
  boost: number; // rotation speed multiplier from the windup
  spinArmed: boolean; // a key held since before takeoff does nothing until pressed again
  flipArmed: boolean;
  tiny: boolean; // rolled off a small bump, steering there must not start a trick
  steerHeld: number; // seconds steering has been held in this air
  move: HeldMove | null;
  done: { id: MoveId; points: number; held: number }[];
  showAngle: number; // extra body rotation in a super move, for the renderer
  lastLanding: Landing;
}

export type Landing = 'perfect' | 'clean' | 'sketchy' | 'crash';

export interface TrickInput {
  steer: number;
  flip: number; // +1 front, 0, -1 back
  keys: number;
  superKey: boolean;
  lit: boolean; // the meter allows super moves
}

export const newAirTrick = (): AirTrick => ({
  spin: 0,
  spinVel: 0,
  flip: 0,
  flipVel: 0,
  spinFrom: 0,
  flipFrom: 0,
  boost: 1,
  spinArmed: false,
  flipArmed: false,
  tiny: false,
  steerHeld: 0,
  move: null,
  done: [],
  showAngle: 0,
  lastLanding: 'clean',
});

const toward = (x: number, goal: number, step: number): number => (x < goal ? Math.min(goal, x + step) : Math.max(goal, x - step));

/** Distance from a to the nearest multiple of period, signed. */
export function offBy(a: number, period: number): number {
  return a - Math.round(a / period) * period;
}

/** Finish the turn in the direction it is already going. Returns the new angle and speed. */
function settle(rel: number, vel: number, from: number, period: number, slack: number, rate: number, dt: number): [number, number] {
  const dir = Math.sign(vel);
  const turns = Math.max(Math.ceil((rel * dir) / period - slack), from * dir + 1);
  const goal = turns * period * dir;
  const next = toward(rel, goal, rate * dt);
  return next === goal ? [goal, 0] : [next, dir * rate];
}

function pickMove(inp: TrickInput): MoveId | null {
  if (inp.superKey && inp.lit) return inp.flip > 0 ? 'cannonball' : inp.flip < 0 ? 'nap' : 'helicopter';
  return BY_KEYS[inp.keys] ?? null;
}

function stepMove(a: AirTrick, inp: TrickInput, dt: number): MoveId | null {
  let started: MoveId | null = null;
  if (!a.move) {
    const id = pickMove(inp);
    if (!id) return null;
    a.move = { id, phase: 'reach', t: 0, points: 0, keys: inp.keys };
  }
  const m = a.move;
  const def = MOVES[m.id];
  const held = def.isSuper ? inp.superKey : inp.keys === m.keys;
  m.t += dt;
  if (m.phase === 'reach') {
    // Two keys never go down on the same step, so a second key during the reach upgrades the grab.
    if (!def.isSuper && inp.keys !== m.keys && (inp.keys & m.keys) === m.keys) {
      m.id = BY_KEYS[inp.keys] ?? m.id;
      m.keys = inp.keys;
    }
    if (m.t >= def.reach) {
      const repeat = a.done.some((d) => d.id === m.id) ? TRICK.repeatInAir : 1;
      m.points = def.start * repeat;
      m.phase = 'hold';
      m.t = 0;
      started = m.id;
    }
  } else if (m.phase === 'hold') {
    if (held) {
      const repeat = a.done.some((d) => d.id === m.id) ? TRICK.repeatInAir : 1;
      m.points += def.perSecond * repeat * dt;
    } else {
      a.done.push({ id: m.id, points: m.points, held: m.t });
      m.phase = 'recover';
      m.t = 0;
    }
  } else if (m.t >= def.recover) {
    a.move = null;
    a.showAngle = 0;
  }
  if (def.isSuper && a.move) a.showAngle += 15 * dt;
  return started;
}

/** One step in the air. Returns how far to turn the board, and the move that just started scoring. */
export function stepAirTrick(a: AirTrick, inp: TrickInput, yaw: number, heading: number, dt: number): { turn: number; started: MoveId | null } {
  a.steerHeld = inp.steer === 0 ? 0 : a.steerHeld + dt;
  // Steering held over from the snow becomes a spin once the rider clearly means it.
  if (inp.steer === 0 || a.steerHeld > TRICK.spinIntent) a.spinArmed = true;
  if (inp.flip === 0) a.flipArmed = true;
  const inSuper = a.move !== null && MOVES[a.move.id].isSuper;
  const free = !a.tiny && !inSuper && !(inp.superKey && inp.lit);

  const accel = TRICK.rotateAccel * dt;
  const spinRate = TRICK.spinRate * a.boost;
  const wantSpin = a.spinArmed && free ? -Math.sign(inp.steer) : 0;
  const rel = yaw - heading;
  let next: number;
  if (wantSpin !== 0) {
    if (a.spinVel * wantSpin <= 0) a.spinFrom = Math.round(rel / Math.PI);
    a.spinVel = toward(a.spinVel, wantSpin * spinRate, accel);
    next = rel + a.spinVel * dt;
  } else if (a.spinVel !== 0) {
    [next, a.spinVel] = settle(rel, a.spinVel, a.spinFrom, Math.PI, TRICK.spinSlack, spinRate, dt);
  } else {
    next = rel - clamp(offBy(rel, Math.PI), -TRICK.follow * dt, TRICK.follow * dt);
  }
  const turn = next - rel;
  a.spin += turn;

  const flipRate = TRICK.flipRate * a.boost;
  const wantFlip = a.flipArmed && free ? inp.flip : 0;
  if (wantFlip !== 0) {
    if (a.flipVel * wantFlip <= 0) a.flipFrom = Math.round(a.flip / (Math.PI * 2));
    a.flipVel = toward(a.flipVel, wantFlip * flipRate, accel);
    a.flip += a.flipVel * dt;
  } else if (a.flipVel !== 0) {
    [a.flip, a.flipVel] = settle(a.flip, a.flipVel, a.flipFrom, Math.PI * 2, TRICK.flipSlack, flipRate, dt);
  }

  return { turn, started: stepMove(a, inp, dt) };
}

/** How good is this touchdown? yawOff is the board angle away from travel, either end first. */
export function judge(a: AirTrick, yawOff: number): Landing {
  const off = Math.max(Math.abs(yawOff), Math.abs(offBy(a.flip, Math.PI * 2)));
  if (off > TRICK.sketchy || a.move?.phase === 'hold') return 'crash';
  // A super move is a commitment from the first moment. A grab that never arrived is harmless.
  if (a.move && MOVES[a.move.id].isSuper && a.move.phase === 'reach') return 'crash';
  if (off > TRICK.clean || a.move?.phase === 'recover') return 'sketchy';
  return off < TRICK.perfect ? 'perfect' : 'clean';
}

export interface TrickResult {
  key: string; // what the repeat penalty compares
  name: string;
  points: number;
  big: boolean; // worth an extra step on the multiplier
  supers: number;
}

/** Add up everything done in one air. Null when nothing was done. */
export function scoreAir(a: AirTrick, airTime: number): TrickResult | null {
  const halves = Math.round(Math.abs(a.spin) / Math.PI);
  const flips = Math.round(Math.abs(a.flip) / (Math.PI * 2));
  const names: string[] = [];
  let points = 0;
  let kinds = 0;
  let supers = 0;
  if (flips > 0) {
    points += 500 * flips + 150 * flips * (flips - 1);
    const count = ['', '', 'Double ', 'Triple ', 'Quad '][flips] ?? `${flips}x `;
    names.push(count + (a.flip > 0 ? 'Front Flip' : 'Backflip'));
    kinds++;
  }
  if (halves > 0) {
    points += 100 * halves + 50 * halves * halves;
    names.push(String(halves * 180));
    kinds++;
  }
  const seen = new Set<MoveId>();
  for (const d of a.done) {
    points += d.points;
    if (MOVES[d.id].isSuper) supers++;
    if (seen.has(d.id)) continue;
    seen.add(d.id);
    names.push(MOVES[d.id].name);
    kinds++;
  }
  if (airTime > TRICK.bigAir) {
    points += (airTime - TRICK.bigAir) * TRICK.bigAirRate;
    if (kinds === 0) names.push('Big Air');
  }
  if (names.length === 0) return null;
  points *= 1 + TRICK.variety * Math.max(0, kinds - 1);
  const spinSide = halves === 0 ? '' : a.spin > 0 ? 'L' : 'R';
  const key = `air ${Math.sign(Math.round(a.flip)) * flips} ${spinSide}${halves} ${[...seen].sort().join(' ')}`;
  return { key, name: names.join(' + '), points: Math.round(points / 10) * 10, big: halves >= 4 || flips >= 2 || supers > 0, supers };
}
