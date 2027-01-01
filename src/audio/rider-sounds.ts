// Which sound each simulation event makes. The table names every RiderEvent, so adding one to the
// simulation without deciding how it sounds is a type error.

import type { Rider, RiderEvent } from '../sim/rider';
import type { EventName } from './events';
import { landPower } from './from-rider';

export interface SoundCall {
  name: EventName;
  power?: number;
  step?: number;
  scoring?: boolean; // part of the score display, only for the player
}
type Rule = (r: Rider, podium: boolean) => SoundCall | null;

const speedOf = (r: Rider): number => Math.hypot(r.vel.x, r.vel.y, r.vel.z);
const has = (r: Rider, e: RiderEvent): boolean => r.events.includes(e);

const RULES: Record<RiderEvent, Rule> = {
  jump: () => ({ name: 'jump', power: 0.7 }),
  pop: () => ({ name: 'pop', scoring: true }),
  air: () => null, // the snow going silent is the sound
  // Catching a rail also counts as a landing, but there is no snow under it.
  land: (r) => (has(r, 'rail') ? null : { name: 'land', power: landPower(r.lastAir) }),
  perfect: () => ({ name: 'perfect', scoring: true }),
  sketchy: () => ({ name: 'sketchy' }),
  crash: (r) => ({ name: 'crash', power: Math.min(1, 0.3 + speedOf(r) / 20) }),
  grab: () => ({ name: 'grab' }),
  super: () => ({ name: 'super' }),
  rail: (r) => ({ name: 'rail', power: Math.min(1, speedOf(r) / 30) }),
  swap: () => ({ name: 'swap' }),
  railEnd: (r) => ({ name: 'railEnd', power: Math.min(1, speedOf(r) / 30) }),
  // The tick rises with the multiplier. A repeated trick does not raise it, and sounds smaller.
  trick: (r) => ({ name: 'trick', step: Math.max(0, r.score.mult - 1), power: r.score.last?.repeat ? 0.2 : 1, scoring: true }),
  banked: (r) => ({ name: 'bank', power: Math.min(1, r.score.lastPaid / 12000), scoring: true }),
  lost: () => ({ name: 'chainLost', scoring: true }),
  lit: () => ({ name: 'meterFull', scoring: true }),
  // A crash already says it all.
  unlit: (r) => (has(r, 'crash') ? null : { name: 'meterOut', scoring: true }),
  fell: () => null, // silent until the sounds are rebuilt
  finish: (_r, podium) => ({ name: podium ? 'finish' : 'lose', scoring: true }),
};
export const RIDER_EVENTS = Object.keys(RULES) as RiderEvent[];

export function soundsFor(r: Rider, podium = true): SoundCall[] {
  return r.events.map((e) => RULES[e](r, podium)).filter((c) => c !== null);
}
