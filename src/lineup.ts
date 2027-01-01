// Who races today. There can be more riders in the cast than places in the gate.

import { rng } from './sim/terrain';

/**
 * The player plus a random pick of the others, as indexes into the cast, lowest first.
 * The same seed always gives the same field.
 */
export function lineup(cast: number, player: number, places: number, seed: number): number[] {
  const roll = rng(seed);
  const others = Array.from({ length: cast }, (_, i) => i).filter((i) => i !== player);
  while (others.length > places - 1) others.splice(Math.floor(roll() * others.length), 1);
  return [...others, player].sort((a, b) => a - b);
}
