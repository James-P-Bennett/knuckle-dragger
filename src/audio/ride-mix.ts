// The rules that turn what a rider is doing into sound levels. No audio code here,
// just numbers in and numbers out, so it can be tested and tuned in one place.

import type { SoundName } from './bank.gen';

export type Surface = 'packed' | 'powder' | 'ice';
export type Ride = 'board' | 'skis'; // same words as the cast list

export type Rail = 'metal' | 'wood' | 'box';

export interface RideState {
  speed: number; // meters per second
  edge: number; // -1 hard left to 1 hard right, 0 flat
  brake: number; // 0 to 1, braking or sliding sideways
  surface: Record<Surface, number>; // how much of each, any scale
  ride: Ride;
  grounded: boolean;
  airTime: number; // seconds in the current air
  tuck: boolean;
  rail: Rail | null; // what is being ground on, if anything
  down: boolean; // crashed and not riding
  turned: number; // radians spun and flipped so far in this air
  chopper: boolean; // in the helicopter super move
}

export const STILL: RideState = {
  speed: 0, edge: 0, brake: 0, surface: { packed: 1, powder: 0, ice: 0 }, ride: 'board',
  grounded: true, airTime: 0, tuck: false, rail: null, down: false, turned: 0, chopper: false,
};

export interface Layer { gain: number; rate: number; cutoff: number; pan: number }
export type LayerName = Extract<SoundName,
  | 'packed-glide' | 'packed-carve' | 'packed-skid'
  | 'powder-glide' | 'powder-carve' | 'powder-skid'
  | 'ice-glide' | 'ice-carve' | 'ice-skid'
  | 'body-board' | 'body-ski' | 'wind-low' | 'wind-high' | 'air-rush'
  | 'grind-metal' | 'grind-wood' | 'grind-box' | 'chopper'>;
export type RideMix = Record<LayerName, Layer>;

/** Speed that counts as flat out, in meters per second. About 150 km/h. */
export const FULL_SPEED = 42;

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
export const ramp = (x: number, a: number, b: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const SURFACES: readonly Surface[] = ['packed', 'powder', 'ice'];

// Level of each layer at full effect. This is the balance of the whole riding sound.
const LEVEL: Record<Surface, { glide: number; carve: number; skid: number; body: number }> = {
  packed: { glide: 0.8, carve: 1.45, skid: 1.5, body: 0.6 },
  powder: { glide: 0.95, carve: 1.45, skid: 1.45, body: 0.22 },
  ice: { glide: 0.68, carve: 1.05, skid: 1.25, body: 0.8 },
};

/** Target level, pitch, brightness and side for every layer of the riding sound. */
export function rideMix(s: RideState): RideMix {
  const v = clamp01(s.speed / FULL_SPEED);
  const fast = Math.pow(v, 0.75);
  const side = Math.sign(s.edge);
  const edge = Math.abs(s.edge);
  const touching = s.grounded && !s.rail ? (s.down ? 0.25 : 1) : 0;

  const moving = ramp(s.speed, 0.4, 9);
  const skid = ramp(s.brake, 0.05, 0.8) * moving;
  const carve = ramp(edge, 0.12, 0.85) * moving * (1 - 0.65 * skid);
  const flat = moving * (1 - 0.55 * carve) * (1 - 0.6 * skid);

  const mix = {} as RideMix;
  const sum = SURFACES.reduce((a, k) => a + Math.max(0, s.surface[k]), 0) || 1;
  let body = 0;
  for (const k of SURFACES) {
    // Equal power, so crossing from one snow to another never dips.
    const w = Math.sqrt(Math.max(0, s.surface[k]) / sum) * touching;
    const lv = LEVEL[k];
    body += w * lv.body;
    mix[`${k}-glide`] = {
      gain: w * lv.glide * flat * (0.22 + 0.78 * fast),
      rate: 0.78 + 0.42 * v,
      cutoff: 1500 + 15000 * fast,
      pan: 0,
    };
    mix[`${k}-carve`] = {
      gain: w * lv.carve * carve * (0.3 + 0.7 * fast),
      rate: 0.82 + 0.26 * v + 0.14 * edge,
      cutoff: 2600 + 15000 * clamp01(0.35 * fast + 0.65 * edge),
      pan: side * 0.3 * edge,
    };
    mix[`${k}-skid`] = {
      gain: w * lv.skid * skid * (0.3 + 0.7 * fast),
      rate: 0.74 + 0.36 * v,
      cutoff: 3000 + 13000 * fast,
      pan: side * 0.15,
    };
  }
  // The board or skis themselves, felt more than heard. An edge holds them quiet.
  const shake = body * moving * (0.2 + 0.8 * v) * (1 - 0.45 * carve) * (s.tuck ? 1.15 : 1);
  const rate = 0.8 + 0.45 * v;
  mix['body-board'] = { gain: s.ride === 'board' ? shake * 0.5 : 0, rate, cutoff: 9000, pan: 0 };
  mix['body-ski'] = { gain: s.ride === 'skis' ? shake * 0.4 : 0, rate, cutoff: 9000, pan: 0 };

  const grind = 0.35 + 0.65 * fast;
  const grindRate = 0.82 + 0.4 * v;
  mix['grind-metal'] = { gain: s.rail === 'metal' ? 0.9 * grind : 0, rate: grindRate, cutoff: 5000 + 13000 * fast, pan: 0 };
  mix['grind-wood'] = { gain: s.rail === 'wood' ? grind : 0, rate: grindRate, cutoff: 5000 + 13000 * fast, pan: 0 };

  mix['grind-box'] = { gain: s.rail === 'box' ? grind : 0, rate: grindRate, cutoff: 4000 + 12000 * fast, pan: 0 };
  mix.chopper = { gain: s.chopper ? 1 : 0, rate: 1, cutoff: 20000, pan: 0 };

  // Wind. Leaving the lip cuts it to near silence, then it comes rushing back.
  const air = s.grounded ? 0 : 1;
  const hush = air ? 0.22 + 0.78 * ramp(s.airTime, 0.35, 1.5) : 1;
  const tuck = s.tuck ? 0.82 : 1;
  mix['wind-low'] = { gain: 0.52 * Math.pow(v, 1.5) * hush * tuck, rate: 0.8 + 0.5 * v, cutoff: 12000, pan: 0 };
  mix['wind-high'] = {
    gain: 0.42 * Math.pow(v, 2.1) * hush * (air ? 1.25 : 1),
    rate: 0.75 + 0.55 * v, cutoff: 3000 + 12000 * v, pan: 0,
  };
  mix['air-rush'] = {
    gain: air * 0.8 * ramp(s.airTime, 0.6, 2.4) * (0.35 + 0.65 * v),
    rate: 0.85 + 0.25 * ramp(s.airTime, 0.6, 3), cutoff: 14000, pan: 0,
  };
  return mix;
}

/** Random bumps a second felt through the board. */
export function knockRate(s: RideState): number {
  if (!s.grounded || s.rail || s.down) return 0;
  const sum = SURFACES.reduce((a, k) => a + Math.max(0, s.surface[k]), 0) || 1;
  const hard = (s.surface.packed * 0.6 + s.surface.ice * 1.4) / sum;
  return hard * ramp(s.speed, 5, FULL_SPEED) * 5;
}
